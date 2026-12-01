# Staff notifications for new orders and bookings (handoff, 27 Nov 2026)

## Problem

Every new Delivery order, rush request ("AZONNALI"), After Hours booking, cancellation and change is emailed to the
café address (`CAFE_EMAIL` = hello@broscafe.hu in `worker/wrangler.jsonc`), which lands in Daniel's inbox. The
brothers working the counter don't see it unless Daniel passes it on. A rush request needs an answer within minutes.

Goal: the people **on shift** get a phone alert themselves, now, without an app. A native app comes later; whatever
we build now should carry over to it.

## What exists today (facts from the code)

- One hook point: every staff message goes through `mail()` in `worker/src/services/bookings.ts` with `staff: true`.
  Callers: `services/delivery.ts` (new order, rush request, fee refund, cancellation) and `services/after_hours.ts`
  (new booking, cancellation, change). Add the new channel next to that call, not in each caller.
- Staff log in with email + password (`routers/staff_auth.ts`, staff JWT); the counter page is `site/pult/`, admin is
  `site/admin/`. Staff users live in D1 (`users`), managed in admin → Munkatársak.
- The site has a web manifest (`site/manifest.webmanifest`, start_url `/fiok/`, display standalone) but **no service
  worker**.
- The Worker already talks to Apple Push (APNs) for Wallet pass updates (mTLS cert `APNS_CERT`).
- Cron runs every 15 min (`worker/src/jobs.ts`): too slow for alerts; send at the moment the order is paid.

## Options

| # | Option | Works on | Effort | Cost | Notes |
|---|---|---|---|---|---|
| 1 | **Email forward**: add the brothers to hello@ (alias/forward in iCloud custom domain) and turn on Mail notifications for it | all | 10 min, no code | 0 | Today, tonight. Noisy: every guest email too. No "on shift" notion. |
| 2 | **Telegram group bot**: Worker posts each staff message to a "Bros rendelések" group via the Bot API (`sendMessage`), with a "Vállalom" (I'll take it) button | iOS + Android, needs Telegram | ~2 h | 0 | Most reliable push, sound, works with phone locked. Shift = who has the group unmuted. Button callbacks need a webhook route. Secrets: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. |
| 3 | **Web Push from the staff page with "check-in"** (Daniel's idea): staff open `/pult/` as a Home Screen app, tap **"Műszakban vagyok"** (I'm on shift) → browser asks for notification permission → subscription stored in D1 with the user and `on_shift_until`. New order → Worker sends Web Push to everyone on shift. Tap → opens the order in `/pult/` | iPhone (iOS 16.4+, **only when added to Home Screen**), Android, desktop | 1–2 days | 0 | Closest to the future app. Needs: a service worker (scope `/pult/`), its own manifest for `/pult/` (start_url `/pult/`), VAPID keys (secret), Web Push encryption (RFC 8291, aes128gcm) in the Worker with WebCrypto (small library or ~150 lines), D1 table `push_subs`, expired-subscription cleanup (410), check-out button + auto check-out at closing. |
| 4 | **Live alert on the counter page**: `/pult/` polls `/api/…/new-since` every 20–30 s and plays a sound + shows a banner while open; Screen Wake Lock keeps the tablet awake | the counter phone/iPad | ~½ day | 0 | Only while the page is open and in front. Good companion to 3 (in-page alarm + "accept" button). |
| 5 | **Staff Wallet pass**: a "Bros Pult" pass per staff member whose "Latest order" field updates with `changeMessage` → iPhone lock-screen notification | iPhone only | ~1 day | 0 | Reuses our APNs + pass signing. Clever but a hack: short text, no sound control, Apple may coalesce updates. Not recommended as the main channel. |
| 6 | **Pushover / ntfy**: Worker POSTs to the service, staff install its app | all | ~1 h | Pushover one-time ~5 USD per platform; ntfy free | Like 2 without a group chat; less familiar to the team. |
| 7 | **SMS** (e.g. Twilio) | all | ~2 h | per message | Works everywhere, but costs and needs a HU sender setup. |

Calendar extra (any option): attach an `.ics` to the After Hours staff email so bookings land in a shared calendar.

## Recommendation

1. **Tonight / tomorrow, no code:** option 1 (forward hello@ to the brothers) so nobody depends on Daniel.
2. **This week, quick and reliable:** option 2, Telegram group bot with a "Vállalom" button (who took the rush
   request is visible to all, no double handling). Hook it into `mail()` for `staff: true`, fire and forget via
   `app.later(...)`; email stays as the record.
3. **Next, the app-shaped one:** option 3 + 4 together on `/pult/`: check-in starts the shift and enables push; the
   open page also rings and shows an "accept" banner. This is the same flow the native app will have, so the API
   (`POST /api/staff/shift` check-in/out, `POST /api/staff/push-subscription`, an order "accepted_by" field) carries
   over; only the transport changes to APNs/FCM later.

Open questions for Daniel: who should get alerts (all staff, or only on shift)? Should alerts include guest name
and items, or only "new order BD-0123, 3 drinks, 9:00"? (Lock screens are visible to others; keep personal data
out of the push text.) Quiet hours when the café is closed?

## Constraints and gotchas

- iOS Web Push only works for sites **added to the Home Screen** and opened from there once; Safari tabs never get
  it. Brave/Chrome on iOS behave the same (WebKit). The check-in screen must say so and offer the "Add to Home
  Screen" steps.
- Two manifests: guests' `/fiok/` app and staff `/pult/` app must not share one (the start_url decides what opens).
- Keep secrets in Worker secrets (`wrangler secret put … --env=""`), never in `wrangler.jsonc`.
- Bookings are currently **off** in production (Számlázz.hu can't issue e-invoices yet, error 54); notifications
  can be built and tested on the local server (`cd worker && npm run dev`, preview env has bookings on) and with
  a test chat/subscription before they matter in production.
- Project rules: `CLAUDE.md` (no commit/deploy without Daniel's yes; Hungarian copy with English in `site/i18n.js`).
