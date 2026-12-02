# Switch night: broscafe.hu → Cloudflare (27 Nov 2026)

All commands from `worker/`. **D** = Daniel, **C** = Claude (only after Daniel's yes). Bookings stay OFF at the switch.

## A. Before closing (in advance)

| # | Who | Step | Command / where | Takes |
|---|---|---|---|---|
| A1 | C | Upload Wallet v2 art to prod R2 (new prefix, nothing reads it yet) | `sh scripts/upload_wallet_art_v2.sh <scratchpad>/wallet-art-v2` | 10–25 min |
| A2 | C | Deploy today's code to prod (still new.broscafe.hu, Wallet off): v2 Wallet code + www/new redirect (no-op until the switch). After A1 | `sh scripts/deploy-prod.sh` | 1 min |
| A3 | C | Delete the sandbox test bookings (AH-0001…0006, BD-0001…0009) | `npx wrangler d1 execute broscafe --remote --file scripts/delete-test-bookings.sql` | 10 s |
| A4 | C | Cut both Workers off the test-mode Számlázz key (else test mode off turns sandbox bookings into real invoices) | `npx wrangler secret delete SZAMLAZZ_AGENT_KEY --env=""` and `--env preview` | 30 s |
| A5 | D | Számlázz.hu: test mode **off**; NAV technical user; Számla Agent on; **new** Agent key | dashboard, then `pbpaste \| npx wrangler secret put SZAMLAZZ_AGENT_KEY --env=""` | 15 min |
| A6 | D | Stripe **live**: secret key; webhook `https://new.broscafe.hu/api/stripe/webhook` (`checkout.session.completed`, `checkout.session.expired`); its signing secret; adaptive pricing off | `pbpaste \| npx wrangler secret put STRIPE_SECRET_KEY --env=""`, same for `STRIPE_WEBHOOK_SECRET` | 10 min |
| A7 | D+C | **Real test**, moved to after the switch (Daniel 27 Nov: together, later). Stripe live keys + webhook are set (16 secrets, payments_ready). Test: one-drink Delivery company order → real invoice in Számlázz.hu → cancel + refund in admin → storno. Then a small After Hours booking with a 50 % refund → correcting invoice with the 3 % fee | phone, admin | 15 min |
| A8 | D | Cloudflare → broscafe.hu → SSL/TLS → Edge Certificates: **Always Use HTTPS** on | dashboard | 1 min |
| A9 | D | Rehearse the data copy (old site keeps running, imports into a throwaway local DB) | `sh scripts/switch-data.sh rehearse` | 2–3 min |

Prod secrets after A5/A6. Already set, don't touch: `JWT_SECRET` (same as Coolify), `ADMIN_EMAIL`,
`ADMIN_PASSWORD`, `RESEND_API_KEY`, `FRUITSYS_USER`, `FRUITSYS_PASSWORD`, `LIVE_SALES_KEY`, `APPLE_CERTIFICATE`,
`APPLE_PRIVATE_KEY`, `APPLE_WWDR_CERTIFICATE`, `GOOGLE_ISSUER_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_PLACES_KEY`.
Set by you: `SZAMLAZZ_AGENT_KEY` (A5), `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` (A6). Check: `npx wrangler secret list --env=""` shows 16.

## B. The switch (after closing, ~15 min)

| # | Who | Step | Command / where |
|---|---|---|---|
| B1 | D | Data copy: stops the old API (freeze), export → prod D1 + photos → compare. **Any ✗ = stop**, start the old API again (command printed) | `sh scripts/switch-data.sh go` |
| B2 | D | Config to broscafe.hu (FRONTEND_URL, Wallet on, bookings off, routes apex + www + new, preview → apex) | `git apply scripts/switch-night.patch` |
| B3 | D | Cloudflare DNS: delete the **A broscafe.hu** and **A www** records (92.119.123.141). Keep MX, TXT, `send`, `coolify` | dashboard |
| B4 | D | Right after B3, deploy prod, then the old preview | `sh scripts/deploy-prod.sh && sh scripts/deploy-preview.sh` |
| B5 | D | Stripe webhook URL → `https://broscafe.hu/api/stripe/webhook` (edit the endpoint; the secret stays) | Stripe dashboard |
| B6 | D | Automatic checks | `sh scripts/switch-check.sh` |
| B7 | D | Phone: still signed in at /account with the right stamps; magic link arrives; staff login; **add your own card to Apple Wallet** (the first real signature from the Worker: new C-softer card); scan + stamp it, the card updates within a minute; redeem; admin; live sales; game run | phone |

B3 → B4 back to back: between them the site has no address (a resolver that asks then may remember that for up
to 30 min). The café is closed, so that is acceptable.

## C. Rollback

- **Wallet only broken** (B7): in `wrangler.jsonc` set `APPLE_PASS_CONFIGURED` / `GOOGLE_WALLET_CONFIGURED` to "false",
  `sh scripts/deploy-prod.sh`. Site stays on Cloudflare; cards on phones stop updating until it is fixed (their QR code still scans).
- **Everything**: Cloudflare → Workers → broscafe → Domains: remove broscafe.hu + www; DNS: A broscafe.hu and A www →
  92.119.123.141 (DNS only); `ssh root@92.119.123.141 docker start <api container from B1>`. Stamps made on the new
  system in between: replay by hand.

## D. After

- [ ] **A7 real test together** (see A; after the switch new.broscafe.hu redirects, so turn bookings on briefly on broscafe.hu or test right after B5). Expected numbers BD-0010 / AH-0007.
- [x] Wallet strip fix, uploaded 27 Nov (content 34pt in from the edges, Wallet crops ~24pt): Daniel checks his 7/10 card, then upload `wallet-art-v2b` with `sh worker/scripts/upload_wallet_art_v2.sh <scratchpad>/wallet-art-v2b`.
- [ ] Admin members list: redesign, mobile first (search, find a person fast; today a long unsearchable list).
- [ ] Admin products (Étlap) list: redesign, mobile first: grouped by category, search, no horizontal scrolling.
- [ ] `site/shell.js` `customer.me()`: signs out on any non-OK answer; only 401/403 should (a 5xx must keep the session).
- [x] Számlázz.hu (27 Nov): Stripe live works (BD-0013 paid + refunded). Invoices refused: plan (#free, Agent is an add-on), error 54 e-számla not enabled, NAV not connected (technical user via K Móni). 2 Dec: Számlázz.hu says Agent invoicing needs the **Basic plan**; NAV connection should be live (Daniel). BD-0014/BD-0015 are refunded (the invoice retry only picks up paid orders), so A7 starts with a fresh order. Done 2 Dec: Basic plan; BD-0016 (−20 %) invoice E-HNG-2026-1, refund → storno E-HNG-2026-2. After Hours part of A7 (50 % refund → correcting invoice with the 3 % fee) still untested.
- [x] **Activation (Delivery launch deal, 2 Dec)**, from `worker/`, in this order: (1) `npx wrangler d1 execute broscafe --remote --file migrations/0009_first_order_discount.sql` and `… --file migrations/0008_staff_push.sql` (NOT `migrations apply`: 0002–0007 are listed as pending but already in place); (2) `wrangler.jsonc`: `BOOKINGS_OPEN` "true", `DL_FIRST_ORDER_PCT` "20"; (3) `sh scripts/deploy-prod.sh` (also ships c972934: live sales VAT mix, staff push code). The first order that is not cancelled/expired gets 20 % off; a cancelled one passes it on. Set `DL_FIRST_ORDER_PCT` back to "0" once it is used. Done 2 Dec (version 28444d1e).
- [x] **Bookings ON** once A7 passed and the switch is stable: in `wrangler.jsonc` `"BOOKINGS_OPEN": "true"`, `sh scripts/deploy-prod.sh`. On since 2 Dec.
- [x] Delete the export folder printed by B1 (customer data) and `wallet-art-v2` in the scratchpad.
- [ ] Commit (Daniel): code, scripts, `docs/wallet-redesign/` (the v2 render script imports its `gen3.py`).
- [ ] Search Console sitemap; Google Business Profile + Instagram link; VPS backup + stop: done 2 Dec (migration-checklist, Decommission).
