"""Round 3: C only, in two softer shades; plant-off variant; fuller stage 8; diamond; Google options.
Run: backend/.venv/bin/python round3/gen3.py   (reuses ../gen.py and ../round2/gen2.py, changes neither)
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent / "round2"))
import gen  # noqa: E402
import gen2  # noqa: E402  (installs the round-2 plant into gen)
from gen import (ASSETS, CHAMPAGNE, ESPRESSO, EVENING, IVORY, OLIVE, REP, TAUPE, TIERS, U, band, bead_rows, fake_qr, finish,  # noqa: E402
                 font, glass, glow, ground, mix, plant_image, stage_of, vmask)

# Stage 7 steps back to three pairs and a tip leaf; stage 8 gets four pairs of clearly larger leaves, a taller, thicker
# trunk and cherries on both sides, so the grown tree fills the cloche. (In memory only: round 2 files stay as they are.)
gen2.PLANT[5] = dict(H=70, w=3.2, pairs=[(0.36, 32, 2), (0.70, 36, -14), (1.0, 26, -44)], fruit="flower", axils=2)
gen2.PLANT[6] = dict(H=82, w=3.8, pairs=[(0.34, 38, 4), (0.68, 42, -14), (1.0, 28, -44)], fruit="green", axils=2)
gen2.PLANT[7] = dict(H=94, w=4.4, pairs=[(0.32, 42, 4), (0.66, 46, -14), (1.0, 30, -44)], fruit="cherry", axils=2, wood=True, tip=True)
gen2.PLANT[8] = dict(H=132, w=7, pairs=[(0.24, 60, 10), (0.50, 66, -6), (0.76, 56, -24), (1.0, 38, -50)], fruit="cherry", axils=3, wood=True, level=2)

SHADES = {
    "soft": dict(bg=(57, 60, 42), label=(190, 184, 160), name="C soft", hex="#393C2A"),      # espresso lifted a third of the way to olive
    "softer": dict(bg=(75, 81, 55), label=(200, 200, 172), name="C softer", hex="#4B5137"),  # halfway: a deep olive
}
DIAMOND_BG = (22, 25, 32)    # apple.ts TIER_PALETTE.diamond.bg, unchanged
FG = {"base": (245, 240, 230), "gold": (242, 202, 108), "diamond": (176, 212, 238)}
TIER_HU = {"base": "Klubtag", "gold": "Arany", "diamond": "Gyémánt"}


def concept(kind, tier, stamps, required, g, bg, plant=True, card=None):
    """C in a given shade. `card` = the colour around a Google hero (the banner rises out of it); None = same as bg."""
    look = TIERS[tier]
    hero = kind == "hero"
    diamond = tier == "diamond"
    Wp, Hp = (344, 112) if hero else (375, 123)
    w, h = Wp * U, Hp * U
    # Apple Wallet shows the strip taller than 123 pt and crops ~24 pt off each side: keep the content 34 pt in
    side = 14 if hero else 34
    dome = (Wp - side - 88, 8, Wp - side, Hp - 9) if hero else (Wp - side - 86, 10, Wp - side, Hp - 10)
    dcx = (dome[0] + dome[2]) / 2 * U if plant else w * .8
    if diamond:
        bg = DIAMOND_BG
    warm = mix(bg, look["accent"], .5) if diamond else OLIVE
    # the strip starts and ends in the pass colour, so it reads as light on the card, not as a box
    im = ground(w, h, bg, mix(bg, warm, .14), bg if not hero else mix(bg, ESPRESSO, .25))
    if hero and card and card != bg:
        im.paste(Image.new("RGBA", (w, h), card + (255,)), mask=vmask((w, h), 1, 0, .42))
    glow(im, w * .14, h * .25, h * 1.2, mix(warm, IVORY, .15), .30)
    if plant:
        glow(im, dcx, h * .60, h * .85, look["accent"] if diamond else CHAMPAGNE, .22 if diamond else .40)
        glow(im, dcx, h * .5, h * .5, look["accent"], .20)
    band(im, look["band"])
    if plant:
        px = [v * U for v in dome]
        glass(im, px, 43 * U, ((255, 255, 255), .12), (ESPRESSO, .14), U * 3, rim=mix(look["accent"], (255, 255, 255), .55), rim_a=.9, shadow=.2, sheen=.10)
        pw, ph = int(px[2] - px[0] - 10 * U), int(px[3] - px[1] - 10 * U)
        im.alpha_composite(plant_image(g, "ok", EVENING, pw, ph), (int(px[0] + 5 * U), int(px[1] + 6 * U)))
    if required > 0:
        right = dome[0] - (10 if hero else 8) if plant else Wp - (12 if hero else side)
        cap = (12, 22 if plant else 30, right, Hp - (18 if plant else 26)) if hero else (side, 77, right, 113)
        cx = [v * U for v in cap]
        glass(im, cx, (14 if hero and plant else 18) * U, ((255, 255, 255), .14), (ESPRESSO, .20), U * 5, rim=mix(look["accent"], (255, 255, 255), .4), rim_a=.55)
        bead_rows(im, cx, stamps, required, look["accent"], rows=2 if hero and plant and required >= 6 else 1,
                  max_size=(30 if plant else 34) if hero else (22 if plant else 24), dark=mix(bg, (0, 0, 0), .6))
    return finish(im, Wp * 3, Hp * 3) if not hero else finish(im, 1032, 336)


def apple_card(strip_im, tier, header, name, coffees, bg, lab):
    S = 3
    fg = FG[tier]
    W, H, M = 375 * S, 468 * S, 14 * S
    page = Image.new("RGB", (W + M * 2, H + M * 2), (236, 233, 226))
    card = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(card)
    logo = Image.open(ASSETS / f"logo-{tier}@3x.png").convert("RGBA")
    card.paste(logo, (12 * S, 8 * S), logo)
    d.text((W - 14 * S, 13 * S), TIER_HU[tier].upper(), font=font(11 * S, "Semibold"), fill=lab, anchor="ra")
    d.text((W - 14 * S, 27 * S), header, font=font(21 * S), fill=fg, anchor="ra")
    y0 = 64 * S
    card.paste(strip_im, (0, y0))
    size = 38
    while size > 16 and d.textlength(name, font=font(size * S, "Light")) > W - 32 * S:
        size -= 1
    d.text((16 * S, y0 + 8 * S), name, font=font(size * S, "Light"), fill=fg)
    line = TIER_HU[tier].upper() + (" TAG" if tier != "base" else "") + " · 2025 óta"
    d.text((16 * S, y0 + (14 + size) * S), line, font=font(11 * S, "Semibold"), fill=lab)
    y1 = y0 + 123 * S + 10 * S
    last = ("BRONZIG", f"{max(1, 50 - coffees)} kávé") if tier == "base" else ("SZINT", TIER_HU[tier])
    for label, value, anchor, x in [("KÁVÉK", str(coffees), "la", 16 * S), ("INGYEN KÁVÉK", str(coffees // 10), "ma", W // 2), last + ("ra", W - 16 * S)]:
        d.text((x, y1), label, font=font(11 * S, "Semibold"), fill=lab, anchor=anchor)
        d.text((x, y1 + 15 * S), value, font=font(18 * S), fill=fg, anchor=anchor)
    q = 126 * S
    px0, py0 = (W - q) // 2 - 12 * S, H - 16 * S - q - 36 * S
    d.rounded_rectangle([px0, py0, px0 + q + 24 * S, py0 + q + 36 * S], radius=8 * S, fill="white")
    card.paste(fake_qr(q), (px0 + 12 * S, py0 + 10 * S))
    d.text((W // 2, py0 + q + 15 * S), "BROS4K7M2Q", font=font(11 * S), fill=(40, 40, 40), anchor="ma")
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, W - 1, H - 1], radius=13 * S, fill=255)
    page.paste(card, (M, M), m)
    return page


def google_card(hero_im, tier, balance, name, bg):
    W, H, M = 1032, 1290, 36
    page = Image.new("RGB", (W + M * 2, H + M * 2), (236, 233, 226))
    card = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(card)
    soft = mix(bg, (255, 255, 255), .82)
    d.ellipse([48, 48, 148, 148], fill=(250, 246, 238))
    d.text((98, 98), "B", font=font(54, "Semibold"), fill=OLIVE, anchor="mm")
    d.text((176, 98), "Bros Cafe", font=font(42), fill=(255, 255, 255), anchor="lm")
    d.text((48, 196), "Bros Cafe Klubtag", font=font(66), fill=(255, 255, 255))
    d.text((48, 322), "Kávék", font=font(34), fill=soft)
    d.text((48, 368), balance, font=font(48 if len(balance) < 10 else 36), fill=(255, 255, 255))
    d.text((W - 48, 322), TIER_HU[tier], font=font(34), fill=soft, anchor="ra")
    d.text((W - 48, 368), name, font=font(48), fill=(255, 255, 255), anchor="ra")
    q = 336
    d.rounded_rectangle([(W - q) // 2 - 36, 470, (W + q) // 2 + 36, 470 + q + 72], radius=30, fill="white")
    card.paste(fake_qr(q), ((W - q) // 2, 506))
    d.text((W // 2, 900), "BROS4K7M2Q", font=font(32), fill=(255, 255, 255), anchor="ma")
    card.paste(hero_im, (0, H - 336))
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, W - 1, H - 1], radius=72, fill=255)
    page.paste(card, (M, M), m)
    return page


# tier, stamps, required, coffees (plant stage), plant shown, name, tag
CASES = [
    ("base", 3, 10, 3, True, "Kovács Anna", "base-003"),
    ("base", 6, 10, 40, True, "Kovács Anna", "base-040"),
    ("gold", 4, 7, 300, True, "Nagy Bence", "gold-300-stage7"),
    ("gold", 6, 7, 520, True, "Nagy Bence", "gold-520-stage8"),
    ("base", 6, 10, 40, False, "Kovács Anna", "base-040-plant-off"),
    ("gold", 6, 7, 520, True, "Szentgyörgyi-Horváth Krisztina", "gold-520-longname"),
    ("diamond", 0, 0, 640, True, "Tóth Gábor", "diamond"),
]


def contrast(a, b):
    def lum(c):
        v = [x / 255 for x in c]
        v = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in v]
        return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + .05) / (lb + .05)


if __name__ == "__main__":
    for key, sh in SHADES.items():
        out = HERE / key
        out.mkdir(exist_ok=True)
        for tier, stamps, required, coffees, plant, name, tag in CASES:
            g = REP[stage_of(coffees)]
            bg = DIAMOND_BG if tier == "diamond" else sh["bg"]
            lab = (140, 160, 182) if tier == "diamond" else sh["label"]
            header = "♦" if tier == "diamond" else f"{stamps} / {required}"
            strip = concept("strip", tier, stamps, required, g, sh["bg"], plant)
            assert strip.size == (1125, 369)
            strip.save(out / f"strip-{tag}@3x.png", optimize=True)
            apple_card(strip, tier, header, name, coffees, bg, lab).save(out / f"apple-{tag}.png", optimize=True)
            if "longname" in tag:
                continue
            balance = "Minden kávé a ház ajándéka" if tier == "diamond" else f"{stamps} / {required}"
            # (a) today's approved class: olive card, the banner blends out of the olive
            hero = concept("hero", tier, stamps, required, g, sh["bg"], plant, card=OLIVE)
            assert hero.size == (1032, 336)
            hero.save(out / f"hero-a-{tag}.png", optimize=True)
            google_card(hero, tier, balance, name, OLIVE).save(out / f"google-a-{tag}.png", optimize=True)
            # (b) a new class in the C colour (one colour for every tier: the class owns it, so diamond too)
            hero = concept("hero", tier, stamps, required, g, sh["bg"], plant, card=sh["bg"])
            hero.save(out / f"hero-b-{tag}.png", optimize=True)
            google_card(hero, tier, balance, name, sh["bg"]).save(out / f"google-b-{tag}.png", optimize=True)
        print(key, sh["hex"], "contrast ivory %.1f gold %.1f label %.1f" % (contrast(FG["base"], sh["bg"]), contrast(FG["gold"], sh["bg"]), contrast(sh["label"], sh["bg"])))
    print("today olive: ivory %.1f gold %.1f | round-1 C: ivory %.1f gold %.1f" % (contrast(FG["base"], OLIVE), contrast(FG["gold"], OLIVE), contrast(FG["base"], ESPRESSO), contrast(FG["gold"], ESPRESSO)))
    # plant sheet: stages 0-8 on the soft ground, enlarged, to show 7 vs 8
    cell, big = 300, 280
    sheet = Image.new("RGB", (cell * 9 + 20, big + 80), SHADES["soft"]["bg"])
    d = ImageDraw.Draw(sheet)
    for s in range(9):
        pl = plant_image(REP[s], "ok", EVENING, cell - 20, big)
        sheet.paste(pl, (20 + s * cell, 16), pl)
        d.text((20 + s * cell + cell // 2 - 10, big + 30), f"stage {s}", font=font(24), fill=IVORY, anchor="ma")
    sheet.save(HERE / "plant-stages.png", optimize=True)
    # quick look
    tags = ["apple-base-040", "apple-gold-300-stage7", "apple-gold-520-stage8", "apple-base-040-plant-off", "apple-diamond", "google-a-gold-520-stage8", "google-b-gold-520-stage8"]
    for key in SHADES:
        ims = [Image.open(HERE / key / f"{t}.png") for t in tags]
        hh = 500
        ims = [im.resize((im.width * hh // im.height, hh), Image.LANCZOS) for im in ims]
        s = Image.new("RGB", (sum(i.width for i in ims), hh), (236, 233, 226))
        x = 0
        for im in ims:
            s.paste(im, (x, 0)); x += im.width
        s.save(HERE / f"check-{key}.png")
    print("done")
