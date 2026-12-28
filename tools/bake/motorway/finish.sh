#!/bin/sh
# After the joining: the lanes for the traffic, which commit baked the motorways, and the motorways of the part open for the route finder:
# the survey (tools/far.mjs) takes the wall under a bridge's first metre, or the rail of the bridge above, for one across the road; check.py
# has driven every lane of the part and found no wall and no low place (open_roads.py; an ordinary road only where its solids are free).
#   finish.sh <joined world> <motorway part> [<further part of another solution> ...]     the further ones go on from the first (corridor.py --pin)
set -eu
W=$1; shift
python3 - "$W/manifest.json" "$@" <<'EOF'
import json, sys
m = json.load(open(sys.argv[1]))
m["motorwayBuild"] = json.load(open(sys.argv[-1] + "/manifest.json")).get("motorwayBuild")
m["motorwayLanes"] = "motorway-lanes.json"
json.dump(m, open(sys.argv[1], "w"), ensure_ascii=False, separators=(",", ":"))
EOF
python3 "$(dirname "$0")/open_roads.py" "$W" "$@"
python3 "$(dirname "$0")/../../traffic/motorway_lanes.py" "$1/alignment.json" $(shift; for p in "$@"; do printf ' --beside %s/alignment.json' "$p"; done) --out "$W/motorway-lanes.json"
