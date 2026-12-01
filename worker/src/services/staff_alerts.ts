// Staff alerts (docs/staff-notifications.md): every staff email also becomes an alert, pushed to the phones of whoever
// is checked in on /pult/. With nobody on shift it waits, and the next check-in gets the waiting ones.
import type { App } from '../http';
import { settings } from '../config';
import { isoAt, localParts, nowIso } from '../util';
import { sendPush, type PushSub } from './webpush';

const d1 = (app: App) => app.db.d1;
export interface Alert { id: number; created_at: string; title: string; body: string; url: string; delivered_at: string | null }

/** UTC instant of a café-local date and HH:MM. */
function localToUtc(date: string, hm: string, tz: string) {
  const naive = new Date(`${date}T${hm}:00Z`), p = localParts(naive, tz);
  return new Date(2 * naive.getTime() - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
}
/** A shift ends at SHIFT_END (default 18:00) café time; checked in later (an evening event), it lasts until midnight. */
export function shiftEnd(app: App, now = new Date()) {
  const tz = settings(app.env).cafe_tz, today = localParts(now, tz).date;
  const hm = /^\d{1,2}:\d{2}$/.test(String(app.env.SHIFT_END ?? '')) ? String(app.env.SHIFT_END).padStart(5, '0') : '18:00';
  const end = localToUtc(today, hm, tz);
  if (end > now) return end;
  return localToUtc(localParts(new Date(now.getTime() + 24 * 3600e3), tz).date, '00:00', tz);
}

function vapid(app: App) {
  const pub = app.env.VAPID_PUBLIC_KEY as string | undefined, priv = app.env.VAPID_PRIVATE_KEY as string | undefined;
  return pub && priv ? { pub, priv, subject: `mailto:${(app.env.CAFE_EMAIL as string) || 'hello@broscafe.hu'}` } : null;
}

async function pushTo(app: App, userIds: string[], data: unknown) {
  const keys = vapid(app);
  if (!keys || !userIds.length) return 0;
  const subs = (await d1(app).prepare(`SELECT * FROM push_subs WHERE user_id IN (${userIds.map(() => '?').join(',')})`).bind(...userIds).all<PushSub>()).results;
  const codes = await Promise.all(subs.map((s) => sendPush(s, data, keys).catch((e) => { console.error('push failed', e); return 0; })));
  const gone = subs.filter((_, i) => codes[i] === 404 || codes[i] === 410);
  if (gone.length) await d1(app).batch(gone.map((s) => d1(app).prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint)));
  return codes.filter((c) => c >= 200 && c < 300).length;
}

/** Called by mail() for every staff email. Never throws. */
export async function notifyStaff(app: App, a: { title: string; body: string; url: string }) {
  try {
    const now = nowIso();
    const onShift = (await d1(app).prepare('SELECT user_id FROM staff_shifts WHERE until > ?').bind(now).all<{ user_id: string }>()).results.map((r) => r.user_id);
    const row = await d1(app).prepare('INSERT INTO staff_alerts (created_at, title, body, url, delivered_at) VALUES (?, ?, ?, ?, ?) RETURNING id')
      .bind(now, a.title, a.body, a.url, onShift.length ? now : null).first<{ id: number }>();
    if (onShift.length) await pushTo(app, onShift, { ...a, id: row?.id });
  } catch (e) {
    console.error('staff alert failed', e);
  }
}

const recent = async (app: App) => (await d1(app).prepare('SELECT * FROM staff_alerts WHERE created_at > ? ORDER BY id DESC LIMIT 30')
  .bind(isoAt(new Date(Date.now() - 48 * 3600e3))).all<Alert>()).results;

export async function state(app: App, userId: string) {
  const now = nowIso();
  const shifts = (await d1(app).prepare('SELECT * FROM staff_shifts WHERE until > ?').bind(now).all<{ user_id: string; name: string; until: string }>()).results;
  const mine = shifts.find((s) => s.user_id === userId);
  return {
    on_shift: !!mine, until: mine?.until ?? null,
    others: shifts.filter((s) => s.user_id !== userId).map((s) => s.name),
    push_key: (app.env.VAPID_PUBLIC_KEY as string) || null,
    alerts: await recent(app),
  };
}

/** Check-in: starts (or extends) the shift, keeps this device's subscription, and hands over what came in meanwhile. */
export async function checkIn(app: App, user: { id: string; name?: string; email: string }, sub?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }) {
  const now = nowIso(), until = isoAt(shiftEnd(app));
  const q = [
    d1(app).prepare('INSERT INTO staff_shifts (user_id, name, started_at, until) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET until = excluded.until')
      .bind(user.id, user.name || user.email, now, until),
    d1(app).prepare('DELETE FROM staff_alerts WHERE created_at < ?').bind(isoAt(new Date(Date.now() - 30 * 86400e3))),
  ];
  const ep = sub?.endpoint, p256dh = sub?.keys?.p256dh, auth = sub?.keys?.auth;
  if (typeof ep === 'string' && ep.startsWith('https://') && typeof p256dh === 'string' && typeof auth === 'string')
    q.push(d1(app).prepare('INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth')
      .bind(ep.slice(0, 1000), user.id, p256dh.slice(0, 200), auth.slice(0, 100), now));
  await d1(app).batch(q);
  const waiting = (await d1(app).prepare('UPDATE staff_alerts SET delivered_at = ? WHERE delivered_at IS NULL RETURNING *').bind(now).all<Alert>()).results;
  return { ...(await state(app, user.id)), waiting: waiting.sort((a, b) => a.id - b.id) };
}

export async function checkOut(app: App, userId: string) {
  await d1(app).prepare('DELETE FROM staff_shifts WHERE user_id = ?').bind(userId).run();
  return state(app, userId);
}

/** "Próbaértesítés": a push to the caller's own devices. */
export const testPush = async (app: App, userId: string) =>
  ({ sent: await pushTo(app, [userId], { title: 'Bros Cafe · próba', body: 'Az értesítések működnek ezen a telefonon.', url: '/pult/' }) });
