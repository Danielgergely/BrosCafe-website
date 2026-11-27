# Wallet card redesign: notes

## Round 3 (C in softer shades, Apple and Google alike)

Images in `round3/`, script `round3/gen3.py`. Rounds 1 and 2 below still hold unless said here.

### Can a Google card set its own background? No

- `LoyaltyObject` has no `hexBackgroundColor`; only `LoyaltyClass` has it
  ([object reference](https://developers.google.com/wallet/reference/rest/v1/loyaltyobject),
  [class reference](https://developers.google.com/wallet/reference/rest/v1/loyaltyclass)). Same finding as commit
  9713eae, where the API accepted it on an object and discarded it.
- The class reference also says an approved class has to be sent back as `underReview` on any update.

So there are two ways to bring Google close to Apple:

| | (a) Keep today's class | (b) New class in the C colour |
|---|---|---|
| Look | Olive card, banner fades from olive into the C shade | Whole card in the C shade, like Apple |
| Cost | None: images only | New `GOOGLE_WALLET_CLASS_SUFFIX`, Google review again, "only for testing" banner until approved |
| Cards already saved | Update by themselves | Stay in the old olive class until the member adds the card again (as far as I know an object cannot move to another class: not verified) |
| Tiers | Olive for all | One colour for all, diamond included (the class owns the colour) |

A third route exists on paper: the Generic pass type has a per-card `hexBackgroundColor`
([reference](https://developers.google.com/wallet/reference/rest/v1/genericobject)). It is a different card layout
and every card would be issued anew, so it is a bigger change than (b). Not explored.

### Shade recommendation: C softer (#4B5137), with Google option (a)

- Lighter than round-1 C, still clearly evening glass, and text contrast is better than today (ivory 7.3:1, gold
  5.3:1; today's olive 4.5 and 3.3).
- It is close enough to olive that the Google card matches without touching the class. C soft (#393C2A) looks richer
  on Apple but only matches on Google with a new class.

### Also in this round

- **Plant hidden** (`plant.on === false`): no cloche, the stamp capsule takes the full width (24 pt stamps).
- **Stage 8** has four pairs of clearly larger leaves, a taller and thicker trunk and cherries on both sides;
  stage 7 has three pairs and a tip leaf.
- **Diamond** keeps its dark platinum pass (#161920) with blue accents and no stamps: cool blue-black against the warm
  olive tones, so it still stands apart in both shades.

### File count and risk: what changed

- **File count: unchanged**, 18,200 new files. "Plant hidden" was already the tenth variant; diamond is one state per
  variant.
- **Apple**: C needs `TIER_PALETTE` in `apple.ts` changed for base to gold (background and label colour). Background and
  strip arrive in the same pass update, so a phone never shows a mix of the two.
- **Google (a)**: the olive is baked into the top of the banner, so the banner art depends on the class colour. No
  other risk.
- **Google (b)**: review time is Google's; until then new cards carry the testing banner, and existing cards split
  into old and new. Only worth it if (a) does not look close enough on a real phone.
- Still not tested on a device.

---

## Round 2 (simpler plant; B, C, C light)

Images in `round2/`, script `round2/gen2.py`. Round 1 notes below still hold unless said here.

### Recommendation: C light

- Today's olive card with the dark glass only as a small lit pane around the plant: the part of C he liked, as an
  evolution. No pass.json change, Apple and Google look the same, diamond keeps its own dark look.
- C stays the bolder option (espresso pass background, olive Google card around a dark banner).
- B if stamp size matters most: 24 pt stamps, and the new big-leaf plant reads much better etched than the old one.

### The new plant

- A short, slightly curved stem with opposite pairs of broad oval leaves: darker lower half for gloss, light midrib.
- Leaves by stage 0–8: none (pot), bean, 2 round seed leaves, 2, 4, 6 + flowers, 6 + tip + green cherries,
  8 + red cherries and a woody stem, 8 larger + more cherries and a bigger banded pot. Middle pairs are the longest,
  so the outline is an oval crown, not a cone.
- One fixed drawing per stage (a table of stem height and leaf pairs in `gen2.py`), no random seed, no ripening.
- Open point: stages 7 and 8 are close at card size. And the account page still draws the old plant (`site/plant.js`):
  either it adopts this construct too, or card and account show different plants.

### File count and risk: what changed

- **File count: unchanged.** 18,200 new files (plant art for cards of 12 stamps or fewer, 9 stages + "off"), 44,720 in
  R2 in total, for B, C and C light alike. Sizes as measured in round 1.
- **C light removes two of C's risks**: no `TIER_PALETTE` change in `apple.ts`, and no dark banner inside the olive
  Google card.
- **Stamp size** on a 10-card: C light and C about 20 pt, B 24 pt, today 26 pt.
- **Long name**: runs over the pane in C light and C but stays readable on dark glass; no issue in B.
- **New**: if the account page should match, `site/plant.js` needs the same redraw (site change, separate from the
  wallet work).

---

## Round 1

Proposal only. Nothing in the repo, R2 or git was touched. Open `index.html`; re-render with
`backend/.venv/bin/python gen.py` (run from this folder).

## Recommendation: A · Üvegpolc (glass shelf)

- The plant is drawn in its account-page colours behind a frosted pane, the stamps are glass beads in a clear capsule.
- Tier stays recognisable three ways: the top band, the bead colour and the pane rim (colours from `artwork.py` unchanged).
- Same picture on Apple and Google; pass colours and the Google class stay as they are.
- B is the fallback if the smaller stamps or the long-name overlap bother the owner. C looks best on Apple alone but
  fights the olive Google card and the dark diamond tier.

## What holds, what gives

| Constraint | A | B | C |
|---|---|---|---|
| Barcode (1ba67d7) | untouched: the strip does not change the QR or the card height | same | same |
| Stamps never truncated (0ee7bb5) | still drawn in the strip, shrink to fit; 10-card: 26 pt → ~20 pt | 24 pt | ~19 pt |
| Strip size | 375×123 pt (store card), 1x/2x/3x as today | same | same |
| Tier tint | band + beads + pane rim | band + beads + plant tone | band + beads + rim; base/diamond closer |
| Long name over the art | runs over the pane, gold on frost is hard to read | fine | readable |

Store cards allow only logo, icon and strip, so the plant has to live in the strip (Apple's Wallet guide: strip
375×123 pt for store cards, logo up to 160×50 pt).

## Plant on the card: keep it simple

- **Stage only (0–8), no thirst.** One fixed drawing per stage (fixed seed, fixed cherry mix), so the card and the
  account page agree on the stage but the card does not move with every coffee.
- Stage changes only when a coffee is served, and the pass is refreshed then anyway: no new push job.
- Thirst in the artwork would triple the files and need a daily job that re-pushes passes. One "thirsty" mock is
  included to show it; suggested instead (later, optional): a line of text on the back of the pass.
- Plant switched off (`plant.on === false`) → a tenth variant without the pane.

## File count

Today: 5 tiers × 1,326 stamp states (required 0–50) × 4 files (strip 1x/2x/3x + hero) = **26,520**.

| Option | New files | Total in R2 |
|---|---|---|
| Naive: everything × 9 stages + "off" | 265,200 | 265,200 |
| **Recommended: plant art for required ≤ 12 only** (91 states × 5 tiers × 4 files × 10 variants) | **18,200** | 44,720 |
| Same with 5 plant buckets + "off" | 10,920 | 37,440 |
| Join stamps + plant tile in the Worker (PNG inflate/deflate via `CompressionStream`) | 26,520 restyled + 180 tiles | 26,700 |

- Real cards are 10/9/8/7 stamps (base to gold) and 0 (diamond); "≤ 12" leaves room to change `STAMPS_REQUIRED`.
  Anything longer falls back to the existing flat art, which stays in R2 untouched.
- Size (measured on the mocks): about 300 KB per state as RGB PNG, about 120 KB as 256-colour PNG (looks the same).
  18,200 files ≈ 1.4 GB, or ≈ 0.55 GB paletted. The @3x strip inside a pass grows from ~20 KB to ~100 KB (~42 KB paletted).
- Joining in the Worker is the smallest set and would make thirst cheap, but adds image code to the pass-signing path
  and ends "the bytes are the ones Python produces". Not worth it for a visual refresh.

## Code that would change

- `backend/app/wallet/artwork.py`: new `_draw`/`_draw_hero` (ground, glass, beads) + the plant port from `gen.py`;
  `strip()`/`hero()` take a `plant` argument (`None` or 0–8). The old backend imports this file too: keep the old
  look when `plant` is not passed, so the rollback stack is unaffected.
- `worker/scripts/render_wallet_art.py`: loop over plant variants for required ≤ 12, write under a new prefix
  (`wallet-art/v2/…`), optional 256-colour quantise.
- `worker/src/wallet/artwork.ts`: key gets the variant (`v2/strip/{tier}/p{stage}/{s}-{r}@3x.png`); required > 12
  → old key.
- `worker/src/wallet/apple.ts`: pass the stage from `plant.stageOf` into `collectAssets`. No pass.json change for A/B.
  C needs `TIER_PALETTE` backgrounds changed. Optional for A: first name only in the primary field when the name is long.
- `worker/src/wallet/google.ts`: `heroUri` gets the variant in the URL (new route path). Class untouched.
- Hero route in `routers/`: accept the new path.

## Risks for passes already on phones

- **Mixed looks for a while.** An Apple pass keeps its old strip until it next refreshes (next coffee, or pull to
  refresh). Harmless; a one-off push to all registered devices would switch everyone at once.
- **Google caches the hero by URL.** New URLs (v2 path) mean no stale mix; old URLs keep working because the old
  files stay.
- **Upload before deploy.** `artwork.ts` throws on a missing key, so the R2 upload must finish before the code that
  asks for v2 keys goes live; otherwise passes fail to issue or refresh.
- **Long names (A)**: Wallet draws the name over the strip and decides the size itself. Test on a real iPhone with
  the longest member name before deciding.
- **Stamp size (A, C)**: about a quarter smaller on Apple. Still drawn, never cut off.
- **Not verified on a device**: the card frames in the mocks are approximations (name size and position especially).
  Wallet passes are currently issued by the old backend until switch night, so this can ship with or after the switch.
