"""Round 2: a simpler coffee plant (few, large leaves), B and C redrawn with it, and "C light".
Run: backend/.venv/bin/python round2/gen2.py   (reuses the painting helpers of ../gen.py)
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import gen  # noqa: E402
from gen import (BASE, CHAMPAGNE, CLEAR, ESPRESSO, EVENING, FULL, IVORY, OLIVE, PW, REP, TAUPE, TIERS, U, apple_card,  # noqa: E402
                 band, bead_rows, bez2, bez3, finish, glass, glow, google_card, ground, mix, mono, olive_ground,
                 plant_image, rot, stage_of, vmask)

# Per stage: stem height, stem width, leaf pairs (position on the stem 0..1, leaf length, angle: minus = up), what sits
# in the leaf axils, pot size. At most 8 leaves; the middle pairs are the longest, so the outline is an oval crown.
PLANT = {
    2: dict(H=20, w=2.2, pairs=[(1.0, 14, -24)], round=True),
    3: dict(H=38, w=2.4, pairs=[(1.0, 30, -26)]),
    4: dict(H=56, w=2.8, pairs=[(0.55, 36, -6), (1.0, 28, -40)]),
    5: dict(H=74, w=3.2, pairs=[(0.36, 36, 2), (0.70, 40, -14), (1.0, 28, -44)], fruit="flower", axils=2),
    6: dict(H=88, w=3.8, pairs=[(0.34, 40, 4), (0.68, 44, -14), (1.0, 30, -44)], fruit="green", axils=2, tip=True),
    7: dict(H=102, w=4.6, pairs=[(0.28, 42, 6), (0.54, 46, -8), (0.79, 40, -24), (1.0, 28, -48)], fruit="cherry", axils=2, wood=True),
    8: dict(H=118, w=5.6, pairs=[(0.26, 48, 8), (0.52, 52, -8), (0.77, 44, -24), (1.0, 30, -48)], fruit="cherry", axils=3, wood=True, level=2),
}


def plant_shapes(g, state, pal, seed=None, ripe=None):
    stage = stage_of(g)
    spec = PLANT.get(stage, {})
    level = spec.get("level", 1)
    pot_h, pot_top = 44 + (level - 1) * 8, 84 + (level - 1) * 14
    pot_bot, rim_y, cx = pot_top * 0.7, BASE - (44 + (level - 1) * 8), PW / 2
    soil_y = rim_y + 7
    droop = {"droopy": 30, "wilted": 55}.get(state, 0)
    lf = pal["dry"] if state == "wilted" else pal["pale"] if state == "droopy" else pal["leaf"]
    shade = mix(lf, pal["soil"], .22)
    body, fruit, on_top = [], [], []
    H = spec.get("H", 6)
    lean = 5
    p0, p1, c = (cx, soil_y), (cx + lean, soil_y - H), (cx - lean * .6, soil_y - H * .5)
    at = lambda t: ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1])

    def leaf(ox, oy, side, ln, ang, rnd=False):
        """A broad oval coffee leaf with a drawn-out tip: darker lower half for gloss, light midrib."""
        w = ln * (.36 if rnd else .30)
        tip = (ln, 0)
        up = bez3((0, 0), (ln * .22, -w * 1.25), (ln * .70, -w * 1.15), tip)
        down = bez3(tip, (ln * .70, w * 1.15), (ln * .22, w * 1.25), (0, 0))
        tr = lambda p: (ox + side * rot(p, ang)[0], oy + rot(p, ang)[1])
        return [("poly", [tr(p) for p in up + down], lf), ("poly", [tr(p) for p in [(0, 0)] + down], shade),
                ("line", [tr((ln * .04, 0)), tr((ln * .93, 0))], pal["rib"], 1.3)]

    if stage == 1:
        el = [rot((7.5 * math.cos(q), 5 * math.sin(q)), -18) for q in (i * math.pi / 12 for i in range(24))]
        on_top.append(("poly", [(cx + x, soil_y - 1 + y) for x, y in el], pal["bean"]))
        ln = bez3((-6, .4), (-2, -1.6), (2, 2.2), (6, -.2))
        on_top.append(("line", [(cx + rot(p, -18)[0], soil_y - 1 + rot(p, -18)[1]) for p in ln], (240, 232, 216), 1))
        s = (cx + 3, soil_y - 5)
        on_top.append(("line", bez3(s, (s[0] + 1, s[1] - 4), (s[0] + 4, s[1] - 6), (s[0] + 7, s[1] - 5)), pal["stem"], 2.2))
    elif stage >= 2:
        body.append(("line", bez2(p0, c, p1), pal["wood"] if spec.get("wood") else pal["stem"], spec["w"]))
        for i, (t, ln, ang) in enumerate(spec["pairs"]):
            x, y = at(t)
            for side in (1, -1):
                body += leaf(x, y, side, ln, ang + droop, spec.get("round", False))
            if spec.get("fruit") and i < spec["axils"] and state != "wilted":
                for side in ((1, -1) if stage == 8 or i == 0 else (1 if i % 2 else -1,)):
                    fx, fy = x + side * 7, y + 5
                    if spec["fruit"] == "flower":
                        for a in (0, 72, 144, 216, 288):
                            el = [(3.4 + 3.4 * math.cos(q), 1.7 * math.sin(q)) for q in (k * math.pi / 6 for k in range(12))]
                            fruit.append(("poly", [(fx + rot(p, a)[0], fy - 3 + rot(p, a)[1]) for p in el], pal["flower"]))
                        fruit.append(("dot", (fx, fy - 3), 1.6, pal["flc"]))
                    else:
                        fruit += [("dot", (fx + dx, fy + dy), 4, pal[spec["fruit"]]) for dx, dy in ((-3.2, 0), (3.2, .6), (0, 4.6))]
        if spec.get("tip"):
            body += leaf(p1[0], p1[1], 1, 16, -82 + droop * .4)

    pot = [("poly", [(cx - pot_top / 2, rim_y + 9), (cx - pot_bot / 2, BASE), (cx + pot_bot / 2, BASE), (cx + pot_top / 2, rim_y + 9)], pal["pot"]),
           ("rrect", (cx - pot_top / 2 - 5, rim_y, cx + pot_top / 2 + 5, rim_y + 12), 3, pal["rim"]),
           ("ell", (cx - pot_top / 2 + 2, soil_y - 4.5, cx + pot_top / 2 - 2, soil_y + 4.5), pal["soil"])]
    if level > 1:
        pot.append(("line", [(cx - pot_top / 2 + 4, rim_y + 22), (cx + pot_top / 2 - 4, rim_y + 22)], pal["rim"], 3))
    shadow = [("ell", (cx - pot_bot / 2 - 16, BASE - 3.5, cx + pot_bot / 2 + 16, BASE + 3.5), pal["shadow"])]
    top = H + (max(ln for _, ln, _ in spec["pairs"][-1:]) * .8 if stage >= 2 else 0)   # the top pair points up
    return shadow + body + fruit + pot + on_top, top - 12, soil_y


gen.plant_shapes = plant_shapes   # concept_b / concept_c / plant_image now draw the new plant


def concept_c_light(kind, tier, stamps, required, g, state="ok"):
    """C light: today's olive card; dark glass only where the plant sits, the stamps in a clear capsule."""
    look = TIERS[tier]
    hero = kind == "hero"
    Wp, Hp = (344, 112) if hero else (375, 123)
    w, h = Wp * U, Hp * U
    dome = (Wp - 12 - 90, 9, Wp - 12, Hp - 9) if hero else (Wp - 12 - 88, 11, Wp - 12, Hp - 9)
    dcx = (dome[0] + dome[2]) / 2 * U
    im = olive_ground(w, h, look, dcx)
    glow(im, dcx, h * .55, h * 1.0, ESPRESSO, .30)      # the olive deepens towards the plant
    band(im, look["band"])
    px = [v * U for v in dome]
    glass(im, px, 20 * U, (ESPRESSO, .66), (ESPRESSO, .80), U * 4, rim=mix(look["accent"], (255, 255, 255), .45), rim_a=.8, shadow=.22, sheen=.08)
    glow(im, dcx, (dome[1] + dome[3]) / 2 * U + 8 * U, 36 * U, CHAMPAGNE, .34)
    pw, ph = int(px[2] - px[0] - 10 * U), int(px[3] - px[1] - 11 * U)
    im.alpha_composite(plant_image(g, state, EVENING, pw, ph), (int(px[0] + 5 * U), int(px[1] + 6 * U)))
    if required > 0:
        cap = (12, 22, dome[0] - 10, Hp - 18) if hero else (12, 77, dome[0] - 8, 113)
        cx = [v * U for v in cap]
        glass(im, cx, (14 if hero else 18) * U, CLEAR[0], CLEAR[1], U * 5, rim_a=.55)
        bead_rows(im, cx, stamps, required, look["accent"], rows=2 if hero and required >= 6 else 1, max_size=30 if hero else 22)
    return finish(im, Wp * 3, Hp * 3) if not hero else finish(im, 1032, 336)


def plant_sheet():
    """All nine stages: enlarged on ivory, then at strip scale (@3x) as B, C and C light would show them."""
    cell, big = 330, 300
    grounds = [("B · etched", mix(OLIVE, IVORY, .05), mono(mix(TIERS["base"]["band"], IVORY, .3), mix(OLIVE, ESPRESSO, .4)), .78, 72),
               ("C · evening", (40, 38, 28), EVENING, 1, 91), ("C light · dark pane", (48, 49, 36), EVENING, 1, 92)]
    W, Hh = cell * 9 + 40, 60 + big + 70 + sum(g[4] * 3 + 60 for g in grounds)
    sheet = Image.new("RGB", (W, Hh), (250, 246, 238))
    d = ImageDraw.Draw(sheet)
    names = ["0 · üres cserép", "1 · mag (1)", "2 · csíra (5)", "3 · palánta (15)", "4 · fiatal (35)", "5 · virágzik (70)",
             "6 · zöld bogyó (140)", "7 · piros bogyó (280)", "8 · fa (500)"]
    for s in range(9):
        x = 20 + s * cell
        sheet.paste(Image.new("RGB", (cell - 16, big + 16), IVORY), (x + 8, 52))
        pl = plant_image(REP[s], "ok", FULL, cell - 30, big)
        sheet.paste(pl, (x + 15, 60), pl)
        d.text((x + cell // 2, 60 + big + 22), names[s], font=gen.font(24), fill=ESPRESSO, anchor="ma")
    d.text((28, 12), "New plant, all stages (stage · coffees from). Enlarged, account-page colours", font=gen.font(24, "Semibold"), fill=OLIVE)
    y = 60 + big + 70
    for label, bg, pal, alpha, hp in grounds:
        d.text((28, y + 8), f"{label}: true size on the strip @3x", font=gen.font(24, "Semibold"), fill=OLIVE)
        for s in range(9):
            x = 20 + s * cell
            box = hp * 3
            sheet.paste(Image.new("RGB", (cell - 16, box + 12), bg), (x + 8, y + 44))
            pl = plant_image(REP[s], "ok", pal, box * 2, box * 2).resize((box, box), Image.LANCZOS)
            if alpha < 1:
                pl.putalpha(pl.getchannel("A").point(lambda v: int(v * alpha)))
            sheet.paste(pl, (x + (cell - box) // 2, y + 50), pl)
        y += hp * 3 + 60
    sheet.save(HERE / "plant-stages.png", optimize=True)


CASES = [
    ("base", 3, 10, 3, "Kovács Anna", "base-003"), ("base", 6, 10, 40, "Kovács Anna", "base-040"), ("base", 8, 10, 300, "Kovács Anna", "base-300"),
    ("gold", 2, 7, 3, "Nagy Bence", "gold-003"), ("gold", 4, 7, 40, "Nagy Bence", "gold-040"), ("gold", 6, 7, 300, "Nagy Bence", "gold-300"),
    ("gold", 6, 7, 300, "Szentgyörgyi-Horváth Krisztina", "gold-300-longname"),
]
CONCEPTS = {"b": (gen.concept_b, OLIVE, None), "c": (gen.concept_c, ESPRESSO, TAUPE), "c-light": (concept_c_light, OLIVE, None)}

if __name__ == "__main__":
    plant_sheet()
    for key, (fn, bg, lab) in CONCEPTS.items():
        out = HERE / key
        out.mkdir(exist_ok=True)
        for tier, stamps, required, coffees, name, tag in CASES:
            g = REP[stage_of(coffees)]
            strip = fn("strip", tier, stamps, required, g)
            assert strip.size == (1125, 369)
            strip.save(out / f"strip-{tag}@3x.png", optimize=True)
            apple_card(strip, tier, stamps, required, coffees, name, bg, lab).save(out / f"apple-{tag}.png", optimize=True)
            if "longname" in tag:
                continue
            hero = fn("hero", tier, stamps, required, g)
            assert hero.size == (1032, 336)
            hero.save(out / f"hero-{tag}.png", optimize=True)
            google_card(hero, tier, stamps, required, name).save(out / f"google-{tag}.png", optimize=True)
    # quick-look sheets
    for kind, pre, wd in (("apple", "apple", None), ("google", "google", None)):
        tags = ["base-040", "gold-300"]
        ims = [Image.open(HERE / k / f"{pre}-{t}.png") for k in CONCEPTS for t in tags]
        w, h = ims[0].size
        s = Image.new("RGB", (w * len(ims), h), (236, 233, 226))
        for i, im in enumerate(ims):
            s.paste(im, (i * w, 0))
        s.resize((s.width // 4, s.height // 4), Image.LANCZOS).save(HERE / f"check-{kind}.png")
    print("done")
