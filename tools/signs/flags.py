# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow==11.3.0"]
# ///
"""The boards at the stops, one for each name: `uv run tools/signs/flags.py [folder]` reads signs.json of that folder of sign facts
(default public/models/signs/south) and writes flags.{webp,json} beside it.
Form as at stops in Düsseldorf: light board, stop sign at the top left, name on a red band, lines and where they go below. No operator's
mark, no slogan. Names come from the sign facts of the game, lines from the region's own lists (OpenStreetMap)."""
import collections
import json
import pathlib
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'public/models/signs/south'
LINES = ROOT / 'regions/de-0211-duesseldorf/content/traffic'
W, H, GAP, COLS, S = 216, 372, 8, 9, 3  # pixels of a board, between two, boards in a row, drawn so many times larger
SIDE, AREA = 8192, 4096 * 8192  # of the sheet, pixels at most: what a graphics card takes as one picture
# on the plates of 2005, but not among the ways that are driven in the game
MORE = {'Josef-Kürten-Platz': ['730', '784'], 'Benrath Betriebshof': ['701']}

facts = json.loads((OUT / 'signs.json').read_text())
names = sorted({s['cell'][5:] for s in facts['stops']})
ends, serves, tram = collections.defaultdict(list), collections.defaultdict(set), set()
for f in ('lines', 'city-lines'):
    for line in json.loads((LINES / f'{f}.json').read_text())['lines']:
        to = line['to'].split(',')[0].replace("D'dorf ", '').replace(' Ostseite', '').replace(' Westseite', '')
        if to not in ends[line['ref']]:
            ends[line['ref']].append(to)
        if line['mode'] == 'tram':
            tram.add(line['ref'])
        for s in line['stops']:
            serves[s['name']].add(line['ref'])
for name, refs in MORE.items():
    serves[name].update(refs)

font = lambda px, narrow=False: ImageFont.truetype(str(ROOT / 'tools/signs/fonts' / ('D-DINCondensed-Bold.ttf' if narrow else 'D-DIN-Bold.ttf')), round(px * S))


def write(d, x, y, words, px, colour, room, anchor='lm'):
    """Narrower type, then smaller, until it fits."""
    f = font(px)
    if d.textlength(words, f) > room * S:
        f = font(px, True)
    while d.textlength(words, f) > room * S:
        px -= 0.5
        f = font(px, True)
    d.text((x * S, y * S), words, colour, f, anchor)


def box(d, x0, y0, x1, y1, colour, r=0):
    d.rounded_rectangle((x0 * S, y0 * S, x1 * S, y1 * S), r * S, colour)


def board(name):
    im = Image.new('RGB', (W * S, H * S), '#dfe2e1')
    d = ImageDraw.Draw(im)
    for r, c in ((56, '#00703a'), (52, '#f3c300'), (43, '#00703a'), (37, '#f3c300')):
        d.ellipse(((70 - r) * S, (70 - r) * S, (70 + r) * S, (70 + r) * S), c)
    for x in (54, 78):
        box(d, x, 46, x + 9, 94, '#00703a')
    box(d, 60, 66, 82, 74, '#00703a')
    box(d, 0, 138, W, 178, '#cf2a20')
    box(d, 0, 178, W, H, '#f0f1ef')
    write(d, 10, 158, name, 24, '#ffffff', W - 20)
    refs = sorted(serves[name])
    step = min(24, (H - 192) / max(1, len(refs)))
    for i, ref in enumerate(refs):
        y = 188 + step * (i + 0.5)
        rail = ref in tram
        box(d, 10, y - step * 0.41, 50, y + step * 0.41, '#1f4f86' if rail else '#e9b800', 2)
        write(d, 30, y, ref, step * 0.72, '#ffffff' if rail else '#141414', 36, 'mm')
        write(d, 57, y, ' / '.join(ends[ref][:2]), step * 0.66, '#1c1e20', W - 64)
    return im.resize((W, H), Image.LANCZOS)


def timetable():
    """Columns of times as marks that cannot be read."""
    im = Image.new('RGB', (W * S, H * S), '#eceded')
    d = ImageDraw.Draw(im)
    box(d, 0, 0, W, 40, '#cf2a20')
    box(d, 12, 14, 120, 26, '#f4e3e1')
    for half in (0, 1):
        top = 52 + half * 160
        box(d, 10, top, W - 10, top + 14, '#c9cdce')
        for row in range(17):
            y = top + 20 + row * 7.8
            box(d, 10, y, 22, y + 4.5, '#2a2d30')
            for k in range((row * 7 + half * 3) % 5 + 3):
                x = 32 + k * 21
                box(d, x, y, x + 12, y + 4, '#6b7074')
    return im.resize((W, H), Image.LANCZOS)


pictures = {**{n: board(n) for n in names}, '': timetable()}
# a whole city has many names: then every board is drawn smaller and the rows get longer
small = min(1, (AREA / (len(pictures) * (W + GAP) * (H + GAP))) ** 0.5 * 0.96)
w, h = round(W * small), round(H * small)
cols = max(COLS, -(-len(pictures) // (SIDE // (h + GAP))))
rows = -(-len(pictures) // cols)
size = (cols * (w + GAP), rows * (h + GAP))
assert max(size) <= SIDE, f'{len(pictures)} boards do not fit on one picture'
sheet = Image.new('RGB', size, '#e4e6e5')
cells = {}
for i, (name, im) in enumerate(pictures.items()):
    x, y = (i % cols) * (w + GAP) + GAP // 2, (i // cols) * (h + GAP) + GAP // 2
    sheet.paste(im if small == 1 else im.resize((w, h), Image.LANCZOS), (x, y))
    cells[name] = [round(v, 5) for v in (x / size[0], y / size[1], (x + w) / size[0], (y + h) / size[1])]
sheet.save(OUT / 'flags.webp', quality=88, method=6)
(OUT / 'flags.json').write_text(json.dumps({'version': 1, 'credit': '© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)', 'picture': 'flags.webp', 'cells': cells}, ensure_ascii=False, separators=(',', ':')) + '\n')
print(len(names), 'boards', size, (OUT / 'flags.webp').stat().st_size)
