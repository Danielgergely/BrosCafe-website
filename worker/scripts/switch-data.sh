#!/bin/sh
# Switch night data copy, one command: old VPS (Mongo + photos) → production D1 + R2, then the compare gate.
#   sh scripts/switch-data.sh rehearse   old site keeps running; imports into the LOCAL D1/R2 only (safe any time)
#   sh scripts/switch-data.sh go         stops the old API (freeze), imports into PRODUCTION. Daniel's OK only.
# Leaves the export (customer data) in the folder it prints: delete it after the switch.
set -eu
MODE=${1:-}
case "$MODE" in
  rehearse|go) ;;
  *) echo "usage: sh scripts/switch-data.sh rehearse|go"; exit 1 ;;
esac
VPS=root@92.119.123.141
COLLECTIONS="users members transactions analytics_events magic_tokens settings content products media contact_log game_runs wallet_registrations voided_passes wallet_stats sales_days live_sales sales_forecasts special_days social_posts"
cd "$(dirname "$0")/.."
OUT=$(mktemp -d "${TMPDIR:-/tmp}/broscafe-switch-$MODE.XXXX")
if [ "$MODE" = go ]; then WHERE=--remote; FREEZE=1; else
  WHERE="--local --persist-to $OUT/state"; FREEZE=0   # a throwaway local D1/R2, never the dev one
  npx wrangler d1 execute broscafe $WHERE --file schema.sql > /dev/null
  for m in migrations/*.sql; do npx wrangler d1 execute broscafe $WHERE --file "$m" > /dev/null; done
fi
T0=$(date +%s)
step() { echo "[$(( $(date +%s) - T0 ))s] $*"; }

step "1/5 export from the VPS (freeze=$FREEZE)"
ssh -o BatchMode=yes "$VPS" FREEZE=$FREEZE COLLECTIONS="'$COLLECTIONS'" sh -s > "$OUT/vps.tgz" <<'REMOTE' || { echo "✗ export on the VPS failed (message above, if any)"; exit 1; }
set -eu
one() { [ -n "$2" ] && [ "$(echo "$2" | wc -l)" -eq 1 ] || { echo "expected one $1 container, found: '$2'" >&2; exit 1; }; }
MONGO=$(docker ps --format '{{.Names}} {{.Image}}' | awk '$2 ~ /^mongo(:|$)/ {print $1}'); one mongo "$MONGO"
# Coolify names the pair mongo-<app>-<deploy> / backend-<app>-<deploy>; found even when stopped (a rerun after the freeze)
API=$(echo "$MONGO" | sed 's/^mongo-/backend-/')
ENV=$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$API") || { echo "no container $API" >&2; exit 1; }
DB=$(echo "$ENV" | sed -n 's/^DB_NAME=//p'); MEDIA=$(echo "$ENV" | sed -n 's/^MEDIA_DIR=//p')
[ -n "$DB" ] && [ -n "$MEDIA" ] || { echo "no DB_NAME/MEDIA_DIR on $API" >&2; exit 1; }
echo "mongo: $MONGO, api: $API, db: $DB, media: $MEDIA" >&2
if [ "$FREEZE" = 1 ]; then docker stop "$API" >&2; echo "old API stopped: $API (rollback: docker start $API)" >&2; fi
W=/root/switch-$(date +%Y%m%d-%H%M%S); mkdir -p "$W/export"
docker exec "$MONGO" sh -c 'rm -rf /tmp/sw && mkdir /tmp/sw'
# mongoexport writes an empty file (not []) for a collection that was never created
EXIST=$(docker exec "$MONGO" mongo --quiet "$DB" --eval 'db.getCollectionNames().join(" ")')
for c in $COLLECTIONS; do
  case " $EXIST " in
    *" $c "*) docker exec "$MONGO" mongoexport --quiet --db "$DB" --collection "$c" --jsonArray --out "/tmp/sw/$c.json" ;;
    *) docker exec "$MONGO" sh -c "echo '[]' > /tmp/sw/$c.json"; echo "  $c: no such collection on the old system, exported as empty" >&2 ;;
  esac
done
docker exec "$MONGO" mongodump --quiet --db "$DB" --gzip --archive=/tmp/sw/backup.dump.gz
docker cp "$MONGO:/tmp/sw/." "$W/export/"
mv "$W/export/backup.dump.gz" "$W/"
docker cp "$API:$MEDIA" "$W/media"
echo "kept on the VPS: $W (mongodump + export)" >&2
tar -C "$W" -czf - export media
REMOTE
tar -C "$OUT" -xzf "$OUT/vps.tgz"
for c in $COLLECTIONS; do [ -s "$OUT/export/$c.json" ] || { echo "missing $c.json"; exit 1; }; done

step "2/5 rows only the new system has (from production, read-only)"
node -e '
const { execFileSync } = require("node:child_process");
const keep = {};
for (const c of ["settings", "media", "products", "content"]) {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "broscafe", "--remote", "--json", "--command", `SELECT doc FROM ${c}`], { encoding: "utf8", maxBuffer: 1 << 28 });
  keep[c] = JSON.parse(out)[0].results.map((r) => JSON.parse(r.doc));
}
require("node:fs").writeFileSync(process.argv[1], JSON.stringify(keep));
' "$OUT/keep.json"

step "3/5 import into D1 ($WHERE)"
node scripts/import-mongo.mjs "$OUT/export" "$OUT/import.sql" "$OUT/keep.json"
npx wrangler d1 execute broscafe $WHERE --yes --file "$OUT/import.sql" > "$OUT/d1.log" 2>&1 || { tail -20 "$OUT/d1.log"; exit 1; }

step "4/5 photos to R2 ($WHERE)"
n=0
for f in "$OUT"/media/*; do
  [ -f "$f" ] || continue
  npx wrangler r2 object put "broscafe-media/$(basename "$f")" --file "$f" $WHERE -J eu > /dev/null 2>&1 || { echo "upload failed: $f"; exit 1; }
  n=$((n + 1))
done
echo "  $n photo(s)"

step "5/5 compare"
if node scripts/compare.mjs "$OUT/export" $(echo $WHERE | sed 's/--local //'); then
  step "DONE. Export (customer data, delete after the switch): $OUT"
else
  echo "STOP: differences above. Do not switch. Old site back: ssh $VPS docker start <api container printed above>"
  exit 1
fi
