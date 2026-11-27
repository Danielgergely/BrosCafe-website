"""Wallet artwork v2, design "C softer" (docs/wallet-redesign/NOTES.md, round 3; decision 2026-11-25).

Draws with the round-3 generator (docs/wallet-redesign/scripts/gen3.py): deep olive glass, the coffee plant in a cloche,
stamps as glass beads. Only cards of up to 12 stamps get v2 art; longer cards keep the v1 files under wallet-art/.
Per tier x required 0..12 x stamps 0..required (91 states) x plant variant (p0..p8 = stage, "off" = plant hidden):
strip 1x/2x/3x (Apple) + hero (Google, rising out of the olive card class) = 18,200 files under wallet-art/v2/.

    backend/.venv/bin/python worker/scripts/render_wallet_art_v2.py OUT_DIR
    backend/.venv/bin/python worker/scripts/render_wallet_art_v2.py OUT_DIR --strip-only   # Apple strips only
    sh worker/scripts/upload_wallet_art_v2.sh OUT_DIR        # prod R2; must finish BEFORE the code that uses v2 ships
"""
import json
import sys
import time
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.argv[1:] = [str(ROOT)] + sys.argv[1:]  # gen.py reads the repo path from argv[1]
sys.path.insert(0, str(ROOT / "docs" / "wallet-redesign" / "scripts"))

from PIL import Image  # noqa: E402

import gen3  # noqa: E402  (imports gen + gen2 and installs the round-3 plant)

OUT_ARG = sys.argv[2] if len(sys.argv) > 2 else None
STRIP_ONLY = "--strip-only" in sys.argv[3:]
TIERS = ["base", "bronze", "silver", "gold", "diamond"]
MAX_REQUIRED = 12  # keep in step with V2_MAX_REQUIRED in src/wallet/artwork.ts
VARIANTS = [f"p{s}" for s in range(9)] + ["off"]
SOFTER = gen3.SHADES["softer"]["bg"]
PREFIX = "wallet-art/v2"
STRIP = [(1, ""), (2, "@2x"), (3, "@3x")]

gen3.finish = lambda im, w, h: im.convert("RGB")  # keep the working size; scaled per output below
_plant = gen3.plant_image
_cached = lru_cache(maxsize=64)(lambda g, state, w, h: _plant(g, state, gen3.EVENING, w, h))
gen3.plant_image = lambda g, state, pal, w, h: _cached(g, state, w, h)  # one plant per stage and size, reused


def save(im, size, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    # 256 colours, dithered: looks the same and halves the upload (NOTES.md round 1, "Size")
    im = im.resize(size, Image.LANCZOS).quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    im.save(path, format="PNG", optimize=True)
    return path.stat().st_size


def render(job):
    out, tier, variant, stamps, required = job
    out = Path(out)
    plant = variant != "off"
    g = gen3.REP[int(variant[1:])] if plant else 0
    n = 0
    rels = []
    strip = gen3.concept("strip", tier, stamps, required, g, SOFTER, plant)
    for scale, suffix in STRIP:
        rel = f"strip/{tier}/{variant}/{stamps}-{required}{suffix}.png"
        n += save(strip, (375 * scale, 123 * scale), out / rel)
        rels.append(rel)
    if STRIP_ONLY:
        return rels, n
    hero = gen3.concept("hero", tier, stamps, required, g, SOFTER, plant, card=gen3.OLIVE)
    rel = f"hero/{tier}/{variant}/{stamps}-{required}.png"
    n += save(hero, (1032, 336), out / rel)
    rels.append(rel)
    return rels, n


def jobs(out):
    for tier in TIERS:
        for variant in VARIANTS:
            for required in range(MAX_REQUIRED + 1):
                for stamps in range(required + 1):
                    yield (out, tier, variant, stamps, required)


if __name__ == "__main__":
    if not OUT_ARG:
        sys.exit(__doc__)
    out = Path(OUT_ARG).resolve()
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    with Pool() as pool:
        done = pool.map(render, list(jobs(str(out))), chunksize=8)
    rels = [r for rs, _ in done for r in rs]
    (out / "bulk.json").write_text(json.dumps([{"key": f"{PREFIX}/{r}", "file": str(out / r)} for r in rels]))
    print(f"{len(rels)} images, {sum(n for _, n in done) / 1e6:.1f} MB in {out}, {time.time() - t0:.0f} s")
