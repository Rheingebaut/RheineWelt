# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "pillow"]
# ///
"""Makes a new figure of the people pack from two figures that are in it: the head of one on the body of the other.

  uv run tools/assets/people/compose.py [folder to write to, default: the pack]

Makes `player_alex`, the figure the player gets with "nicht-binär" (src/avatar/). All figures of the pack have the same
joints, so the head is carried over joint by joint; long hair at the back is left out, the hands get the skin of the face,
the clothes other colours. Both bodies are made, the detailed one and the simple one for far away.
"""
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

PACK = Path(__file__).resolve().parents[3] / 'public/models/people'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else PACK
NAME, HEAD, BODY = 'player_alex', 'woman_sport', 'teen_mo'
KINDS = {5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
CLIPS = ('clips_f', 'clips_m')  # which movements the two are made for
# every joint of the face hangs below the head
FACE = ['REye', 'LEye', 'MJaw', 'RMasseter', 'LMasseter', 'MUpperLip', 'RCaninus', 'LCaninus', 'REyeBlinkBottom', 'LEyeBlinkBottom', 'RUpperlip', 'LUpperlip',
        'RMouthCorner', 'LMouthCorner', 'RCheek', 'LCheek', 'REyeBlinkTop', 'LEyeBlinkTop', 'RInnerEyebrow', 'LInnerEyebrow', 'MMiddleEyebrow', 'ROuterEyebrow',
        'LOuterEyebrow', 'MNose', 'MBottomLip', 'MTongue', 'LMouthBottom', 'RMouthBottom']
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class File:
    def __init__(self, name):
        b = (PACK / f'{name}.glb').read_bytes()
        n = struct.unpack_from('<I', b, 12)[0]
        self.j, self.bin = json.loads(b[20:20 + n]), b[28 + n:]
        if 'skins' not in self.j:  # a file of movements
            return
        self.names = [self.j['nodes'][i]['name'] for i in self.j['skins'][0]['joints']]
        # row vectors: v @ inverse_bind = in the joint's own space
        self.binds = self.read(self.j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).astype(float)

    def view(self, i):
        v = self.j['bufferViews'][i]
        return self.bin[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]

    def read(self, i):
        a = self.j['accessors'][i]
        assert 'byteStride' not in self.j['bufferViews'][a['bufferView']]
        d = np.frombuffer(self.view(a['bufferView']), KINDS[a['componentType']], a['count'] * WIDE[a['type']], a.get('byteOffset', 0))
        d = d.reshape(a['count'], -1).copy()
        return d / 32767 if a['componentType'] == 5122 else d

    def part(self, k):
        p = self.j['meshes'][0]['primitives'][k]
        d = {n: self.read(i) for n, i in p['attributes'].items()}
        return {**d, 'index': self.read(p['indices']).reshape(-1, 3).astype(np.int64)}

    def texture(self, i):
        return self.view(self.j['images'][self.j['textures'][i]['extensions']['EXT_texture_webp']['source']]['bufferView'])

    def picture(self, i):
        return Image.open(io.BytesIO(self.texture(i)))


def keep(part, triangles):
    """Only these triangles, and the points they need."""
    index = part['index'][triangles]
    used, new = np.unique(index, return_inverse=True)
    return {**{n: d[used] for n, d in part.items() if n != 'index'}, 'index': new.reshape(-1, 3)}


def carry(part, a, b, grow=1.0):
    """The part of figure `a` on the joints of figure `b`; the face goes along with the head in one piece. `grow`: size of the head against what the joints say, from the neck."""
    to = np.array([b.names.index(n) for n in a.names])
    head = a.names.index('Head')
    move = np.stack([a.binds[k] @ np.linalg.inv(b.binds[to[k]]) for k in (head if n in FACE else i for i, n in enumerate(a.names))])
    w = part['WEIGHTS_0'] / 255.0
    w /= w.sum(1, keepdims=True)
    m = np.einsum('vk,vkij->vij', w, move[part['JOINTS_0']])
    v = np.einsum('vi,vij->vj', np.c_[part['POSITION'], np.ones(len(m))], m)[:, :3]
    n = np.einsum('vi,vij->vj', part['NORMAL'].astype(float), m[:, :3, :3])
    neck = np.linalg.inv(b.binds[b.names.index('Neck')])[3, :3]
    out = dict(part)
    out['POSITION'] = ((v - neck) * grow + neck).astype(np.float32)
    out['NORMAL'] = (n / np.linalg.norm(n, axis=1, keepdims=True)).astype(np.float32)
    out['JOINTS_0'] = to[part['JOINTS_0']].astype(np.uint8)
    return out


def local(node):
    """A joint's place in its parent, for row vectors."""
    m = np.eye(4)
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
                          [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]]) * np.array(node.get('scale', [1, 1, 1]))[:, None]
    m[3, :3] = node.get('translation', [0, 0, 0])
    return m


def face_pose(f, clips, joints):
    """Where the joints of the face are in the head while the figure stands: the middle value of the standing movement."""
    c = File(clips)
    idle = next(a for a in c.j['animations'] if a['name'] == 'idle')
    nodes = {n['name']: dict(n) for n in f.j['nodes']}
    parent = {f.j['nodes'][k]['name']: n['name'] for n in f.j['nodes'] for k in n.get('children', [])}
    for ch in idle['channels']:
        name = c.j['nodes'][ch['target']['node']]['name']
        d = c.read(idle['samplers'][ch['sampler']]['output']).astype(float)
        if d.shape[1] == 4:
            d *= np.sign(d @ d[0])[:, None]
        v = np.median(d, 0)
        nodes[name][ch['target']['path']] = v / np.linalg.norm(v) if len(v) == 4 else v
    out = {}
    for j in joints:
        m, at = np.eye(4), j
        while at != 'Head':
            m, at = m @ local(nodes[at]), parent[at]
        out[j] = m
    return out


def painted(shape, part, triangles, size=2):
    """Which points of a picture the given triangles use."""
    h, w = shape
    mask = np.zeros((h, w), bool)
    for t in part['index'][triangles]:
        uv = part['TEXCOORD_0'][t] % 1.0 * [w, h]
        x0, y0 = np.floor(uv.min(0)).astype(int) - size
        x1, y1 = np.ceil(uv.max(0)).astype(int) + size
        if x1 - x0 > w / 2 or y1 - y0 > h / 2:
            continue
        x, y = np.meshgrid(np.arange(max(0, x0), min(w, x1)), np.arange(max(0, y0), min(h, y1)))
        a, b, c = uv
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-6:
            continue
        s = np.sign(area)
        inside = np.ones(x.shape, bool)
        for p, q in ((a, b), (b, c), (c, a)):
            e = ((q[0] - p[0]) * (y + 0.5 - p[1]) - (q[1] - p[1]) * (x + 0.5 - p[0])) * s
            inside &= e >= -size * np.linalg.norm(q - p)
        mask[y[inside], x[inside]] = True
    return mask


def on_joints(f, part, test):
    """Triangles that hang mostly on joints whose name passes the test."""
    ok = np.array([test(n) for n in f.names])
    share = (ok[part['JOINTS_0']] * (part['WEIGHTS_0'] / 255.0)).sum(1)
    return share[part['index']].mean(1) > 0.5


def tone(rgb, mask, mean, spread=1.0):
    """The masked points get this mean colour and keep their light and dark."""
    now = rgb[mask].mean(0)
    rgb[mask] = np.clip(mean + (rgb[mask] - now) * spread * (np.mean(mean) / np.mean(now)) ** 0.5, 0, 255)


def dye(rgb):
    """Other clothes than Mo's: a light shirt instead of the orange one, the jacket dark red."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    light = rgb @ [0.2126, 0.7152, 0.0722]
    shirt = (r > 1.35 * g) & (g > 1.2 * b) & (r > 120)
    jacket = (g >= r * 0.98) & (g > 1.22 * b) & ~shirt
    for mask, colour in ((shirt, [176, 172, 160]), (jacket, [104, 34, 40])):
        if mask.any():
            rgb[mask] = np.clip(light[mask, None] / light[mask].mean() * np.array(colour, float), 0, 255)
    return rgb


def webp(rgb, quality=88):
    out = io.BytesIO()
    Image.fromarray(np.uint8(np.round(rgb))).save(out, 'WEBP', quality=quality, method=6)
    return out.getvalue()


def write(name, base, parts, materials, pictures):
    """A file like `base`, with these parts. `materials`: as in glTF, texture numbers count `pictures`."""
    j = json.loads(json.dumps(base.j))
    views, accessors, blob = [], [], bytearray()

    def view(data, target=None):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})})
        blob.extend(data)
        return len(views) - 1

    def accessor(d, component, kind, target=None, **more):
        accessors.append({'bufferView': view(d.tobytes(), target), 'componentType': component, 'count': len(d), 'type': kind, **more})
        return len(accessors) - 1

    primitives = []
    for k, p in enumerate(parts):
        at = {
            'POSITION': accessor(p['POSITION'], 5126, 'VEC3', 34962, min=p['POSITION'].min(0).tolist(), max=p['POSITION'].max(0).tolist()),
            'NORMAL': accessor(p['NORMAL'], 5126, 'VEC3', 34962), 'TEXCOORD_0': accessor(p['TEXCOORD_0'], 5126, 'VEC2', 34962),
            'JOINTS_0': accessor(p['JOINTS_0'], 5121, 'VEC4', 34962), 'WEIGHTS_0': accessor(p['WEIGHTS_0'], 5121, 'VEC4', 34962, normalized=True),
        }
        primitives.append({'attributes': at, 'indices': accessor(p['index'].astype(np.uint16).reshape(-1, 1), 5123, 'SCALAR', 34963), 'material': k})
    j['skins'][0]['inverseBindMatrices'] = accessor(base.binds.astype(np.float32).reshape(-1, 16), 5126, 'MAT4')
    j['meshes'] = [{'name': name, 'primitives': primitives}]
    was = base.j['meshes'][0]['name']
    for n in j['nodes']:
        if n.get('name') == was:
            n['name'] = name
    j['materials'] = materials
    j['images'] = [{'mimeType': 'image/webp', 'bufferView': view(p)} for p in pictures]
    j['textures'] = [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(pictures))]
    j['accessors'], j['bufferViews'] = accessors, views
    while len(blob) % 4:
        blob.append(0)
    j['buffers'] = [{'byteLength': len(blob)}]
    text = json.dumps(j, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    (OUT / f'{name}.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(name, sum(len(p['index']) for p in parts), 'triangles', len(blob) // 1024, 'kB')


GROW = 1.07


def fit_face(a, b, grow):
    """The movements of `b` hold the face of another kind of head. Each joint of the face gets a new resting place in the
    file, so that the face of `a` looks in them as it does in its own."""
    neck = np.linalg.inv(b.binds[b.names.index('Neck')])[3, :3]
    g = np.diag([grow, grow, grow, 1.0])
    g[3, :3] = neck * (1 - grow)
    ha, hb = a.binds[a.names.index('Head')], b.binds[b.names.index('Head')].copy()
    back = np.linalg.inv(np.linalg.inv(hb) @ g @ hb)  # out of the grown head, in the head's own space
    pa, pb = (face_pose(f, c, FACE) for f, c in ((a, CLIPS[0]), (b, CLIPS[1])))
    for n in FACE:
        b.binds[b.names.index(n)] = hb @ back @ np.linalg.inv(ha) @ a.binds[a.names.index(n)] @ pa[n] @ np.linalg.inv(back) @ np.linalg.inv(pb[n])


def part_of(part, f, joint):
    """Picture places of the points this joint moves most."""
    w = ((part['JOINTS_0'] == f.names.index(joint)) * part['WEIGHTS_0']).sum(1)
    return part['TEXCOORD_0'][w > 0.8 * w.max()]


def short(part):
    """Without the tail of hair: what lies behind and below the back of the head."""
    p = part['POSITION'][part['index']].mean(1)
    return ~((p[:, 2] > 0.125) | ((p[:, 2] > 0.045) & (p[:, 1] < 1.52)))


def near():
    a, b = File(f'{HEAD}.near'), File(f'{BODY}.near')
    body, head, hair = b.part(0), a.part(1), a.part(2)
    face = np.asarray(a.picture(3).convert('RGB'), float)
    # the colour of the cheeks
    cheek = [part_of(head, a, n) for n in ('RCheek', 'LCheek', 'RMasseter', 'LMasseter')]
    skin = np.mean([face[int(v * face.shape[0]), int(u * face.shape[1])] for uv in cheek for u, v in uv], 0)
    cloth = dye(np.asarray(b.picture(0).convert('RGB'), float).copy())
    hands = painted(cloth.shape[:2], body, on_joints(b, body, lambda n: 'Hand' in n or 'Finger' in n))
    r, g, b_ = np.moveaxis(np.asarray(b.picture(0).convert('RGB'), float), 2, 0)
    tone(cloth, hands & (r > 1.12 * g) & (g > 1.02 * b_), skin, 0.8)  # not the cuffs
    head, hair = carry(head, a, b, GROW), carry(keep(hair, short(hair)), a, b, GROW)
    fit_face(a, b, GROW)
    materials = json.loads(json.dumps(b.j['materials'][:1] + a.j['materials'][1:3]))
    for m, n in zip(materials, ('body', 'head', 'opacity')):
        m['name'] = n
    write(f'{NAME}.near', b, [body, head, hair], materials, [webp(cloth), b.texture(1), b.texture(2), a.texture(3), a.texture(4), a.texture(5), a.texture(6)])


def far():
    a, b = File(f'{HEAD}.far'), File(f'{BODY}.far')
    head, body = a.part(0), b.part(0)
    is_head = lambda n: n in ('Neck', 'Head')
    on_neck = on_joints(b, body, is_head)
    head, body = keep(head, on_joints(a, head, is_head)), keep(body, ~on_neck)
    head = keep(head, short(head))
    pa, pb = (np.asarray(f.picture(0).convert('RGBA'), float).copy() for f in (a, b))
    face = part_of(head, a, 'Head')
    hands = painted(pb.shape[:2], body, on_joints(b, body, lambda n: 'Hand' in n))
    r, g, b_ = pb[..., 0], pb[..., 1], pb[..., 2]
    hands &= (r > 1.12 * g) & (g > 1.02 * b_)
    picks = np.array([pa[int(v * pa.shape[0]) % pa.shape[0], int(u * pa.shape[1]) % pa.shape[1], :3] for u, v in face])
    skin = np.median(picks[(picks.sum(1) > 300) & (picks[:, 0] > 1.15 * picks[:, 2])], 0)
    rgb = dye(pb[..., :3].copy())
    tone(rgb, hands, skin, 0.8)
    pb[..., :3] = rgb
    assert pa.shape == pb.shape
    # both pictures side by side
    for p, x in ((body, 0), (head, 0.5)):
        p['TEXCOORD_0'] = (p['TEXCOORD_0'] % 1.0 * [0.5, 1] + [x, 0]).astype(np.float32)
    head = carry(head, a, b, GROW)
    n = len(body['POSITION'])
    whole = {k: np.concatenate([body[k], head[k]]) for k in body if k != 'index'}
    whole['index'] = np.concatenate([body['index'], head['index'] + n])
    m = json.loads(json.dumps(b.j['materials']))
    m[0]['name'] = f'{NAME}_far'
    write(f'{NAME}.far', b, [whole], m, [webp(np.concatenate([pb, pa], 1))])


if __name__ == '__main__':
    near()
    far()
