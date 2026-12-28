#!/bin/sh
# Lays a further motorway part over a world that is joined already and holds an earlier part. The earlier squares stay as they are.
#   add.sh <further part> <joined world> <earlier part> <out folder>
# The further part must have been baked with --pin on the earlier part's alignment.json, and hold none of the world's squares
# but those its manifest names in `replaces` (roadside/reopen.py).
set -eu
[ $# -eq 4 ] || { echo "usage: add.sh <further part> <joined world> <earlier part> <out folder>" >&2; exit 2; }
P=$1; W=$2; E=$3; O=$4
for w in "$P" "$W" "$E"; do [ ! "$O" -ef "$w" ] || { echo "$O is an input too: nothing written or removed" >&2; exit 1; }; done
python3 - "$P" "$W" <<'EOF'
import json, sys
p, w = (json.load(open(f + "/manifest.json")) for f in sys.argv[1:])
again = set(p.get("replaces", []))
p, w = ({t["id"] for t in m["tiles"]} for m in (p, w))
if p & w - again:
    sys.exit(f"the world has squares of this part already: {sorted(p & w - again)[:5]}. For a new bake of them use over.sh")
if again - w:
    sys.exit(f"the world lacks the squares this part was made for: {sorted(again - w)[:5]}")
EOF
python3 tools/mix_world.py --centre "$P" --around "$W" --out "$O"
node tools/far.mjs --world "$O"
sh "$(dirname "$0")/finish.sh" "$O" "$E" "$P"
[ -z "$(find -L "$O" -type l)" ] || { echo "dead links in $O"; exit 1; }
