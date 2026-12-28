// The contest as a picture shows it (`forPhoto`): a course on the quay before the round wall, five children in the middle of a
// turn, people close behind the tape on both sides and up at the railing, judges, cups, a banner. Everything stands still, and it is far
// too much for playing: the game never loads this file. What the pictures of real contests have and ours had not is
// listed in the region's docs (rhine-bank.md).
import * as THREE from 'three';
import def from '@region/content/cartwheel/contest.json';
import type { FigureLibrary } from '../../../people/library';
import { Cartwheel } from '../../../people/cartwheel';
import { handsTo } from '../../../vehicles/rider';
import { plain, wood } from '../../../world/riverside/build';
import { bankMaterial } from '../../../world/riverside/look';
import { litter } from '../../../world/riverside/photo';
import { Shape, type V } from '../../../world/riverside/shape';
import { lowerAt, upperAt } from '../../../world/riverside/square';
import { bunting } from '../fishmarket/trimmings';
import { Casting, type Doing, type Look, type Person, type Props, type Shirt } from './people';

const L = def.photo;
const TAU = 2 * Math.PI;
const RED = '#c8271e';
const WHITE = '#f4f1e8';
const BLUE = '#2a5fa8';
const HALF = (L.lanes * L.wide) / 2;

const [ux, uz] = [Math.sin((L.way * Math.PI) / 180), -Math.cos((L.way * Math.PI) / 180)];
/** From metres along the lanes and to the right of their middle to the world. */
const at = (u: number, v: number): [number, number] => [L.start[0]! + ux * u - uz * v, L.start[1]! + uz * u + ux * v];
const AHEAD = Math.atan2(-ux, -uz);
const floor = (u: number, v: number): number => {
  const [x, z] = at(u, v);
  return lowerAt(x, z) ?? 32.8;
};
/** What the event keeps free of everybody else's people and things. */
export const RING: number[] = [[-9, -9.5], [26, -9.5], [26, 9], [16, 11], [-1, 9.5], [-9, 9]].flatMap(([u, v]) => at(u!, v!));

/** The same numbers each time. */
function numbers(seed: number): () => number {
  let a = seed;
  return () => ((a = (a * 16807) % 2147483647), (a - 1) / 2147483646);
}
const pick = <T>(list: readonly T[], r: number): T => list[Math.floor(r * list.length) % list.length]!;

// ---------------------------------------------------------------- who is there

const SKIN = ['#d9a684', '#cf9a78', '#e2b595', '#c58e6a'];
const CLUBS: { shirt: Shirt; shorts: string }[] = [
  { shirt: { base: '#fbfaf6', sash: RED, club: L.clubs[0]! }, shorts: '#c8271e' },
  { shirt: { base: '#d3261f', club: L.clubs[1]! }, shorts: '#15161a' },
  { shirt: { base: '#fbfaf6', sash: BLUE, club: L.clubs[2]! }, shorts: '#24407c' },
  { shirt: { base: '#2160b5', club: L.clubs[3]! }, shorts: '#1b1c22' },
];
/** Their trousers are long: dark ones for sport. */
const LONG = ['teen_fips_summer', 'teen_kira_summer', 'teen_player_summer'];
/** Children: the pack's young people, smaller and with a child's measures. */
const child = (kind: string, size: number, club: number, number?: number, more: Partial<Look> = {}): Look => {
  const c = CLUBS[club % CLUBS.length]!;
  return { kind, size, child: true, shirt: { ...c.shirt, ...(number !== undefined && { number }) }, ...(LONG.includes(kind) ? { legs: '#1d2027' } : { shorts: [c.shorts, kind === 'teen_juno_summer' ? 0.84 : 0.92] }), ...(kind !== 'teen_juno_summer' && !LONG.includes(kind) && { legs: SKIN[(number ?? club) % 4]! }), ...more };
};
const YOUNG = ['teen_juno_summer', 'teen_fips_summer', 'teen_kira_summer', 'teen_mo_summer', 'teen_schulle_summer', 'teen_player_summer'];

const MEN = ['man_red', 'man_sweater', 'man_argyle', 'man_vest', 'man_office', 'man_senior', 'man_denim'];
const WOMEN = ['woman_pink', 'woman_cardigan', 'woman_skirt', 'woman_dress', 'woman_senior', 'woman_blazer', 'woman_sport'];
const TEES: Shirt[] = [
  { base: '#f3f1ea' }, { base: '#7fb2d9' }, { base: '#e8c65a' }, { base: '#c94f43' }, { base: '#5f8f6b' }, { base: '#f0ece0', rings: '#2c4f86' }, { base: '#e7a6b4' }, { base: '#30435f' }, { base: '#d9c7a0' }, { base: '#8a78a8' },
];
const SLACKS = ['#c9b58c', '#5f7796', '#8a8f86', '#3d5478', '#d8d0bd', '#6d5a48'];
/** The last few who were put down: neighbours are not twins. */
const lately: string[] = [];
function grown(r: () => number): Look {
  const man = r() < 0.48;
  let kind = '';
  for (let i = 0; i < 12 && (!kind || lately.includes(kind)); i++) kind = pick(man ? MEN : WOMEN, r());
  lately.push(kind);
  if (lately.length > 4) lately.shift();
  const look: Look = { kind, size: 0.95 + r() * 0.09, variant: Math.floor(r() * 4) };
  // jumpers and jackets are for the winter: a T-shirt over them, bare arms under it
  if (kind !== 'man_office' && kind !== 'woman_sport' && (r() < 0.86 || /senior|vest|sweater|argyle|leather|cardigan|dress/.test(kind))) {
    look.shirt = pick(TEES, r());
    look.arms = kind === 'man_denim' ? '#7a4a30' : pick(SKIN, r());
  }
  if (man && r() < 0.4) (look.shorts = [pick(SLACKS, r()), 0.78]), (look.legs = kind === 'man_denim' ? '#7a4a30' : pick(SKIN, r()));
  const h = r();
  if (h < 0.1) look.hat = 'straw';
  else if (h < 0.24 && man) (look.hat = 'cap'), (look.hatColour = pick([RED, '#e8e4d8', '#24407c', '#2f5a3c'], r()));
  else if (h > 0.8 && !man) (look.hat = 'sun'), (look.hatColour = pick(['#f0e6cc', '#e9c7c9', '#dfe6ea'], r()));
  return look;
}

// ---------------------------------------------------------------- lettering

/** One picture with everything that is written: place of each piece in it. */
class Letters {
  private canvas = document.createElement('canvas');
  private p: CanvasRenderingContext2D;
  private y = 0;
  private list: { g: THREE.BufferGeometry }[] = [];
  readonly group = new THREE.Group();
  private texture: THREE.CanvasTexture;
  private material: THREE.MeshStandardMaterial;

  constructor() {
    this.canvas.width = this.canvas.height = 2048;
    this.p = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 16;
    this.material = new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.75, side: THREE.DoubleSide });
    this.material.name = 'contest lettering';
  }
  /** A cloth `w` × `h` metres, middle of its upper edge at `top`, looking to `heading` (as people do); `sag` lets it hang and billow. Read from behind the letters are mirrored, so there are two. */
  cloth(paint: (p: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number, top: readonly number[], heading: number, sag = 0.05): void {
    const pw = Math.min(2048, Math.round(w * 300));
    const ph = Math.round((pw * h) / w);
    if (this.y + ph > 2048) throw new Error('contest: no room for more lettering');
    this.p.save();
    this.p.beginPath();
    this.p.rect(0, this.y, pw, ph);
    this.p.clip();
    this.p.translate(0, this.y);
    paint(this.p, pw, ph);
    this.p.restore();
    const [v1, v0] = [1 - (this.y + 1) / 2048, 1 - (this.y + ph - 1) / 2048];
    this.y += ph + 4;
    for (const side of [0, 1]) {
      const g = new THREE.PlaneGeometry(w, h, 40, 6);
      const [q, uv] = [g.getAttribute('position'), g.getAttribute('uv')];
      for (let i = 0; i < q.count; i++) {
        const [t, s] = [q.getX(i) / w + 0.5, 0.5 - q.getY(i) / h];
        q.setXYZ(i, q.getX(i), -s * h - sag * Math.sin(t * Math.PI) * 0.6, (side ? -0.004 : 0.004) + sag * s * Math.sin(t * 11 + 0.8) * 0.5);
        uv.setXY(i, ((side ? 1 - t : t) * (pw - 2) + 1) / 2048, v0 + (v1 - v0) * (1 - s));
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.material);
      m.position.set(top[0]!, top[1]!, top[2]!);
      m.rotation.y = heading + Math.PI;
      m.userData.shadow = side ? 'receive' : 'both';
      this.group.add(m);
      this.list.push({ g });
    }
  }
  done(): THREE.Group {
    this.texture.needsUpdate = true;
    return this.group;
  }
  drop(): void {
    for (const o of this.list) o.g.dispose();
    this.texture.dispose();
    this.material.dispose();
  }
}

const board = (text: string, back: string, ink: string, edge = ink, room = 0.92, font = '"Trebuchet MS", sans-serif') => (p: CanvasRenderingContext2D, w: number, h: number): void => {
  p.fillStyle = back;
  p.fillRect(0, 0, w, h);
  p.fillStyle = edge;
  p.fillRect(0, h * 0.05, w, h * 0.035), p.fillRect(0, h * 0.915, w, h * 0.035);
  p.fillStyle = ink;
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  const lines = text.split('|');
  const size = (h * 0.68) / lines.length;
  p.font = `700 ${size}px ${font}`;
  lines.forEach((t, i) => p.fillText(t, w / 2, h * 0.52 + (i - (lines.length - 1) / 2) * size * 1.12, w * room));
};

/** A child turning a cartwheel, in a few strokes: the sign of the day. */
function wheeler(p: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void {
  p.save();
  p.translate(x, y);
  p.strokeStyle = p.fillStyle = colour;
  p.lineWidth = r * 0.2;
  p.lineCap = 'round';
  for (const [a, b] of [[[0, 0.1], [-0.42, 0.95]], [[0, 0.1], [0.3, 0.98]], [[0, 0.1], [0.1, -0.3]], [[0.1, -0.3], [-0.6, -0.85]], [[0.1, -0.3], [0.85, -0.7]]] as const) p.beginPath(), p.moveTo(a[0] * r, a[1] * r), p.lineTo(b[0] * r, b[1] * r), p.stroke();
  p.beginPath(), p.arc(-0.08 * r, 0.52 * r, 0.19 * r, 0, 7), p.fill();
  p.restore();
}

// ---------------------------------------------------------------- things

function props(): Props & { drop(): void } {
  const mat = (color: string, roughness: number, metalness = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const [silver, black, glass, face] = [mat('#c3c7ca', 0.35, 0.5), mat('#1b1c1f', 0.55), mat('#20283a', 0.1), mat('#f6f5ee', 0.6)];
  const all: THREE.BufferGeometry[] = [];
  const add = (o: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0): void => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    mesh.userData.shadow = 'both';
    o.add(mesh);
    all.push(g);
  };
  return {
    camera: (big) => {
      const o = new THREE.Group();
      if (big) {
        add(o, new THREE.BoxGeometry(0.135, 0.085, 0.055), black, 0, 0, 0);
        add(o, new THREE.BoxGeometry(0.05, 0.035, 0.05), black, 0, 0.055, 0);
        add(o, new THREE.CylinderGeometry(0.034, 0.036, 0.095, 18), black, 0, -0.005, -0.07, Math.PI / 2);
        add(o, new THREE.CylinderGeometry(0.029, 0.029, 0.002, 18), glass, 0, -0.005, -0.119, Math.PI / 2);
      } else {
        add(o, new THREE.BoxGeometry(0.098, 0.06, 0.026), silver, 0, 0, 0);
        add(o, new THREE.CylinderGeometry(0.02, 0.022, 0.024, 16), silver, 0.012, 0, -0.022, Math.PI / 2);
        add(o, new THREE.CylinderGeometry(0.014, 0.014, 0.002, 16), glass, 0.012, 0, -0.035, Math.PI / 2);
        add(o, new THREE.BoxGeometry(0.018, 0.009, 0.003), face, -0.03, 0.02, -0.014);
      }
      return o;
    },
    watch: () => {
      const o = new THREE.Group();
      add(o, new THREE.CylinderGeometry(0.031, 0.031, 0.014, 20), black, 0, 0, 0, 0.6);
      add(o, new THREE.CylinderGeometry(0.026, 0.026, 0.002, 20), face, 0, 0.0075, 0.004, 0.6);
      add(o, new THREE.CylinderGeometry(0.006, 0.006, 0.014, 8), silver, 0, 0.018, -0.028, -0.9);
      return o;
    },
    drop: () => {
      for (const g of all) g.dispose();
      for (const m of [silver, black, glass, face]) m.dispose();
    },
  };
}

function hat(look: Look): THREE.Mesh | null {
  if (!look.hat) return null;
  const rings: Record<NonNullable<Look['hat']>, [number, number][]> = {
    straw: [[0.001, 0.292], [0.085, 0.288], [0.103, 0.262], [0.106, 0.196], [0.19, 0.184], [0.196, 0.19], [0.108, 0.2]],
    sun: [[0.001, 0.285], [0.07, 0.276], [0.103, 0.24], [0.11, 0.185], [0.225, 0.145], [0.228, 0.151], [0.112, 0.19]],
    cap: [[0.001, 0.268], [0.06, 0.258], [0.098, 0.22], [0.108, 0.174], [0.109, 0.168], [0.106, 0.163]],
  };
  const g = new THREE.LatheGeometry(rings[look.hat].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  g.scale(0.97, 1, 1.16);
  g.translate(0, 0.004, 0.014);
  if (look.hat === 'cap') {
    // the peak, before the brow
    const [p, n] = [g.getAttribute('position') as THREE.BufferAttribute, g.getAttribute('normal') as THREE.BufferAttribute];
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.1735 && p.getZ(i) < -0.04) p.setZ(i, p.getZ(i) - 0.075), p.setY(i, p.getY(i) - 0.008), n.setXYZ(i, 0, 1, 0);
  }
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: look.hat === 'straw' ? '#dcc488' : look.hatColour ?? '#e8e4d8', roughness: 0.9, side: THREE.DoubleSide }));
  m.userData.shadow = 'both';
  return m;
}

const local = (origin: V): Shape => {
  const m = new Shape();
  m.warp = ([u, y, v]) => {
    const [x, z] = at(u, v);
    return [x - origin[0], floor(u, v) + y - origin[1], z - origin[2]];
  };
  return m;
};

function cup(m: Shape, u: number, y: number, v: number, k: number, colour = '#d8a531'): void {
  const p = plain(colour);
  m.turned(u, v, [[0.07, 0], [0.07, 0.035], [0.055, 0.045]].map(([r, h]) => [r! * k, y + h! * k] as const), 20, plain('#2b1d14'));
  m.turned(u, v, [[0.045, 0.045], [0.016, 0.075], [0.014, 0.12], [0.03, 0.14], [0.075, 0.2], [0.095, 0.29], [0.1, 0.33], [0.09, 0.325], [0.06, 0.22], [0, 0.18]].map(([r, h]) => [r! * k, y + h! * k] as const), 24, p, 0.05);
  for (const e of [-1, 1]) for (let i = 0; i < 7; i++) {
    const a = (j: number): V => [u, y + (0.235 + 0.06 * Math.sin((j / 7) * Math.PI * 1.6 + 0.3)) * k, v + e * (0.083 + 0.05 * Math.sin((j / 7) * Math.PI)) * k];
    m.rod(a(i), a(i + 1), 0.0065 * k, p, 6);
  }
}
function bottle(m: Shape, u: number, y: number, v: number, colour = '#9fc4d6'): void {
  m.turned(u, v, [[0.034, y], [0.036, y + 0.15], [0.014, y + 0.215], [0.014, y + 0.23]], 12, plain(colour));
  m.turned(u, v, [[0.0365, y + 0.06], [0.0365, y + 0.12]], 12, plain('#2a5fa8'));
  m.turned(u, v, [[0.016, y + 0.23], [0.016, y + 0.25], [0, y + 0.25]], 8, plain('#f0efe8'));
}
function bag(m: Shape, u: number, v: number, colour: string, k = 1): void {
  m.turned(u, v, [[0.13, 0], [0.165, 0.06], [0.16, 0.24], [0.11, 0.37], [0.03, 0.41], [0, 0.41]].map(([r, h]) => [r! * k, h! * k] as const), 14, plain(colour));
  m.turned(u - 0.11 * k, v, [[0.075, 0.05], [0.09, 0.09], [0.085, 0.18], [0.02, 0.23], [0, 0.23]].map(([r, h]) => [r! * k, h! * k] as const), 12, plain(colour));
  for (let i = 0; i < 6; i++) m.rod([u, (0.39 + 0.06 * Math.sin((i / 6) * Math.PI)) * k, v - 0.05 + i * 0.017], [u, (0.39 + 0.06 * Math.sin(((i + 1) / 6) * Math.PI)) * k, v - 0.033 + i * 0.017], 0.008, plain('#1c1d20'), 5);
}
function chair(m: Shape, u: number, v: number, back: number): void {
  const p = plain('#f1f0ea');
  m.box(u, 0.43, v, 0.42, 0.035, 0.44, p, '');
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.rod([u + a * 0.18, 0.43, v + b * 0.19], [u + a * 0.21, 0, v + b * 0.21], 0.016, p, 6);
  for (let i = 0; i < 5; i++) m.box(u + back * 0.2, 0.5, v - 0.17 + i * 0.085, 0.025, 0.36, 0.05, p, '');
  m.box(u + back * 0.2, 0.84, v, 0.035, 0.06, 0.44, p, '');
}

/** Fence of the kind that is put up for a day: two feet, a frame, rods. */
function barrier(m: Shape, u0: number, u1: number, v: number): void {
  const p = plain('#b9bdbf');
  const [a, b] = [u0 + 0.05, u1 - 0.05];
  for (const y of [0.18, 1.08]) m.rod([a, y, v], [b, y, v], 0.019, p, 8);
  for (const u of [a, b]) m.rod([u, 0.18, v], [u, 1.08, v], 0.019, p, 8), m.rod([u, 0.03, v - 0.28], [u, 0.03, v + 0.28], 0.018, p, 6), m.rod([u, 0.03, v], [u, 0.2, v], 0.018, p, 6);
  const n = Math.round((b - a) / 0.125);
  for (let i = 1; i < n; i++) m.rod([a + ((b - a) * i) / n, 0.18, v], [a + ((b - a) * i) / n, 1.08, v], 0.007, p, 5);
}

function tape(m: Shape, from: V, to: V, posts: number, sag = 0.06): void {
  const point = (t: number): V => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
  for (let i = 0; i <= posts; i++) {
    const [u, , v] = point(i / posts);
    m.turned(u, v, [[0.17, 0], [0.17, 0.025], [0.03, 0.05], [0.024, 0.06], [0.024, 0.98], [0.034, 0.99], [0.03, 1.03], [0, 1.04]], 14, plain('#c9cccc'));
    if (i === posts) return;
    const parts = 16;
    for (let k = 0; k < parts; k++) {
      const p = (j: number, up: number): V => {
        const [a, y, b] = point((i + j / parts) / posts);
        return [a, y - sag * Math.sin((j / parts) * Math.PI) + up, b + 0.012 * Math.sin(j * 1.3 + i)];
      };
      m.quad(p(k, 0), p(k + 1, 0), p(k + 1, 0.075), p(k, 0.075), plain(k % 2 ? WHITE : RED));
      m.quad(p(k + 1, 0), p(k, 0), p(k, 0.075), p(k + 1, 0.075), plain(k % 2 ? WHITE : RED));
    }
  }
}

function tent(m: Shape, u: number, v: number, half: number, stripe: string): void {
  const p = plain('#fbfaf6');
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.rod([u + a * half, 0, v + b * half], [u + a * half, 2.25, v + b * half], 0.025, plain('#d3d5d6'), 8);
  const c: V[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [u + a! * half * 1.04, 2.3, v + b! * half * 1.04]);
  for (let i = 0; i < 4; i++) {
    const [a, b] = [c[i]!, c[(i + 1) % 4]!];
    // a roof that sinks in a little, as cloth does
    const row = (t: number): [V, V, number] => [[a[0] + (u - a[0]) * t, 0, a[2] + (v - a[2]) * t], [b[0] + (u - b[0]) * t, 0, b[2] + (v - b[2]) * t], 2.3 + 0.85 * t ** 1.25];
    for (let k = 0; k < 8; k++) {
      const [[a0, b0, y0], [a1, b1, y1]] = [row(k / 8), row((k + 1) / 8)];
      const q: [V, V, V, V] = [[b0[0], y0, b0[2]], [a0[0], y0, a0[2]], [a1[0], y1, a1[2]], [b1[0], y1, b1[2]]];
      const under = q.map((o) => [o[0], o[1] - 0.03, o[2]] as V) as [V, V, V, V];
      m.quad(...q, p, 0.05), m.quad(under[1], under[0], under[3], under[2], p, 0.12);
    }
    const n = 9;
    for (let k = 0; k < n; k++) {
      const e = (t: number, y: number): V => [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
      const [s, t] = [k / n, (k + 1) / n];
      const colour = plain(k % 2 ? stripe : '#fbfaf6');
      m.quad(e(t, 2.06), e(s, 2.06), e(s, 2.3), e(t, 2.3), colour), m.quad(e(s, 2.06), e(t, 2.06), e(t, 2.3), e(s, 2.3), colour);
    }
  }
}

function parasol(m: Shape, u: number, v: number, colours: [string, string]): void {
  m.turned(u, v, [[0.3, 0], [0.3, 0.07], [0.06, 0.1], [0.05, 0.4], [0.024, 0.42], [0.024, 2.62], [0.03, 2.65], [0, 2.7]], 14, wood('#b08a5a'));
  const N = 24;
  for (let k = 0; k < N; k++) {
    const rim = (i: number, r: number): V => {
      const t = (i / N) * TAU;
      const dent = 1 - 0.035 * (i % 3 === 0 ? 0 : 1);
      return [u + Math.cos(t) * r * dent, 2.6 - 0.24 * r ** 1.35, v + Math.sin(t) * r * dent];
    };
    const c = plain(colours[Math.floor(k / 3) % 2]!);
    const low = (o: V, by = 0.17): V => [o[0], o[1] - by, o[2]];
    for (let i = 0; i < 6; i++) {
      const [a, b] = [(i / 6) * 1.65, ((i + 1) / 6) * 1.65];
      m.quad(rim(k + 1, b), rim(k, b), rim(k, a), rim(k + 1, a), c), m.quad(low(rim(k, b), 0.035), low(rim(k + 1, b), 0.035), low(rim(k + 1, a), 0.035), low(rim(k, a), 0.035), c, 0.05);
    }
    const [p, q] = [rim(k, 1.65), rim(k + 1, 1.65)];
    m.quad(low(q), low(p), p, q, c), m.quad(low(p), low(q), q, p, c);
  }
}

/** Digits of tape on the ground: strokes between the corners of a 2 × 4 grid. */
const DIGIT: Record<string, number[][]> = {
  1: [[0.5, 0, 0.5, 2], [0.5, 2, 0.15, 1.6]], 2: [[0, 2, 1, 2], [1, 2, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0]], 3: [[0, 2, 1, 2], [1, 2, 1, 0], [0, 1, 1, 1], [0, 0, 1, 0]],
  4: [[0, 2, 0, 1], [0, 1, 1, 1], [1, 2, 1, 0]], 5: [[1, 2, 0, 2], [0, 2, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]],
};

/** Middles of the fences with the clubs' cloths. */
const CLOTHS: [number, number][] = [[1.9, HALF + 0.8], [11.4, HALF + 0.8], [10.4, -HALF - 0.65], [12.9, -HALF - 0.65]];
/** From here on people stand at the river side: before that one looks past them. */
const LEFT = 8.4;
/** Middle of the judges' table and of the one with the cups, metres along the lanes. */
const JUDGES = 5.7;
const CUPS = 8.75;

function things(origin: V): Shape {
  const m = local(origin);
  const r = numbers(77);
  const strip = (u0: number, v0: number, u1: number, v1: number, wide: number, colour = '#f5f3ea', y = 0.012): void => {
    const l = Math.hypot(u1 - u0, v1 - v0);
    const [a, b] = [((v1 - v0) / l) * (wide / 2), (-(u1 - u0) / l) * (wide / 2)];
    const n = Math.max(1, Math.round(l / 0.5));
    for (let i = 0; i < n; i++) {
      const p = (t: number, e: number): V => [u0 + ((u1 - u0) * t) / n + a * e, y, v0 + ((v1 - v0) * t) / n + b * e];
      m.quad(p(i, 1), p(i + 1, 1), p(i + 1, -1), p(i, -1), plain(colour));
    }
  };
  // lanes of white tape, their numbers, start and finish
  for (let i = 0; i <= L.lanes; i++) strip(-0.4, -HALF + i * L.wide, L.long + 0.6, -HALF + i * L.wide, 0.055);
  for (const u of [0, L.long]) strip(u, -HALF - 0.15, u, HALF + 0.15, 0.09, u ? '#d3261f' : '#f5f3ea', 0.015);
  for (let i = 0; i < L.lanes; i++) for (const [a, b, c, d] of DIGIT[i + 1]!) strip(0.45 + b! * 0.22, -HALF + (i + 0.5) * L.wide - 0.15 + a! * 0.3, 0.45 + d! * 0.22, -HALF + (i + 0.5) * L.wide - 0.15 + c! * 0.3, 0.05);
  // chalk from many hands
  for (let i = 0; i < 60; i++) {
    const [u, v, t, k] = [r() * L.long, (r() * 2 - 1) * HALF, r() * TAU, 0.012 + r() * 0.02];
    m.quad([u - k * Math.cos(t), 0.009, v - k * Math.sin(t)], [u + k * Math.sin(t), 0.009, v - k * Math.cos(t)], [u + k * Math.cos(t), 0.009, v + k * Math.sin(t)], [u - k * Math.sin(t), 0.009, v + k * Math.cos(t)], plain('#a19c92'));
  }
  // tape on both sides, and fences for the clubs' cloths
  for (const [a, b, v, n] of [[-1.3, 0.65, HALF + 0.8, 1], [12.65, L.long + 1.5, HALF + 0.8, 2], [LEFT - 1.2, 9.15, -HALF - 0.65, 1], [14.15, L.long + 1.5, -HALF - 0.65, 1]] as const) tape(m, [a, 0.86, v], [b, 0.86, v], n);
  for (const [u, v] of CLOTHS) barrier(m, u - 1.1, u + 1.1, v);
  // arch at the finish: two lattice masts
  for (const v of [-HALF - 0.45, HALF + 0.45]) {
    for (const [a, b] of [[-0.12, -0.12], [0.12, -0.12], [0.12, 0.12], [-0.12, 0.12]] as const) m.rod([L.long + 0.8 + a, 0, v + b], [L.long + 0.8 + a, 4.25, v + b], 0.018, plain('#c5c9cb'), 6);
    for (let k = 0; k < 14; k++) for (const e of [-1, 1]) {
      const [y0, y1] = [k * 0.3, (k + 1) * 0.3];
      const f = k % 2 ? 1 : -1;
      m.rod([L.long + 0.8 + e * 0.12, y0, v - f * 0.12], [L.long + 0.8 + e * 0.12, y1, v + f * 0.12], 0.009, plain('#b4b9bb'), 4);
      m.rod([L.long + 0.8 - f * 0.12, y0, v + e * 0.12], [L.long + 0.8 + f * 0.12, y1, v + e * 0.12], 0.009, plain('#b4b9bb'), 4);
    }
    m.box(L.long + 0.8, 0, v, 0.7, 0.05, 0.7, plain('#6b7175'), 'u');
    for (const e of [-1, 1]) m.box(L.long + 0.8 + e * 0.24, 0.05, v, 0.2, 0.16, 0.34, plain('#3a3d40'), 'u');
    m.turned(L.long + 0.8, v, [[0.11, 4.25], [0.13, 4.3], [0.1, 4.42], [0, 4.46]], 12, plain('#d8a531'));
  }
  for (const y of [3.05, 4.12]) m.rod([L.long + 0.8, y, -HALF - 0.45], [L.long + 0.8, y, HALF + 0.45], 0.016, plain('#c5c9cb'), 6);
  // bunting from the masts to poles beside the lanes
  const poles: [number, number][] = [[-0.6, HALF + 1.05], [7.4, HALF + 1.05]];
  for (const [u, v] of poles) m.turned(u, v, [[0.2, 0], [0.2, 0.06], [0.03, 0.08], [0.025, 3.5], [0.04, 3.54], [0, 3.58]], 12, plain('#dcdcd4'));
  bunting(m, [L.long + 0.8, 4.1, HALF + 0.45], [7.4, 3.5, HALF + 1.05], 0.35);
  bunting(m, [7.4, 3.5, HALF + 1.05], [-0.6, 3.5, HALF + 1.05], 0.35, 2);

  // the judges: a long table with a cloth, papers, a bell, water, a parasol over it
  const [ju, jv] = [JUDGES, HALF + 1.35];
  m.block(ju - 1.5, ju + 1.5, jv - 0.36, jv + 0.36, [0.04, 0.04], [0.735, 0.735], plain('#f7f5ee'), 'ut');
  m.box(ju, 0.735, jv, 3.04, 0.022, 0.76, plain('#f7f5ee'), '');
  m.block(ju - 1.51, ju + 1.51, jv - 0.37, jv + 0.37, [0.5, 0.5], [0.6, 0.6], plain(RED), 'ut');
  for (let i = 0; i < 8; i++) m.box(ju - 1.25 + i * 0.35, 0.757 + (i % 3) * 0.002, jv - 0.02 + 0.1 * Math.sin(i * 2), 0.21, 0.003, 0.297, plain(i % 3 === 1 ? '#f0e2a8' : '#fdfdf8'), 'u');
  m.turned(ju + 1.3, jv - 0.2, [[0.05, 0.757], [0.055, 0.77], [0.05, 0.8], [0.02, 0.825], [0.006, 0.83], [0.006, 0.845], [0, 0.85]], 14, plain('#d8a531'));
  for (const [i, du] of [-0.95, 0.1, 0.85].entries()) bottle(m, ju + du, 0.757, jv + 0.24, i % 2 ? '#c8dfe8' : '#a7ccb0'), m.turned(ju + du + 0.12, jv + 0.2, [[0.03, 0.757], [0.036, 0.85], [0.033, 0.85], [0.028, 0.77]], 10, plain('#eef2f2'));
  parasol(m, ju + 0.1, jv + 0.95, [BLUE, WHITE]);
  for (const du of [-1, 0, 1]) chair(m, ju + du * 0.98 + 0, jv + 0.82, 0);
  // the cups and medals, where everybody sees them
  m.block(CUPS - 1.2, CUPS + 1.2, jv - 0.36, jv + 0.36, [0.04, 0.04], [0.735, 0.735], plain('#24407c'), 'ut');
  m.box(CUPS, 0.735, jv, 2.44, 0.022, 0.76, plain('#f7f5ee'), '');
  m.box(CUPS, 0.757, jv + 0.16, 1.9, 0.14, 0.32, plain('#c8271e'), 'u');
  for (let i = 0; i < 7; i++) cup(m, CUPS - 0.84 + i * 0.28, 0.897, jv + 0.16, [0.95, 1.05, 1.15, 1.75, 1.15, 1.05, 0.95][i]!, i % 2 ? '#dcae3c' : '#c8ccd0');
  for (let i = 0; i < 6; i++) cup(m, CUPS - 0.95 + i * 0.38, 0.757, jv - 0.14, 0.62, ['#dcae3c', '#c8ccd0', '#b0703a'][i % 3]!);
  for (let i = 0; i < 10; i++) m.turned(CUPS - 1.0 + i * 0.22, jv - 0.374, [[0.001, 0.52], [0.034, 0.52], [0.034, 0.56], [0.001, 0.56]], 12, plain(['#dcae3c', '#c2c6c9', '#b0703a'][i % 3]!)), m.box(CUPS - 1.0 + i * 0.22, 0.56, jv - 0.366, 0.024, 0.18, 0.006, plain(i % 2 ? RED : '#f4f1e8'), '');
  // and more of them under a tent behind the finish
  const [pu, pv] = [L.long + 4.6, 1.3];
  tent(m, pu + 0.6, pv, 1.7, RED);
  m.block(pu - 0.4, pu + 0.4, pv - 1.4, pv + 1.4, [0.04, 0.04], [0.735, 0.735], plain('#24407c'), 'ut');
  m.box(pu, 0.735, pv, 0.84, 0.022, 2.84, plain('#f7f5ee'), '');
  for (let i = 0; i < 9; i++) cup(m, pu - 0.22 + (i % 2) * 0.24, 0.757, pv - 1.22 + i * 0.3, [0.9, 0.75, 1, 0.8, 1.7, 0.8, 1, 0.75, 0.9][i]!, i % 3 === 1 ? '#c2c6c9' : '#dcae3c');
  for (let i = 0; i < 12; i++) m.turned(pu - 0.33, pv - 1.1 + i * 0.2, [[0.034, 0.758], [0.034, 0.763], [0, 0.764]], 12, plain(['#dcae3c', '#c2c6c9', '#b0703a'][i % 3]!)), m.box(pu - 0.39, 0.6, pv - 1.1 + i * 0.2, 0.006, 0.17, 0.022, plain(i % 2 ? RED : BLUE), '');
  // loudspeakers on their stands, with a cable under a ramp
  for (const [u, v] of [[3.55, HALF + 1.7], [L.long + 2.3, -HALF - 0.4], [L.long + 2.3, HALF + 1.1]] as const) {
    for (const t of [0.4, 2.5, 4.6]) m.rod([u + 0.5 * Math.cos(t), 0.01, v + 0.5 * Math.sin(t)], [u, 0.85, v], 0.016, plain('#1c1d1f'), 6);
    m.rod([u, 0.55, v], [u, 1.75, v], 0.02, plain('#1c1d1f'), 8);
    m.box(u, 1.75, v, 0.32, 0.6, 0.36, plain('#232427'), '');
    m.box(u - 0.165, 1.78, v, 0.008, 0.54, 0.31, plain('#3b3d41'), '');
    for (const [y, k] of [[1.95, 0.115], [2.2, 0.05]] as const) for (const q of [k, k * 0.55]) for (let i = 0; i < 16; i++) {
      const a = (j: number, d: number): V => [u - 0.171 - (k - d) * 0.12, y + Math.sin((j / 16) * TAU) * d, v + Math.cos((j / 16) * TAU) * d];
      m.tri(a(i, q), a(i + 1, q), [u - 0.174, y, v], plain(q === k ? '#17181a' : '#5a5d62'));
    }
  }
  for (let i = 0; i < 30; i++) {
    const c = (k: number): V => [3.4 + k * 0.32, 0.012, HALF + 0.86 + 0.12 * Math.sin(k * 0.8)];
    m.rod(c(i), c(i + 1), 0.008, plain('#1a1b1d'), 4);
  }
  // what children and parents put down
  const colours = ['#24407c', '#b5372e', '#3f6b4a', '#26282d', '#d59a35', '#7a4d86'];
  for (let i = 0; i < 13; i++) bag(m, -0.8 + i * 0.3 + r() * 0.3, HALF + 1.02 + r() * 0.08, colours[i % 6]!, 0.75 + r() * 0.25);
  for (let i = 0; i < 9; i++) bottle(m, 0.2 + i * 0.3 + r() * 0.2, 0, HALF + 0.93 + r() * 0.05, i % 3 ? '#b9d5e0' : '#e0b060');
  for (let i = 0; i < 6; i++) m.box(10.4 + (i % 2) * 0.42, Math.floor(i / 2) * 0.29, HALF + 1.4 + (i % 3) * 0.02, 0.4, 0.28, 0.32, plain(['#2f6b45', '#2a5fa8', '#c8271e'][Math.floor(i / 2)]!), '');
  for (let i = 0; i < 4; i++) bag(m, LEFT + 0.8 + i * 2.3, -HALF - 0.95, colours[(i + 2) % 6]!, 0.8);
  // blankets for the children who sit in front
  return m;
}

// ---------------------------------------------------------------- the whole

export interface Still {
  root: THREE.Group;
  /** Who stretches an arm out though he belongs to the crowd (must be nobody), and how many are there. */
  report: { people: number; children: number; stretched: string[]; triangles: number };
  drop(): void;
}

/** Everybody and everything, in one group; `scene` is only for what has to be measured while people are put down. */
export async function still(library: FigureLibrary, night: { value: number }): Promise<Still> {
  library.nearPixels = 1024;
  const root = new THREE.Group();
  root.name = 'cartwheel contest for a picture';
  const [ox, oz] = at(L.long / 2, 0);
  const origin: V = [ox, 32.8, oz];
  const hands = props();
  const cast = new Casting(library);
  const people: Person[] = [];
  const crowd: Person[] = [];
  const r = numbers(20060618);
  let children = 0;

  const put = async (look: Look, u: number, v: number, heading: number, as: Doing, o: { clip?: string; y?: number; watch?: THREE.Vector3; t?: number; sit?: number; free?: boolean } = {}): Promise<Person | null> => {
    const p = await cast.make(look, o.clip ?? pick(['idle', 'idle', 'idle_shift', 'listen'], r()), r());
    if (!p) return null;
    const [x, z] = at(u, v);
    const y = o.y ?? floor(u, v);
    p.root.position.set(x, y, z);
    p.root.rotation.y = heading;
    root.add(p.root);
    if (o.sit !== undefined) p.root.position.y += y + o.sit - p.at('Pelvis').y;
    if (o.watch) p.turnHead(o.watch);
    p.act(as, o.t ?? r(), hands);
    const h = hat(look);
    if (h) p.fasten('Head', h);
    people.push(p);
    if (look.child) children++;
    if (!o.free) crowd.push(p);
    return p;
  };
  /** Heading of somebody at (u, v) who looks to (a, b). */
  const towards = (u: number, v: number, a: number, b: number): number => {
    const [[x, z], [p, q]] = [at(u, v), at(a, b)];
    return Math.atan2(-(p - x), -(q - z));
  };
  const spot = (u: number, v: number, up: number): THREE.Vector3 => {
    const [x, z] = at(u, v);
    return new THREE.Vector3(x, floor(u, v) + up, z);
  };

  // the five who race: lane, metres, degrees of the turn, and how far off the line they roll
  const racers: [Look, number, number, number, number][] = [
    [child('teen_juno_summer', 0.84, 0, 17), 0, 4.5, 160, 26],
    [child('teen_mo_summer', 0.8, 1, 23), 1, 7.0, 214, 16],
    [child('teen_kira_summer', 0.82, 2, 8), 2, 10.6, 128, 18],
    [child('teen_schulle_summer', 0.79, 3, 31), 3, 9.0, 172, 12],
    [child('teen_fips_summer', 0.83, 0, 12), 4, 13.2, 100, 12],
  ];
  for (const [look, lane, u, turn, off] of racers) {
    const v = -HALF + (lane + 0.5) * L.wide;
    const p = await put(look, u, v, AHEAD, 'free', { clip: 'idle', free: true });
    if (!p) continue;
    const pose = new Cartwheel();
    const [x, z] = at(u, v);
    pose.set(x, floor(u, v) + 0.012, z, AHEAD - (off * Math.PI) / 180, (turn * Math.PI) / 180, look.size, 1.7);
    pose.lay(p.root);
    // he faces across his way: that is where the fingers point
    const h = AHEAD - (off * Math.PI) / 180 + Math.PI / 2;
    for (const s of ['L', 'R'] as const) if (p.at(`${s}_Hand`).y < floor(u, v) + 0.16) p.plant(s, new THREE.Vector3(-Math.sin(h), 0, -Math.cos(h)));
  }
  const hero = spot(4, -1.4, 0.8);

  // waiting for the next heat, to the right of the start: one sees the numbers on their backs
  const next: [Look, number, number, number, Doing][] = [
    [child('teen_schulle_summer', 0.76, 1, 42), -0.55, 2.2, 0.15, 'free'],
    [child('teen_juno_summer', 0.78, 2, 5), -0.5, 2.95, -0.3, 'claps'],
    [child('teen_fips_summer', 0.76, 3, 28), -0.95, 3.5, 0.35, 'free'],
  ];
  for (const [look, u, v, turn, as] of next) await put(look, u, v, AHEAD + turn, as, { watch: spot(6, v * 0.4, 0.7) });

  // the crowd on both sides, in rows; whoever stands in front is smaller or sits
  const doing = (): Doing => {
    const t = r();
    return t < 0.36 ? 'claps' : t < 0.58 ? 'films' : t < 0.72 ? 'cheers' : t < 0.84 ? 'leans' : 'free';
  };
  const rows: [number, number, number, number, number][] = [
    // from u, to u, v, step, share of children
    [0.9, 3.2, HALF + 1.4, 0.56, 0.3], [2.4, 3.3, HALF + 2.0, 0.6, 0], [3.9, 10.2, HALF + 3.35, 0.56, 0], [5.0, 10.2, HALF + 3.95, 0.6, 0], [7.6, 10.3, HALF + 2.4, 0.6, 0.45], [10.3, 12.4, HALF + 1.5, 0.58, 0.25], [10.3, 12.4, HALF + 2.15, 0.6, 0],
    [12.6, L.long + 1.6, HALF + 1.5, 0.6, 0.3], [12.3, L.long + 1.8, HALF + 2.2, 0.62, 0],
    [LEFT + 1.75, L.long + 1.4, -HALF - 1.25, 0.58, 0.32], [LEFT + 1.5, L.long + 1.2, -HALF - 1.85, 0.62, 0],
  ];
  for (const [from, to, v, step, small] of rows) for (let u = from; u < to; u += step * (0.9 + r() * 0.25)) {
    const w = v + (r() - 0.5) * 0.22;
    if (w > 0 && u < 7.5 && w > 4.05 + 0.5 * u) continue; // the stairs in the wall
    const goal = Math.min(12, Math.max(1.5, u + (r() - 0.5) * 3));
    const young = r() < small;
    const look = young ? child(pick(YOUNG, r()), 0.68 + r() * 0.14, Math.floor(r() * 4), undefined, { shirt: pick(TEES, r()) }) : grown(r);
    await put(look, u, w, towards(u, w, goal, 0) + (r() - 0.5) * 0.3, young ? pick(['claps', 'cheers', 'leans', 'free'] as const, r()) : doing(), { watch: spot(goal, 0, 0.7) });
  }
  // the family that stands nearest to the camera on the river side
  const family: [Look, number, number, Doing][] = [
    [child('teen_mo_summer', 0.74, 1, undefined, { shirt: TEES[2]!, hat: 'cap', hatColour: RED }), LEFT + 0.1, -HALF - 1.15, 'claps'],
    [{ kind: 'man_red', size: 1, shirt: TEES[1]!, arms: SKIN[0]!, shorts: ['#c9b58c', 0.78], legs: SKIN[0]!, hat: 'straw' }, LEFT + 0.25, -HALF - 1.8, 'films'],
    [child('teen_juno_summer', 0.7, 2, undefined, { shirt: TEES[6]! }), LEFT + 0.75, -HALF - 1.2, 'cheers'],
    [{ kind: 'woman_pink', size: 0.98, shirt: TEES[5]!, arms: SKIN[2]!, hat: 'sun', hatColour: '#f0e6cc' }, LEFT + 0.95, -HALF - 1.8, 'claps'],
    [{ kind: 'woman_senior', size: 0.95, shirt: TEES[4]!, arms: SKIN[1]! }, LEFT + 1.35, -HALF - 1.2, 'claps'],
  ];
  for (const [look, u, v, as] of family) await put(look, u, v, towards(u, v, 5.5, -0.5), as, { watch: hero });
  // children on blankets right behind the tape
  for (const [i, u] of [3.2, 3.8].entries()) await put(child(YOUNG[(i * 5 + 1) % 6]!, 0.72 + 0.03 * (i % 3), i, undefined, i % 2 ? {} : { shirt: pick(TEES, r()) }), u, HALF + 1.5, towards(u, HALF + 1.5, u + 1.2, 0), i % 3 === 1 ? 'claps' : 'free', { clip: 'sit_ground', watch: spot(u + 2, 0, 0.7) });

  // a father with a child on his shoulders
  const father = await put({ kind: 'man_red', size: 1.02, shirt: { base: '#e8c65a' }, arms: SKIN[0]!, shorts: ['#c9b58c', 0.78], legs: SKIN[0]! }, 7.35, HALF + 2.0, towards(7.35, HALF + 2.0, 5, 0), 'free', { clip: 'idle', watch: hero });
  if (father) {
    const neck = father.at('Neck');
    const small = await put(child('teen_juno_summer', 0.56, 0, undefined, { hat: 'sun', hatColour: '#f3d9dc' }), 7.35, HALF + 2.0, father.root.rotation.y, 'claps', { clip: 'sit', watch: hero });
    if (small) {
      const h = small.root.rotation.y;
      const hips = small.at('Pelvis');
      small.root.position.add(new THREE.Vector3(neck.x + Math.sin(h) * 0.07 - hips.x, neck.y + 0.1 - hips.y, neck.z + Math.cos(h) * 0.07 - hips.z));
      handsTo(father.root, small.at('L_Foot').add(new THREE.Vector3(0, 0.09, 0)), small.at('R_Foot').add(new THREE.Vector3(0, 0.09, 0)));
    }
  }

  // three judges at their table, one at the finish with the watch, one at the start
  const judge = (kind: string, size: number, more: Partial<Look> = {}): Look => ({ kind, size, shirt: { base: '#fdfcf8', club: 'Kampf-|gericht' }, arms: pick(SKIN, r()), ...more });
  const [ju, jv] = [JUDGES, HALF + 1.35];
  await put(judge('woman_senior', 0.98), ju - 0.98, jv + 0.82, towards(ju - 0.98, jv + 0.8, ju - 1.3, 0), 'writes', { clip: 'sit', sit: 0.53, watch: spot(8, 0, 0.8) });
  await put(judge('man_senior', 0.99, { hat: 'straw' }), ju, jv + 0.82, towards(ju, jv + 0.8, ju, 0), 'times', { clip: 'sit', sit: 0.53 });
  await put(judge('man_vest', 1), ju + 0.98, jv + 0.82, towards(ju + 0.98, jv + 0.8, ju + 0.5, 0), 'writes', { clip: 'sit', sit: 0.53, watch: spot(9, 0, 0.8) });
  await put(judge('woman_blazer', 1), L.long + 0.7, HALF - 0.1, towards(L.long, HALF, 8, 0), 'times', { clip: 'idle' });
  await put(judge('man_argyle', 1, { hat: 'cap', hatColour: '#24407c' }), 7.25, HALF + 0.42, towards(7.25, HALF + 0.4, 4, -1.5), 'times', { clip: 'idle' });
  // the press kneels, helpers at the cups, people behind the finish
  await put({ kind: 'man_denim', size: 1, shirt: { base: '#3a4452' }, arms: '#7a4a30' }, L.long + 1.9, -1.9, towards(L.long + 1.9, -1.9, 6, -1), 'films', { clip: 'crouch_idle', t: 0.9, watch: spot(7, -1, 0.7) });
  for (const [i, v] of [0.2, 1.4, 2.4].entries()) await put({ ...grown(r), shirt: { base: '#d3261f', club: L.clubs[1]! }, arms: SKIN[i]! }, L.long + 5.6, v, AHEAD + Math.PI, pick(['claps', 'free'] as const, i / 3), { watch: hero });
  for (let i = 0; i < 16; i++) {
    const [u, v] = [L.long + 2.9 + (i % 3) * 0.75 + r() * 0.2, -3.0 + (i % 8) * 0.42 + (i > 7 ? 3.6 : 0)];
    if (Math.abs(v - 1.3) > 1.6 || u < L.long + 3.6) await put(grown(r), u, v, towards(u, v, 6, 0), doing(), { watch: spot(9, 0, 0.7) });
  }
  // up at the railing of the round wall, leaning over
  const up = (s: number): [number, number] | null => {
    // from the edge of the paving inwards until there is ground
    for (let v = 5; v < 16; v += 0.1) {
      const [x, z] = at(s, v);
      if (upperAt(x, z) !== null) return [s, v + 0.55];
    }
    return null;
  };
  for (let s = 13; s < 34; s += 0.62) {
    const p = r() < 0.86 ? up(s) : null;
    if (!p) continue;
    const [x, z] = at(p[0], p[1]);
    const young = r() < 0.2;
    await put(young ? child(pick(YOUNG, r()), 0.8, 1, undefined, { shirt: pick(TEES, r()) }) : grown(r), p[0], p[1], towards(p[0], p[1], 9, 0), young ? 'cheers' : doing(), { y: upperAt(x, z)!, watch: spot(8, 0, 0.5) });
  }

  // things, and what is written
  const m = things(origin);
  const flat = new THREE.Mesh(m.geometry(), bankMaterial(night));
  flat.position.set(...origin);
  flat.userData.shadow = 'both';
  const low = new Shape();
  low.warp = (v) => [v[0] - origin[0], v[1] - origin[1], v[2] - origin[2]];
  const about = (u: number, v: number, reach: number): [number, number, number] => [...at(u, v), reach];
  litter(low, [about(5, HALF + 3, 1.6), about(14, HALF + 2.5, 1.6)], lowerAt, undefined, () => 0);
  const scraps = new THREE.Mesh(low.geometry(), bankMaterial(night));
  scraps.position.set(...origin);
  scraps.userData.shadow = 'both';
  root.add(flat, scraps);

  const words = new Letters();
  const high = (u: number, v: number, y: number): number[] => [at(u, v)[0], floor(u, v) + y, at(u, v)[1]];
  const back = AHEAD + Math.PI;
  words.cloth((p, w, h) => {
    board(L.banner.toUpperCase(), '#f7f4ea', '#b8231c', BLUE, 0.83)(p, w, h);
    for (const x of [0.045, 0.955]) wheeler(p, w * x, h * 0.5, h * 0.3, BLUE);
  }, 2 * HALF + 0.75, 1.0, high(L.long + 0.72, 0, 4.1), back, 0.05);
  words.cloth(board(L.finish.toUpperCase(), RED, '#ffffff'), 1.5, 0.42, high(L.long + 0.74, 0, 3.02), back, 0.02);
  const four: [string, string, string][] = [['#d3261f', '#ffffff', '#ffffff'], [BLUE, '#ffffff', '#f0c22e'], ['#f0c22e', '#22262b', '#22262b'], ['#2f6b45', '#f8f3df', '#f8f3df']];
  L.clubs.forEach((c, i) => {
    const [bg, ink, edge] = four[i]!;
    const [u, v] = CLOTHS[i]!;
    const side = Math.sign(v);
    words.cloth(board(c, bg, ink, edge), 2.05, 0.74, high(u, v - side * 0.035, 1.02), AHEAD + (side * Math.PI) / 2, 0.02);
  });
  words.cloth(board(L.boards[1]!, '#f7f5ee', '#24407c'), 1.5, 0.3, high(ju, jv - 0.385, 0.47), AHEAD + Math.PI / 2, 0.01);
  words.cloth(board(L.boards[0]!, '#f7f5ee', '#b8231c'), 2.4, 0.3, high(L.long + 4.17, 1.3, 0.5), back, 0.01);
  words.cloth(board(L.boards[2]!, '#f7f5ee', '#b8231c'), 1.9, 0.28, high(CUPS, jv - 0.385, 0.42), AHEAD + Math.PI / 2, 0.01);
  root.add(words.done());

  root.updateMatrixWorld(true);
  let triangles = 0;
  root.traverse((o) => {
    const g = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry : null;
    if (g) triangles += (g.index?.count ?? g.getAttribute('position').count) / 3;
  });
  return {
    root,
    report: { people: people.length, children, stretched: crowd.filter((p) => p.wrong).map((p) => `${p.look.kind} ${p.doing}`), triangles },
    drop: () => {
      root.removeFromParent();
      root.traverse((o) => {
        const s = o as THREE.SkinnedMesh;
        if (s.isSkinnedMesh) s.skeleton.dispose();
        if (s.userData.cloth) s.geometry.dispose(), (s.material as THREE.Material).dispose();
      });
      for (const o of [flat, scraps]) o.geometry.dispose();
      words.drop();
      hands.drop();
      cast.drop();
    },
  };
}
