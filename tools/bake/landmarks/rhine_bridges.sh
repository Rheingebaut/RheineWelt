#!/bin/bash
# The Rhine bridges, the Girardetbrücke and the quay at the Zollhof on top of a finished city world: all steps in their order
# (regions/de-0211-duesseldorf/docs/landmarks-city.md), one addition with FILES.txt at the end. Runs again on any newer world, also after
# others changed the same squares. Never writes into the world.
#
#   bash tools/bake/landmarks/rhine_bridges.sh <world> <raw folder with the LoD2 files> <work folder, new>
#
# The addition lies in <work folder>/addition. <world> may be a cut-out that holds only the squares named in rhine_bridges.squares.
set -euo pipefail
WORLD="$(cd "$1" && pwd)"; RAW="$(cd "$2" && pwd)"; WORK="$3"
[ -e "$WORK" ] && { echo "$WORK exists already: choose a new name"; exit 1; }
B="$(cd "$(dirname "$0")/.." && pwd)"
export GAME_DATA="${GAME_DATA:-$RAW}" GAME_WORLD="$WORLD"
MODELS="theodor_heuss fleher suedbruecke hammer rheinkniebruecke oberkasseler girardet zollhof_quay"
mkdir -p "$WORK"
# a copy of the squares it works on: links are followed, so nothing is written through them
mkdir "$WORK/w"; cp "$WORLD/manifest.json" "$WORK/w/"
while read -r t; do
  for d in tiles bridges roads barriers; do
    for f in "$WORLD/$d/$t" "$WORLD/$d/$t.json"; do if [ -e "$f" ]; then mkdir -p "$WORK/w/$d"; cp -RL "$f" "$WORK/w/$d/"; fi; done
  done
done < "$(dirname "$0")/rhine_bridges.squares"
mkdir -p "$WORK/w/landmarks" "$WORK/addition"
lay() {
  rsync -a --exclude FILES.txt --exclude report.json --exclude landmarks.json "$WORK/$1/" "$WORK/w/"
  rsync -a --exclude FILES.txt --exclude report.json --exclude landmarks.json "$WORK/$1/" "$WORK/addition/"
}
uv run -q "$B/landmarks/build.py" $MODELS --world "$WORLD" --raw "$RAW" --out "$WORK/models" | grep "near.glb {"
uv run -q "$B/landmarks/level_deck.py" --world "$WORK/w" --out "$WORK/a1" --from=-10000,-6320 --to=-9500,-6466 --half 5.5 --heights "250:46.1,275:46.25,300:46.45,350:46.8,400:47.1,450:47.2,500:47.2,550:47.1,600:46.9,650:46.6,690:46.35"
lay a1
uv run -q "$B/full_area/river_spans.py" --world "$WORK/w" --out "$WORK/a2" --tiles=-15_-22,-16_-22,-14_-8,-13_-8,-19_-11,-20_-11,-19_-13,-19_-14,-20_-13
lay a2
uv run -q "$B/landmarks/free_span.py" --world "$WORK/w" --out "$WORK/a5" \
  --span=-7390.3,-8103.7,-7068.5,-7646.6,18.5 \
  --span=-7142.5,-8956.1,-6617.7,-8944.2,19 \
  --thin=-7558.4,-8342.5,-7390.3,-8103.7,52,13 \
  --thin=-6520.4,-3629.2,-6629.1,-3018.8,26,34 \
  --thin=-9328.5,-5346.8,-9086.3,-5317.0,17,26 \
  --thin=-9979.6,-5426.7,-9737.4,-5396.9,17,26 \
  --span=-7575.6,-10513.4,-7215.1,-10824.3,16 \
  --span=-6520.4,-3629.2,-6455.5,-3993.5,26 \
  --span=-9737.4,-5396.9,-9328.5,-5346.8,17 \
  --span=-9718.7,-6402.1,-9352.1,-6509.2,14 \
  --clear=-6554,-3637.2,10 \
  --clear=-6486,-3625.2,10
lay a5
uv run -q "$B/landmarks/river_bank.py" --world "$WORK/w" --out "$WORK/a6" \
  --strip=-7392.6,-8107.0,-7074.0,-7654.4,-28,22 \
  --strip=-7446.2,-8183.0,-7392.6,-8107.0,-36,30 \
  --strip=-7512.4,-8277.1,-7446.2,-8183.0,-50,46 \
  --strip=-7147.5,-8956.2,-6640.7,-8944.8,-37,25 \
  --strip=-7713.4,-10394.6,-7206.0,-10832.1,-38,17 \
  --strip=-6572.6,-3335.8,-6446.4,-4044.7,-24,62 \
  --strip=-9979.6,-5426.7,-9086.3,-5317.0,-36,16 \
  --strip=-9740.8,-6395.7,-9270.5,-6533.0,-36,24 \
  --strip=-9913.6,-6345.2,-9740.8,-6395.7,-16,20 \
  --bank=-7480,-9180,-6860,-7690 \
  --bank=-7900,-10930,-7320,-10180 \
  --bank=-9460,-5720,-9180,-5040 \
  --bank=-6960,-3790,-6080,-3440 \
  --strip=-6109.5,-8120.6,-6080,-8120.6,-8.5,7.5 \
  --quay=ZOLLHOF
lay a6
uv run -q "$B/landmarks/into_world.py" --world "$WORK/w" --out "$WORK/a3" --raw "$RAW" --landmarks $(for m in $MODELS; do echo "$WORK/models/$m"; done)
lay a3
uv run -q "$B/full_area/deck_lamps.py" --world "$WORK/w" --out "$WORK/a4" --tiles=-15_-22,-16_-22,-16_-21,-14_-8,-13_-8,-14_-7,-19_-11,-20_-11 --ways w4440565,w4440598,w1382532819,w1382532820,w372549311,w500532313,w1203980008,w1203434216,w154653058,w145411941,w468511901
lay a4
python3 "$B/landmarks/files_list.py" "$WORLD" "$WORK/addition"
