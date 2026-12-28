# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["osmium", "numpy", "pillow", "scipy", "pyproj"]
# ///
"""What the land is like far beyond the baked world: one small picture of woods, towns and water for the far view.

    uv run tools/bake/far_land.py <extract.osm.pbf> regions/<id>/content/far/land.webp

50 m a point; red: share of town, green: share of wood, blue: metres to the water's edge / 2 + 127, below 127 in it.
Box and size are written beside it (land.json). Takes under half a minute; where the extract ends, the land is fields.
"""
import json
import os
import sys
import time

import numpy as np
import osmium
from PIL import Image, ImageDraw
from pyproj import Transformer
from scipy.ndimage import distance_transform_edt
src, out = sys.argv[1], sys.argv[2]
STEP = 50
X0, Z0, X1, Z1 = -19500, -27500, 33500, 22500
W, H = (X1 - X0) // STEP, (Z1 - Z0) // STEP
FINE = 2
tf = Transformer.from_crs(4326, 25832, always_xy=True)
WOOD = {('landuse', 'forest'), ('natural', 'wood')}
TOWN = {('landuse', v) for v in ('residential', 'industrial', 'commercial', 'retail', 'construction', 'railway')}
WATER = {('natural', 'water'), ('waterway', 'riverbank'), ('landuse', 'reservoir')}
layers = {k: Image.new('L', (W * FINE, H * FINE)) for k in ('wood', 'town', 'water')}
pens = {k: ImageDraw.Draw(v) for k, v in layers.items()}
def place(nodes):
    lon = [n.lon for n in nodes]; lat = [n.lat for n in nodes]
    e, n = tf.transform(lon, lat)
    s = FINE / STEP
    return list(zip((np.array(e) - 351000 - X0) * s, (-(np.array(n) - 5669000) - Z0) * s))
t0 = time.time(); count = dict.fromkeys(layers, 0)
fp = osmium.FileProcessor(src).with_locations().with_areas(osmium.filter.KeyFilter('landuse', 'natural', 'waterway')).with_filter(osmium.filter.KeyFilter('landuse', 'natural', 'waterway'))
for o in fp:
    if o.is_area():
        tags = {(t.k, t.v) for t in o.tags}
        kind = 'wood' if tags & WOOD else 'town' if tags & TOWN else 'water' if tags & WATER else None
        if not kind: continue
        for ring in o.outer_rings():
            p = place(ring)
            if len(p) > 2: pens[kind].polygon(p, fill=255); count[kind] += 1
            for hole in o.inner_rings(ring):
                q = place(hole)
                if len(q) > 2: pens[kind].polygon(q, fill=0)
def share(k): return np.asarray(layers[k].resize((W, H), Image.BOX))
def away(k):
    a = np.asarray(layers[k]) > 127
    d = (distance_transform_edt(~a) - distance_transform_edt(a)) * STEP / FINE
    return np.clip(d[::FINE, ::FINE] / 2 + 127, 0, 255).astype(np.uint8)
Image.fromarray(np.dstack([share('town'), share('wood'), away('water')]), 'RGB').save(out, lossless=True)
with open(os.path.splitext(out)[0] + '.json', 'w') as f:
    json.dump({'x0': X0, 'z0': Z0, 'step': STEP, 'width': W, 'height': H, 'credit': '© OpenStreetMap contributors, ODbL 1.0'}, f, ensure_ascii=False)
print(count, (W, H), os.path.getsize(out), 'bytes', round(time.time() - t0, 1), 's')
