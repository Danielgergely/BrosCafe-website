#!/bin/sh
# Uploads the v2 Wallet art (scripts/render_wallet_art_v2.py) to PRODUCTION R2 (broscafe-media, EU), in chunks of 100
# with retries. Re-runnable: a finished chunk is skipped. Must finish before the Worker that reads wallet-art/v2/ ships.
#   sh worker/scripts/upload_wallet_art_v2.sh OUT_DIR            (add --local to fill the local dev bucket instead)
set -eu
OUT=$(cd "${1:?usage: upload_wallet_art_v2.sh OUT_DIR [--local]}" && pwd)
WHERE=${2:---remote}
cd "$(dirname "$0")/.."
CHUNKS="$OUT/chunks100"
mkdir -p "$CHUNKS"
node -e '
const fs = require("fs");
const all = JSON.parse(fs.readFileSync(process.argv[1] + "/bulk.json", "utf8"));
for (let i = 0; i < all.length; i += 100)
  fs.writeFileSync(`${process.argv[2]}/${String(i / 100).padStart(3, "0")}.json`, JSON.stringify(all.slice(i, i + 100)));
console.log(`${all.length} files in ${Math.ceil(all.length / 100)} chunks`);
' "$OUT" "$CHUNKS"
for f in "$CHUNKS"/*.json; do
  [ -e "$f.done$WHERE" ] && continue
  n=0
  until npx wrangler r2 bulk put broscafe-media "$WHERE" -J eu -f "$f" --ct image/png \
      --cc "public, max-age=31536000, immutable" --concurrency 3 >"$f.log" 2>&1; do
    n=$((n + 1))
    [ "$n" -ge 10 ] && { echo "chunk $f failed 10 times, see $f.log; run again to resume"; exit 1; }
    echo "chunk $(basename "$f") failed, retry $n"; sleep $((n * 15))
  done
  touch "$f.done$WHERE"
  echo "chunk $(basename "$f") done"
done
echo "all chunks uploaded ($WHERE)"
