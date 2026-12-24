// Messages on the loyalty card: written in the admin, shown on the lock screen by Apple/Google Wallet.
// Only members who said yes (member.card_messages.on) are ever messaged; checked again at the moment of sending.
// A gift stamp is different: it goes to every card, and the text tells them why their card changed.
import type { App } from '../http';
import { HttpError } from '../http';
import type { Doc } from '../db';
import { settings } from '../config';
import { isoAt, localParts, nowIso, uuidHex } from '../util';
import * as apple from '../wallet/apple';
import * as google from '../wallet/google';
import * as email from './email';
import * as members from './members';
import * as tiers from './tiers';
import { sendCardMessage, type Delivery } from './wallet';

export const MAX_LENGTH = 160;
const STEP = 20; // recipients per request; the admin page asks again until none are queued
const PARALLEL = 5;
const STALE_HOURS = 3; // "today only" must not arrive tomorrow
const STUCK_MINUTES = 10;
const DOUBLE_KEY = 'double_stamps'; // in `settings`, beside deployed_version

export const agreed = (member: Doc): boolean => member.card_messages?.on === true;
/** The member field that records the yes or no, and where it was given. */
export const choice = (on: boolean, source: 'signup' | 'account') => ({ on, at: nowIso(), source });

const ago = (ms: number) => isoAt(new Date(Date.now() - ms));
const today = (app: App) => localParts(new Date(), settings(app.env).cafe_tz).date;

// ---- double stamps ----
export async function doubleToday(app: App): Promise<boolean> {
  return (await app.db.settings.findOne({ _key: DOUBLE_KEY }))?.value === today(app);
}
export async function setDouble(app: App, on: boolean): Promise<void> {
  await app.db.settings.updateOne({ _key: DOUBLE_KEY }, { $set: { _key: DOUBLE_KEY, value: on ? today(app) : null } }, { upsert: true });
}

// ---- who ----
/** Everyone, with what the filters need and whether a message can reach them. */
export async function audience(app: App): Promise<Doc[]> {
  const [members, phones, last] = await Promise.all([
    app.db.members.find({}, { sort: { created_at: -1 }, limit: 20000 }),
    app.db.d1.prepare(`SELECT DISTINCT json_extract(doc, '$.serial') AS serial FROM wallet_registrations
      WHERE json_extract(doc, '$.push_token') IS NOT NULL`).all<{ serial: string }>(),
    app.db.d1.prepare(`SELECT json_extract(doc, '$.code') AS code, MAX(json_extract(doc, '$.at')) AS at FROM transactions
      WHERE json_extract(doc, '$.type') IN ('coffee_added', 'reward_redeemed', 'free_coffee_redeemed') GROUP BY 1`).all<{ code: string; at: string }>(),
  ]);
  const serials = new Set(phones.results.map((r) => r.serial)), visits = new Map(last.results.map((r) => [r.code, r.at]));
  return members.map((m) => {
    const required = tiers.stampsRequired(m, settings(app.env));
    return {
      code: m.code, name: m.name, email: m.email, tier: tiers.summary(m).tier, created_at: m.created_at,
      last_visit: visits.get(m.code) ?? null,
      free_coffee: required > 0 && (!!m.reward_ready || (m.free_coffees ?? 0) > 0),
      stamps_left: required && !m.reward_ready ? Math.max(0, required - (m.stamps ?? 0)) : null,
      agreed: agreed(m), lang: m.lang === 'en' ? 'en' : 'hu',
      wallet: (!!m.wallet_serial && serials.has(m.wallet_serial)) || !!m.google_object_id,
    };
  });
}

// ---- send ----
/** One free stamp. A full card keeps it for the next round (see /scan/{code}/redeem); Diamond has nothing to fill. */
async function giveStamp(app: App, member: Doc, by: string): Promise<boolean> {
  const required = tiers.stampsRequired(member, settings(app.env));
  if (required === 0) return false;
  if (member.reward_ready) {
    member.gift_stamps = (member.gift_stamps ?? 0) + 1;
    await app.db.members.updateOne({ code: member.code }, { $inc: { gift_stamps: 1 } });
    return true;
  }
  const before = member.stamps ?? 0, stamps = Math.min(required, before + 1), ready = stamps >= required;
  await app.db.members.updateOne({ code: member.code }, { $set: { stamps, reward_ready: ready } });
  Object.assign(member, { stamps, reward_ready: ready });
  await members.log(app, member.code, member.name, by, members.MANUAL_ADJUSTMENT, before, stamps, false, ready);
  if (ready) {
    await members.log(app, member.code, member.name, by, members.REWARD_EARNED, stamps, stamps, false, true);
    await email.sendRewardReady(app, member.email, member.lang === 'en' ? 'en' : 'hu').catch((e) => console.warn('reward email failed', e));
  }
  return true;
}

export async function create(app: App, by: string, input: { hu: string; en: string; audience: string; codes: string[]; double: boolean; gift: boolean }): Promise<Doc> {
  const reachable = new Set((await audience(app)).filter((m) => input.gift || (m.agreed && m.wallet)).map((m) => m.code));
  const codes = [...new Set(input.codes)].filter((c) => reachable.has(c));
  if (!codes.length) throw new HttpError(400, 'Nobody to send to');
  // A double click or a second open tab must not message everyone twice.
  const twin = await app.db.d1.prepare('SELECT id FROM card_messages WHERE hu = ? AND created_at > ?').bind(input.hu, ago(120_000)).first();
  if (twin) throw new HttpError(409, 'This message has just been sent');

  const id = uuidHex().slice(0, 12), d1 = app.db.d1;
  // The offer must hold at the counter before the first phone lights up.
  if (input.double) await setDouble(app, true);
  await d1.batch([
    d1.prepare('INSERT INTO card_messages (id, hu, en, audience, double_stamps, gift, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, input.hu, input.en, input.audience, input.double ? today(app) : null, input.gift ? 1 : 0, by, nowIso()),
    d1.prepare('INSERT INTO card_message_sends (message_id, code) SELECT ?, value FROM json_each(?)').bind(id, JSON.stringify(codes)),
  ]);
  return (await list(app, id))[0];
}

/** Send to the next few queued members. Each row is claimed first, so two runs can never message someone twice. */
export async function sendSome(app: App, id: string): Promise<Doc> {
  const d1 = app.db.d1;
  const message = await d1.prepare('SELECT * FROM card_messages WHERE id = ?').bind(id).first<Doc>();
  if (!message) throw new HttpError(404, 'Message not found');
  if (message.created_at < ago(STALE_HOURS * 3600_000)) {
    await d1.prepare("UPDATE card_message_sends SET status = 'skipped', at = ? WHERE message_id = ? AND status = 'queued'").bind(nowIso(), id).run();
  }
  // A run that died half-way: that phone may already have it, so it is not tried again.
  await d1.prepare("UPDATE card_message_sends SET status = 'failed' WHERE message_id = ? AND status = 'sending' AND at < ?").bind(id, ago(STUCK_MINUTES * 60_000)).run();
  const { results } = await d1.prepare(`UPDATE card_message_sends SET status = 'sending', at = ?1 WHERE message_id = ?2 AND status = 'queued'
    AND code IN (SELECT code FROM card_message_sends WHERE message_id = ?2 AND status = 'queued' LIMIT ${STEP}) RETURNING code`)
    .bind(nowIso(), id).all<{ code: string }>();
  const codes = results.map((r) => r.code);
  const work = async () => {
    for (let code = codes.shift(); code; code = codes.shift()) {
      let status: Delivery = 'failed';
      try {
        const member = await app.db.members.findOne({ code });
        let gifted = false;
        if (member && message.gift) {
          gifted = await giveStamp(app, member, message.created_by);
          if (gifted) await d1.prepare('UPDATE card_message_sends SET gifted = 1 WHERE message_id = ? AND code = ?').bind(id, code).run();
        }
        const text = member?.lang === 'en' && message.en ? message.en : message.hu;
        status = member && (message.gift || agreed(member)) ? await sendCardMessage(app, member, id, text, gifted && !member.gift_stamps) : 'skipped';
      } catch (e) {
        console.warn(`card message ${id} for ${code} failed`, e);
      }
      await d1.prepare('UPDATE card_message_sends SET status = ?, at = ? WHERE message_id = ? AND code = ?').bind(status, nowIso(), id, code).run();
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  return (await list(app, id))[0];
}

export async function list(app: App, id: string | null = null): Promise<Doc[]> {
  const count = (s: string) => `(SELECT COUNT(*) FROM card_message_sends s WHERE s.message_id = m.id AND s.status ${s})`;
  const { results } = await app.db.d1.prepare(`SELECT m.*, ${count("IN ('queued', 'sending')")} AS waiting, ${count("= 'sent'")} AS sent,
      ${count("IN ('failed', 'skipped')")} AS missed,
      (SELECT COALESCE(SUM(gifted), 0) FROM card_message_sends s WHERE s.message_id = m.id) AS gifted FROM card_messages m WHERE ?1 IS NULL OR m.id = ?1 ORDER BY m.created_at DESC LIMIT 50`).bind(id).all<Doc>();
  return results;
}

export async function overview(app: App): Promise<Doc> {
  return {
    members: await audience(app), history: await list(app), double_today: await doubleToday(app), max_length: MAX_LENGTH,
    wallets_on: apple.isConfigured(app.env) || google.isConfigured(app.env),
  };
}

/** Cron: finish what a closed browser tab left behind. */
export async function finish(app: App): Promise<void> {
  const { results } = await app.db.d1.prepare(`SELECT DISTINCT message_id AS id FROM card_message_sends s JOIN card_messages m ON m.id = s.message_id
    WHERE (s.status = 'queued' OR (s.status = 'sending' AND s.at < ?1)) AND m.created_at < ?2`).bind(ago(STUCK_MINUTES * 60_000), ago(60_000)).all<{ id: string }>();
  for (const { id } of results) {
    for (let i = 0, left = 1; left > 0 && i < 10; i++) left = (await sendSome(app, id)).waiting;
  }
}
