#!/bin/sh
# After the switch deploy: is broscafe.hu served by the Worker, with the right settings? Read-only. Exit 1 on any ✗.
#   sh scripts/switch-check.sh
B=https://broscafe.hu
bad=0
ok() { echo "✓ $1"; }
no() { echo "✗ $1"; bad=1; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
loc() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$@"; }

echo "DNS: broscafe.hu → $(dig +short A broscafe.hu | tr '\n' ' ')(should be Cloudflare 104.x/172.x, not 92.119.123.141)"
[ "$(curl -s $B/api/after-hours/availability | grep -c '"bookings_open":false')" = 1 ] && ok "Worker answers on broscafe.hu, bookings off" || no "broscafe.hu is not the Worker (or bookings are on)"
[ "$(code $B/)" = 200 ] && ok "home 200" || no "home $(code $B/)"
[ "$(code $B/etlap/)" = 200 ] && ok "/etlap/ 200" || no "/etlap/ $(code $B/etlap/)"
case "$(loc https://www.broscafe.hu/kapcsolat/)" in "308 $B/kapcsolat/") ok "www → apex";; *) no "www: $(loc https://www.broscafe.hu/kapcsolat/)";; esac
case "$(loc https://new.broscafe.hu/etlap/)" in "308 $B/etlap/") ok "new → apex";; *) no "new: $(loc https://new.broscafe.hu/etlap/)";; esac
case "$(loc http://broscafe.hu/)" in 30[18]\ https://broscafe.hu/) ok "http → https";; *) no "http: $(loc http://broscafe.hu/)";; esac
case "$(loc https://broscafe.gracelabs.dev/x)" in "302 $B/x") ok "old preview → apex";; *) no "preview: $(loc https://broscafe.gracelabs.dev/x)";; esac
case "$(loc $B/menu)" in 301*) ok "old React URL /menu redirects";; *) no "/menu: $(loc $B/menu)";; esac
[ "$(curl -s $B/api/cafe | grep -c '7:30-18:00')" = 1 ] && ok "/api/cafe hours" || no "/api/cafe"
[ "$(curl -s -o /dev/null -w '%{http_code} %{content_type}' $B/api/wallet/hero/v2/gold/p8/6-10.png)" = "200 image/png" ] && ok "Wallet v2 art served" || no "Wallet v2 art"
[ "$(code $B/api/media/709ac4d77e9ee88876fa5e47512f0de2.jpg)" = 200 ] && ok "reel cover photo (kept from the new admin)" || no "reel cover photo"
[ "$(code $B/api/admin/members)" = 401 ] && ok "admin needs login" || no "admin $(code $B/api/admin/members)"
exit $bad
