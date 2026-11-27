"""Wallet redesign mock-ups (concepts only). Run: backend/.venv/bin/python gen.py

Draws three directions for the Apple strip (375x123 pt, @3x = 1125x369) and the Google hero (1032x336),
each inside a card-frame mock. The plant is a Pillow port of site/plant.js (same geometry, fixed seed).
"""
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent
REPO = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/Users/danielgergely/git/gracelabs-dev/broscafe")
ASSETS = REPO / "backend" / "assets"

U = 6          # working pixels per point (2x supersample of @3x)
OLIVE = (102, 115, 74)      # pass background (apple.ts OLIVE, Google class #66734A)
ESPRESSO = (37, 37, 28)
IVORY = (243, 235, 221)
CHAMPAGNE = (198, 168, 117)
TAUPE = (189, 170, 150)

# artwork.py TIERS (band/accent unchanged, so tiers stay recognisable)
TIERS = {
    "base": {"band": (168, 177, 135), "accent": (245, 240, 230)},
    "bronze": {"band": (190, 128, 72), "accent": (226, 162, 108)},
    "silver": {"band": (186, 194, 204), "accent": (214, 222, 232)},
    "gold": {"band": (222, 182, 88), "accent": (242, 202, 108)},
    "diamond": {"band": (150, 190, 224), "accent": (176, 212, 238)},
}
# apple.ts TIER_PALETTE (fg, label)
PASS = {"base": ((245, 240, 230), (204, 211, 186)), "gold": ((242, 202, 108), (206, 214, 188))}


def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


# ───────────────────────── plant (port of site/plant.js) ─────────────────────────
STAGES = [1, 5, 15, 35, 70, 140, 280, 500]
HEIGHTS = [(0, 0), (1, 5), (5, 24), (15, 46), (35, 72), (70, 98), (140, 124), (280, 146), (500, 164)]
# one representative growth per stage: what a stage-only wallet key would draw
REP = [0, 3, 8, 22, 45, 90, 180, 340, 560]
PW, BASE = 240, 248

FULL = dict(leaf=(104, 112, 75), pale=(142, 148, 104), dry=(168, 139, 101), stem=(89, 96, 64), wood=(110, 88, 68),
            pot=CHAMPAGNE, rim=(182, 149, 94), soil=(58, 56, 46), flower=(250, 246, 238), flc=CHAMPAGNE,
            cherry=(163, 57, 43), green=(147, 163, 92), bean=(110, 75, 47), rib=(255, 255, 255, 72), shadow=(37, 37, 28, 40))
EVENING = dict(FULL, leaf=(134, 148, 92), pale=(150, 150, 108), stem=(104, 116, 72), wood=(140, 112, 86),
               soil=(28, 27, 21), shadow=(0, 0, 0, 70))


def mono(tone, dark):
    return dict(leaf=tone, pale=tone, dry=tone, stem=tone, wood=tone, pot=tone, rim=mix(tone, dark, .25),
                soil=mix(tone, dark, .5), flower=mix(tone, (255, 255, 255), .5), flc=tone, cherry=mix(tone, (255, 255, 255), .35),
                green=mix(tone, (255, 255, 255), .2), bean=tone, rib=dark + (90,), shadow=(0, 0, 0, 0))


def stage_of(g):
    return sum(1 for s in STAGES if g >= s)


def height_of(g):
    if g >= 500:
        return 164
    for (g0, h0), (g1, h1) in zip(HEIGHTS, HEIGHTS[1:]):
        if g <= g1:
            return h0 + (g - g0) / (g1 - g0) * (h1 - h0)
    return 164


def rng(seed):
    m = 0xFFFFFFFF
    h = 2166136261
    for ch in seed:
        h = ((h ^ ord(ch)) * 16777619) & m
    state = [h]

    def r():
        x = state[0]
        x = ((x ^ (x >> 15)) * 2246822507) & m
        x = ((x ^ (x >> 13)) * 3266489909) & m
        x = (x ^ (x >> 16)) & m
        state[0] = x
        return x / 4294967296
    return r


def bez3(p0, p1, p2, p3, n=14):
    out = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


def bez2(p0, c, p1, n=18):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]) for t in (i / n for i in range(n + 1))]


def rot(p, deg):
    a = math.radians(deg)
    return (p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a))


def plant_shapes(g, state, pal, seed="bros", ripe=0.6):
    """Returns (shapes, H, soilY). Shapes in plant.js coordinates: ('poly', pts, col) | ('line', pts, col, w) | ('dot', c, r, col)."""
    stage = stage_of(g)
    rand = rng(seed)
    level = min(4, 1 + g // 250)
    pot_h, pot_top = 44 + (level - 1) * 8, 84 + (level - 1) * 14
    pot_bot = pot_top * 0.7
    rim_y = BASE - pot_h
    soil_y, cx = rim_y + 7, PW / 2
    droop = {"droopy": 34, "wilted": 62}.get(state, 0)
    lf = pal["dry"] if state == "wilted" else pal["pale"] if state == "droopy" else pal["leaf"]
    H = min(height_of(g), soil_y - 12)
    lean = (rand() - 0.5) * 14 + (10 if state == "wilted" else 0)
    p0, p1, c = (cx, soil_y), (cx + lean, soil_y - H), (cx - lean * 0.5, soil_y - H * 0.5)
    back, front, fruit, on_top, sites = [], [], [], [], []

    def leaf(ox, oy, side, ln, ang):
        w = ln * 0.36
        pts = bez3((0, 0), (ln * .28, -w), (ln * .74, -w * .82), (ln, 0)) + bez3((ln, 0), (ln * .74, w * .82), (ln * .28, w), (0, 0))
        tr = lambda p: (ox + side * rot(p, ang)[0], oy + rot(p, ang)[1])
        return [("poly", [tr(p) for p in pts], lf), ("line", [tr((ln * .08, 0)), tr((ln * .86, 0))], pal["rib"], .8)]

    def on_curve(t):
        return ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1])

    def flower(x, y, r=2.6):
        out = []
        for a in (0, 72, 144, 216, 288):
            el = [(r + r * math.cos(q), r * .45 * math.sin(q)) for q in (i * math.pi / 6 for i in range(12))]
            out.append(("poly", [(x + rot(p, a)[0], y + rot(p, a)[1]) for p in el], pal["flower"]))
        out.append(("dot", (x, y), r * .4, pal["flc"]))
        return out

    def cherries(x, y, col):
        return [("dot", (x + dx, y + dy), 2.9, col) for dx, dy in ((-2.4, 0), (2.4, .4), (0, 3.4))]

    if g > 0:
        if stage <= 1:
            el = [rot((7.5 * math.cos(q), 5 * math.sin(q)), -18) for q in (i * math.pi / 12 for i in range(24))]
            on_top.append(("poly", [(cx + x, soil_y - 1 + y) for x, y in el], pal["bean"]))
            ln = bez3((-6, .4), (-2, -1.6), (2, 2.2), (6, -.2))
            on_top.append(("line", [(cx + rot(p, -18)[0], soil_y - 1 + rot(p, -18)[1]) for p in ln], (240, 232, 216), 1))
            if g >= 3:
                s = (cx + 3, soil_y - 5)
                on_top.append(("line", bez3(s, (s[0] + 1, s[1] - 4), (s[0] + 4, s[1] - 6), (s[0] + 7, s[1] - 5)), pal["stem"], 2.2))
        else:
            stem_w = 2.2 if stage < 4 else min(7.5, 2.4 + (g - 35) / 70)
            stem_col = pal["wood"] if stage >= 7 else pal["stem"]
            back.append(("line", bez2(p0, c, p1), stem_col, stem_w))
            if stage == 2:
                front += leaf(p1[0], p1[1], 1, 11, -30 + droop) + leaf(p1[0], p1[1], -1, 11, -30 + droop)
            else:
                step = 15
                nodes = max(1, int((H - 10) // step))
                for i in range(nodes):
                    t, age = (10 + i * step) / H, nodes - 1 - i
                    at = on_curve(t)
                    fore = 0.62 if i % 2 else 1
                    ln = min(30 if stage >= 4 else 22, 9 + age * 3.2) * fore
                    for side in (1, -1):
                        ang = -28 + (rand() - 0.5) * 16 + droop + age * 2
                        (back if fore < 1 else front).extend(leaf(at[0], at[1], side, ln, ang))
                        if stage >= 4 and age >= 2:
                            bl = min(98, (age - 1) * 8 * fore)
                            a = math.radians(min(4, -30 + age * 2.5) + (rand() - 0.5) * 8 + droop * 0.6)
                            ex, ey = at[0] + side * math.cos(a) * bl, at[1] + math.sin(a) * bl
                            back.append(("line", bez2(at, (at[0] + side * bl * 0.55, at[1] - bl * 0.15), (ex, ey)), stem_col, max(1.4, stem_w * 0.45)))
                            pairs = max(1, int(bl // 15))
                            for k in range(1, pairs + 1):
                                bt = k / pairs
                                bx, by = at[0] + (ex - at[0]) * bt, at[1] + (ey - at[1]) * bt - math.sin(bt * math.pi) * bl * 0.08
                                b_len = min(26, 8 + (pairs - k) * 4 + 6)
                                front.extend(leaf(bx, by, side, b_len, -24 + droop + (rand() - 0.5) * 14))
                                front.extend(leaf(bx, by, side, b_len * 0.8, 38 + droop * 0.5 + (rand() - 0.5) * 14))
                                if k < pairs or pairs == 1:
                                    sites.append((bx, by + 4))
                    if age >= 1:
                        sites.append((at[0] + (-4 if i % 2 else 4), at[1] + 3))
                front += leaf(p1[0], p1[1], 1, 8, -70 + droop) + leaf(p1[0], p1[1], -1, 8, -70 + droop)
        if stage >= 5 and state != "wilted" and sites:
            want = {5: 5, 6: 6, 7: 9, 8: 12}[stage]
            picked = (sites[0::2] + sites[1::2])[:want]
            for k, (sx, sy) in enumerate(picked):
                t = (k + 1) / len(picked)
                if stage == 5:
                    fruit += flower(sx, sy)
                elif ripe >= t:
                    fruit += cherries(sx, sy, pal["cherry"])
                elif ripe >= t - 0.5:
                    fruit += cherries(sx, sy, pal["green"])
                else:
                    fruit += flower(sx, sy)

    pot = [("poly", [(cx - pot_top / 2, rim_y + 9), (cx - pot_bot / 2, BASE), (cx + pot_bot / 2, BASE), (cx + pot_top / 2, rim_y + 9)], pal["pot"]),
           ("rrect", (cx - pot_top / 2 - 5, rim_y, cx + pot_top / 2 + 5, rim_y + 12), 3, pal["rim"]),
           ("ell", (cx - pot_top / 2 + 2, soil_y - 4.5, cx + pot_top / 2 - 2, soil_y + 4.5), pal["soil"])]
    if level > 1:
        pot.append(("line", [(cx - pot_top / 2 + 4, rim_y + 22), (cx + pot_top / 2 - 4, rim_y + 22)], pal["rim"], 3))
    shadow = [("ell", (cx - pot_bot / 2 - 16, BASE - 3.5, cx + pot_bot / 2 + 16, BASE + 3.5), pal["shadow"])]
    return shadow + back + front + fruit + pot + on_top, H, soil_y


def plant_image(g, state, pal, box_w, box_h, fit_w=True):
    """RGBA of box_w x box_h working px, the pot standing on the bottom edge, zoomed like the account page."""
    shapes, H, soil_y = plant_shapes(g, state, pal)
    vb_h = max(150, BASE + 6 - (soil_y - H - 22))
    vb_w = min(PW, vb_h * 0.96)
    k = min(box_h / vb_h, box_w / vb_w) if fit_w else box_h / vb_h
    ss = 2
    im = Image.new("RGBA", (box_w * ss, box_h * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    K = k * ss
    T = lambda p: ((p[0] - PW / 2) * K + box_w * ss / 2, box_h * ss - (BASE + 6 - p[1]) * K)
    for s in shapes:
        col = s[-1] if s[0] != "line" else s[2]
        if len(col) == 4:  # translucent: draw on its own layer
            lay = Image.new("RGBA", im.size, (0, 0, 0, 0))
            dd = ImageDraw.Draw(lay)
        else:
            dd = d
        if s[0] == "poly":
            dd.polygon([T(p) for p in s[1]], fill=col)
        elif s[0] == "line":
            w = max(1, round(s[3] * K))
            pts = [T(p) for p in s[1]]
            dd.line(pts, fill=col, width=w, joint="curve")
            for p in (pts[0], pts[-1]):
                dd.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=col)
        elif s[0] == "dot":
            cxy, r = T(s[1]), s[2] * K
            dd.ellipse([cxy[0] - r, cxy[1] - r, cxy[0] + r, cxy[1] + r], fill=col)
        elif s[0] == "rrect":
            a, b = T(s[1][:2]), T(s[1][2:])
            dd.rounded_rectangle([a[0], a[1], b[0], b[1]], radius=s[2] * K, fill=col)
        elif s[0] == "ell":
            a, b = T(s[1][:2]), T(s[1][2:])
            dd.ellipse([a[0], a[1], b[0], b[1]], fill=col)
        if dd is not d:
            im.alpha_composite(lay)
    return im.resize((box_w, box_h), Image.LANCZOS)


# ───────────────────────── glass painting ─────────────────────────
def vmask(size, top, bottom, stop=1.0):
    """L mask, `top` alpha at the top falling to `bottom` at `stop` of the height."""
    w, h = size
    col = Image.new("L", (1, h))
    col.putdata([round(255 * (top + (bottom - top) * min(1, y / max(1, h * stop)))) for y in range(h)])
    return col.resize((w, h))


def glow(im, cx, cy, r, color, alpha):
    g = ImageChops.invert(Image.radial_gradient("L")).resize((int(r * 2), int(r * 2)))
    g = g.point(lambda v: int(max(0, v - 76) / 179 * 255 * alpha))  # Pillow's gradient only reaches 0 in the corners
    lay = Image.new("RGBA", im.size, color + (0,))
    m = Image.new("L", im.size, 0)
    m.paste(g, (int(cx - r), int(cy - r)))
    lay.putalpha(m)
    im.alpha_composite(lay)


def ground(w, h, top, mid, bottom):
    im = Image.new("RGBA", (w, h), mid + (255,))
    im.paste(Image.new("RGBA", (w, h), top + (255,)), mask=vmask((w, h), 1, 0, .5))
    lower = Image.new("L", (w, h))
    lower.paste(vmask((w, h // 2), 0, 1), (0, h - h // 2))
    im.paste(Image.new("RGBA", (w, h), bottom + (255,)), mask=lower)
    return im


def glass(im, box, r, top, bottom, blur, rim=(255, 255, 255), rim_a=.6, shadow=.18, sheen=.14):
    """Paint a glass panel: blurred backdrop, tint gradient (top/bottom = (rgb, alpha)), sheen, lit rim, soft shadow."""
    x0, y0, x1, y1 = [int(v) for v in box]
    w, h = x1 - x0, y1 - y0
    if shadow:
        sh = Image.new("L", im.size, 0)
        ImageDraw.Draw(sh).rounded_rectangle([x0, y0 + U * 2, x1, y1 + U * 3], radius=r, fill=int(255 * shadow))
        sh = sh.filter(ImageFilter.GaussianBlur(U * 3))
        lay = Image.new("RGBA", im.size, ESPRESSO + (0,))
        lay.putalpha(sh)
        im.alpha_composite(lay)
    pane = im.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(blur)).convert("RGB")
    # a touch of saturation, like backdrop-filter: saturate()
    tint_top = Image.new("RGB", (w, h), top[0])
    tint_bot = Image.new("RGB", (w, h), bottom[0])
    pane = Image.composite(tint_top, pane, vmask((w, h), top[1], 0, .9))
    pane = Image.composite(tint_bot, pane, vmask((w, h), 0, bottom[1]))
    pane = Image.composite(Image.new("RGB", (w, h), (255, 255, 255)), pane, vmask((w, h), sheen, 0, .45))
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=255)
    im.paste(pane, (x0, y0), m)
    # lit edge: bright at the top, fading down, a faint dark line at the bottom
    edge = Image.new("L", (w, h), 0)
    ImageDraw.Draw(edge).rounded_rectangle([0, 0, w - 1, h - 1], radius=r, outline=255, width=max(2, U // 3))
    edge = ImageChops.multiply(edge, vmask((w, h), rim_a, rim_a * .22))
    lay = Image.new("RGBA", (w, h), rim + (0,))
    lay.putalpha(edge)
    im.alpha_composite(lay, (x0, y0))


CLEAR = ((IVORY, .22), (ESPRESSO, .08))
FROST = (((250, 246, 238), .74), (IVORY, .60))
SMOKE = ((ESPRESSO, .30), (ESPRESSO, .46))


def bead(im, cx, cy, size, filled, accent, dark=ESPRESSO):
    """One stamp: a filled glass bead (accent colour, highlight) or an empty well with an accent ring."""
    pad = U * 2
    n = int(size + pad * 2)
    t = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    b = [pad, pad, pad + size, pad + size]
    if filled:
        sh = Image.new("L", (n, n), 0)
        ImageDraw.Draw(sh).ellipse([b[0], b[1] + U * .8, b[2], b[3] + U * .8], fill=110)
        sh = sh.filter(ImageFilter.GaussianBlur(U * .9))
        lay = Image.new("RGBA", (n, n), dark + (0,))
        lay.putalpha(sh)
        t.alpha_composite(lay)
        disc = Image.new("RGBA", (n, n), mix(accent, dark, .16) + (255,))
        disc.paste(Image.new("RGBA", (n, n), mix(accent, (255, 255, 255), .30) + (255,)), mask=vmask((n, n), 1, 0, .8))
        m = Image.new("L", (n, n), 0)
        ImageDraw.Draw(m).ellipse(b, fill=255)
        t.paste(disc, (0, 0), m)
        hl = Image.new("L", (n, n), 0)
        ImageDraw.Draw(hl).ellipse([pad + size * .2, pad + size * .1, pad + size * .62, pad + size * .4], fill=150)
        hl = hl.filter(ImageFilter.GaussianBlur(size * .06))
        lay = Image.new("RGBA", (n, n), (255, 255, 255, 0))
        lay.putalpha(ImageChops.multiply(hl, m))
        t.alpha_composite(lay)
    else:
        d.ellipse(b, fill=dark + (46,))
        d.ellipse(b, outline=accent + (215,), width=max(2, round(size * .075)))
    im.alpha_composite(t, (int(cx - n / 2), int(cy - n / 2)))


def bead_rows(im, box, stamps, required, accent, rows=1, max_size=24, pad=7, dark=ESPRESSO):
    """Stamps inside `box` (working px), centred; never truncated: the size shrinks to fit any card length."""
    if required <= 0:
        return
    x0, y0, x1, y1 = box
    per = math.ceil(required / rows)
    gap = max(U * 2.5, (x1 - x0) * 0.018)
    size = min(max_size * U, (x1 - x0 - pad * U * 2 - gap * (per - 1)) / per, ((y1 - y0) - pad * U * 2 - gap * (rows - 1)) / rows)
    total_h = size * rows + gap * (rows - 1)
    for i in range(required):
        row, col = divmod(i, per)
        n_in_row = min(per, required - row * per)
        total_w = size * n_in_row + gap * (n_in_row - 1)
        cx = (x0 + x1) / 2 - total_w / 2 + col * (size + gap) + size / 2
        cy = (y0 + y1) / 2 - total_h / 2 + row * (size + gap) + size / 2
        bead(im, cx, cy, size, i < stamps, accent, dark)


def band(im, color, h_pt=3):
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, im.width, h_pt * U], fill=color + (255,))
    d.rectangle([0, 0, im.width, max(1, U // 2)], fill=mix(color, (255, 255, 255), .35) + (255,))


def finish(im, w, h):
    return im.convert("RGB").resize((w, h), Image.LANCZOS)


# ───────────────────────── the three directions ─────────────────────────
def olive_ground(w, h, look, plant_cx):
    im = ground(w, h, OLIVE, mix(OLIVE, IVORY, .05), mix(OLIVE, ESPRESSO, .10))
    glow(im, w * .16, h * .1, h * 1.1, IVORY, .16)
    glow(im, plant_cx, h * .55, h * .95, look["accent"], .20)
    glow(im, w * .55, h * 1.15, h * .9, ESPRESSO, .22)
    return im


def concept_a(kind, tier, stamps, required, g, state="ok"):
    """Üvegpolc: stamps in a clear-glass capsule, the plant in full colour behind a frosted pane."""
    look = TIERS[tier]
    hero = kind == "hero"
    Wp, Hp = (344, 112) if hero else (375, 123)
    w, h = Wp * U, Hp * U
    pane = (Wp - 12 - 94, 9, Wp - 12, Hp - 9) if hero else (Wp - 12 - 92, 12, Wp - 12, Hp - 10)
    im = olive_ground(w, h, look, (pane[0] + pane[2]) / 2 * U)
    band(im, look["band"])
    px = [v * U for v in pane]
    glass(im, px, 14 * U, FROST[0], FROST[1], U * 6, rim=mix(look["accent"], (255, 255, 255), .5), rim_a=.9)
    pw, ph = int(px[2] - px[0] - 8 * U), int(px[3] - px[1] - 9 * U)
    im.alpha_composite(plant_image(g, state, FULL, pw, ph), (int(px[0] + 4 * U), int(px[1] + 4 * U)))
    if required > 0:
        cap = (12, 22, pane[0] - 10, Hp - 18) if hero else (12, 77, pane[0] - 8, 113)
        cx = [v * U for v in cap]
        glass(im, cx, (14 if hero else 18) * U, CLEAR[0], CLEAR[1], U * 5, rim_a=.55)
        bead_rows(im, cx, stamps, required, look["accent"], rows=2 if hero and required >= 6 else 1, max_size=30 if hero else 22)
    return finish(im, Wp * 3, Hp * 3) if not hero else finish(im, 1032, 336)


def concept_b(kind, tier, stamps, required, g, state="ok"):
    """Maratott üveg: the stamp row keeps its full width; the plant is etched tone-on-tone behind it."""
    look = TIERS[tier]
    hero = kind == "hero"
    Wp, Hp = (344, 112) if hero else (375, 123)
    w, h = Wp * U, Hp * U
    im = olive_ground(w, h, look, w * .82)
    band(im, look["band"])
    # the plant stands on the glass shelf (strip) or beside it (hero); tone-on-tone, so the name can run over it
    top, bottom = (6, Hp - 6) if hero else (7, 79)
    bh = int((bottom - top) * U)
    bw = int(bh * 1.0)
    pl = plant_image(g, state, mono(mix(look["band"], IVORY, .3), mix(OLIVE, ESPRESSO, .4)), bw, bh)
    pl.putalpha(pl.getchannel("A").point(lambda v: int(v * .78)))
    im.alpha_composite(pl, (int(w - bw - (10 if hero else 16) * U), int(top * U)))
    if required > 0:
        cap = (12, 22, Wp - 12 - 100 - 8, Hp - 18) if hero else (12, 77, Wp - 12, 113)
        cx = [v * U for v in cap]
        glass(im, cx, (14 if hero else 18) * U, CLEAR[0], CLEAR[1], U * 4, rim=mix(look["accent"], (255, 255, 255), .6), rim_a=.6)
        bead_rows(im, cx, stamps, required, look["accent"], rows=2 if hero and required >= 6 else 1, max_size=30 if hero else 24)
    return finish(im, Wp * 3, Hp * 3) if not hero else finish(im, 1032, 336)


def concept_c(kind, tier, stamps, required, g, state="ok"):
    """Esti üveg: espresso evening ground, the plant lit under a glass cloche, stamps on smoked glass."""
    look = TIERS[tier]
    hero = kind == "hero"
    Wp, Hp = (344, 112) if hero else (375, 123)
    w, h = Wp * U, Hp * U
    dome = (Wp - 14 - 88, 8, Wp - 14, Hp - 9) if hero else (Wp - 14 - 86, 10, Wp - 14, Hp - 10)
    dcx = (dome[0] + dome[2]) / 2 * U
    im = ground(w, h, ESPRESSO, mix(ESPRESSO, OLIVE, .10), (26, 26, 19))
    if hero:  # the Google card around it stays olive (class colour), so the banner rises out of it
        im.paste(Image.new("RGBA", (w, h), OLIVE + (255,)), mask=vmask((w, h), 1, 0, .34))
    glow(im, w * .12, h * .2, h * 1.3, OLIVE, .55)
    glow(im, dcx, h * .62, h * .85, CHAMPAGNE, .42)
    glow(im, dcx, h * .5, h * .5, look["accent"], .22)
    band(im, look["band"])
    px = [v * U for v in dome]
    glass(im, px, 43 * U, ((255, 255, 255), .10), (ESPRESSO, .10), U * 3, rim=mix(look["accent"], (255, 255, 255), .55), rim_a=.85, shadow=.2, sheen=.10)
    pw, ph = int(px[2] - px[0] - 12 * U), int(px[3] - px[1] - 12 * U)
    im.alpha_composite(plant_image(g, state, EVENING, pw, ph), (int(px[0] + 6 * U), int(px[1] + 7 * U)))
    if required > 0:
        cap = (12, 22, dome[0] - 10, Hp - 18) if hero else (12, 77, dome[0] - 8, 113)
        cx = [v * U for v in cap]
        glass(im, cx, (14 if hero else 18) * U, ((255, 255, 255), .12), (ESPRESSO, .22), U * 5, rim=mix(look["accent"], (255, 255, 255), .4), rim_a=.5)
        bead_rows(im, cx, stamps, required, look["accent"], rows=2 if hero and required >= 6 else 1, max_size=30 if hero else 22, dark=(12, 12, 8))
    return finish(im, Wp * 3, Hp * 3) if not hero else finish(im, 1032, 336)


def current(kind, tier, stamps, required):
    sys.path.insert(0, str(REPO / "backend"))
    from app.wallet import artwork
    import io
    data = artwork.strip(tier, stamps, required, 3) if kind == "strip" else artwork.hero(tier, stamps, required)
    return Image.open(io.BytesIO(data)).convert("RGB")


# ───────────────────────── card-frame mocks ─────────────────────────
def font(size, weight="Regular"):
    f = ImageFont.truetype("/System/Library/Fonts/SFNS.ttf", size)
    try:
        f.set_variation_by_name(weight)
    except Exception:
        pass
    return f


def fake_qr(px):
    """Placeholder 21x21 code (the real pass encodes the 10-character member code at this size)."""
    n, rnd = 21, random.Random(7)
    im = Image.new("RGB", (n, n), "white")
    for y in range(n):
        for x in range(n):
            if rnd.random() < .48:
                im.putpixel((x, y), (0, 0, 0))
    d = ImageDraw.Draw(im)
    for ox, oy in ((0, 0), (14, 0), (0, 14)):
        d.rectangle([ox - 1, oy - 1, ox + 7, oy + 7], fill="white")
        d.rectangle([ox, oy, ox + 6, oy + 6], fill="black")
        d.rectangle([ox + 1, oy + 1, ox + 5, oy + 5], fill="white")
        d.rectangle([ox + 2, oy + 2, ox + 4, oy + 4], fill="black")
    return im.resize((px, px), Image.NEAREST)


TIER_HU = {"base": "Klubtag", "gold": "Arany"}


def apple_card(strip_im, tier, stamps, required, coffees, name, bg=OLIVE, label_col=None):
    S = 3
    fg, lab = PASS[tier]
    lab = label_col or lab
    W, H, M = 375 * S, 468 * S, 14 * S
    page = Image.new("RGB", (W + M * 2, H + M * 2), (236, 233, 226))
    card = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(card)
    logo = Image.open(ASSETS / f"logo-{tier}@3x.png").convert("RGBA")
    card.paste(logo, (12 * S, 8 * S), logo)
    d.text((W - 14 * S, 13 * S), TIER_HU[tier].upper(), font=font(11 * S, "Semibold"), fill=lab, anchor="ra")
    d.text((W - 14 * S, 27 * S), f"{stamps} / {required}", font=font(21 * S), fill=fg, anchor="ra")
    y0 = 64 * S
    card.paste(strip_im, (0, y0))
    size = 38
    while size > 16 and d.textlength(name, font=font(size * S, "Light")) > W - 32 * S:
        size -= 1
    d.text((16 * S, y0 + 8 * S), name, font=font(size * S, "Light"), fill=fg)
    line = TIER_HU[tier].upper() + (" TAG" if tier != "base" else "") + " · 2025 óta"
    d.text((16 * S, y0 + (14 + size) * S), line, font=font(11 * S, "Semibold"), fill=lab)
    y1 = y0 + 123 * S + 10 * S
    cols = [("KÁVÉK", str(coffees), "la", 16 * S), ("INGYEN KÁVÉK", str(coffees // 10), "ma", W // 2),
            (("BRONZIG", f"{max(1, 50 - coffees)} kávé") if tier == "base" else ("SZINT", "Arany")) + ("ra", W - 16 * S)]
    for label, value, anchor, x in cols:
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


def google_card(hero_im, tier, stamps, required, name):
    W, H, M = 1032, 1290, 36
    page = Image.new("RGB", (W + M * 2, H + M * 2), (236, 233, 226))
    card = Image.new("RGB", (W, H), OLIVE)
    d = ImageDraw.Draw(card)
    d.ellipse([48, 48, 148, 148], fill=(250, 246, 238))
    d.text((98, 98), "B", font=font(54, "Semibold"), fill=OLIVE, anchor="mm")
    d.text((176, 98), "Bros Cafe", font=font(42), fill=(255, 255, 255), anchor="lm")
    d.text((48, 196), "Bros Cafe Klubtag", font=font(66), fill=(255, 255, 255))
    d.text((48, 322), "Kávék", font=font(34), fill=(226, 232, 214))
    d.text((48, 368), f"{stamps} / {required}", font=font(48), fill=(255, 255, 255))
    d.text((W - 48, 322), TIER_HU[tier], font=font(34), fill=(226, 232, 214), anchor="ra")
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


# tier, stamps, required, coffees, plant state, name, tag
CASES = [
    ("base", 3, 10, 3, "ok", "Kovács Anna", "base-003"),
    ("base", 6, 10, 40, "ok", "Kovács Anna", "base-040"),
    ("base", 8, 10, 300, "ok", "Kovács Anna", "base-300"),
    ("gold", 2, 7, 3, "ok", "Nagy Bence", "gold-003"),
    ("gold", 4, 7, 40, "ok", "Nagy Bence", "gold-040"),
    ("gold", 6, 7, 300, "ok", "Nagy Bence", "gold-300"),
    ("base", 6, 10, 40, "droopy", "Kovács Anna", "base-040-thirsty"),
    ("gold", 6, 7, 300, "ok", "Szentgyörgyi-Horváth Krisztina", "gold-300-longname"),
]
CONCEPTS = {"a": (concept_a, OLIVE, None), "b": (concept_b, OLIVE, None), "c": (concept_c, ESPRESSO, TAUPE)}

if __name__ == "__main__":
    for key, (fn, bg, lab) in CONCEPTS.items():
        out = OUT / key
        out.mkdir(exist_ok=True)
        for tier, stamps, required, coffees, state, name, tag in CASES:
            g = REP[stage_of(coffees)]
            strip = fn("strip", tier, stamps, required, g, state)
            assert strip.size == (1125, 369)
            strip.save(out / f"strip-{tag}@3x.png", optimize=True)
            apple_card(strip, tier, stamps, required, coffees, name, bg, lab).save(out / f"apple-{tag}.png", optimize=True)
            if "longname" in tag:
                continue
            hero = fn("hero", tier, stamps, required, g, state)
            assert hero.size == (1032, 336)
            hero.save(out / f"hero-{tag}.png", optimize=True)
            google_card(hero, tier, stamps, required, name).save(out / f"google-{tag}.png", optimize=True)
    out = OUT / "current"
    out.mkdir(exist_ok=True)
    for tier, stamps, required, coffees, state, name, tag in CASES[1::3][:2]:
        strip = current("strip", tier, stamps, required)
        strip.save(out / f"strip-{tag}@3x.png")
        apple_card(strip, tier, stamps, required, coffees, name).save(out / f"apple-{tag}.png", optimize=True)
        hero = current("hero", tier, stamps, required)
        hero.save(out / f"hero-{tag}.png")
        google_card(hero, tier, stamps, required, name).save(out / f"google-{tag}.png", optimize=True)
    # one sheet of the strips for a quick look
    rows = [Image.open(OUT / k / f"strip-{c[6]}@3x.png") for c in CASES for k in "abc"]
    sheet = Image.new("RGB", (1125 * 3 + 40, (369 + 10) * len(CASES)), (236, 233, 226))
    for i, r in enumerate(rows):
        sheet.paste(r, (i % 3 * 1135 + 10, i // 3 * 379 + 5))
    sheet.resize((sheet.width // 3, sheet.height // 3), Image.LANCZOS).save(OUT / "sheet-strips.png")
    print("done")
