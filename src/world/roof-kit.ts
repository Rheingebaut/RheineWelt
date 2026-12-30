// Parts that stand on the roofs of ordinary houses, drawn with Blender (tools/assets/roofs/, docs/dev/roof-kit.md). A dormer has a width, a
// height and a roof of its own, so the file holds no finished shapes: every point says how it goes with them, and `fit` sets a part to
// one place. What comes out is a list of triangles for the sheets that the houses draw anyway: no material, no mesh, no scene here.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../core/base';

export type Rgb = readonly [number, number, number];
/** Who gives a point its paint; the order is that of ROLE in tools/assets/roofs/template.py. `own`: the colour in the file. */
export const ROLES = ['own', 'front', 'side', 'edge', 'metal', 'roof', 'frame', 'wall'] as const;
export type Paint = Record<Exclude<(typeof ROLES)[number], 'own'>, Rgb>;
/** `trim`: painted or metal; `top`: what its roof is covered with; `clad`: slates or shingles on its sides; `brick` and `wall` (render) as on the houses. */
export type Surface = 'trim' | 'top' | 'clad' | 'brick' | 'wall';

/** Where a part stands and how large it is. A `RoofPart` fits. */
export interface Stand {
  x: number;
  y: number;
  z: number;
  /** Turn round the vertical; 0 looks south (+z). */
  yaw: number;
  w: number;
  /** Height of the front up to its eaves. */
  h: number;
  /** Rise of the roof it stands on, metres a metre. */
  rise: number;
  /** Gable: how much higher its ridge is than its eaves. Shed: rise of its top, metres a metre. */
  more: number;
  /** Plant: its size out of the front. */
  deep?: number;
}

interface Layer {
  surface: Surface;
  /** Drawn once for every window. */
  bay: boolean;
  /** Six numbers a point: metres right, up and out; share of the width; share of the height; share of the way back to the roof. */
  rule: Float32Array;
  /** What the height of a point goes by: 0 its own share, 1 the top of the dormer, 2 the roof of the house, 3 that roof where the top runs into it; plant: 4 its own share, 5 the roof of the house. */
  ride: Uint8Array;
  shade: Float32Array;
  role: Uint8Array;
  index: Uint16Array | Uint32Array;
}
export interface Template {
  name: string;
  layers: Layer[];
}
export type Kit = ReadonlyMap<string, Template>;

/** Points of one surface, relative to the origin that `fit` was given. */
export interface Fitted {
  surface: Surface;
  position: Float32Array;
  normal: Float32Array;
  /** Four numbers a point, the last is 1: as the houses have it. */
  colour: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
}

const UV = 256; // texture coordinates of the houses are stored in 1/256 m
/** Metres from the front of a hipped gable to the point where its ridge ends. */
const HIP = 0.55;
/** Metres of front beside, below and above each window (as in tools/assets/roofs/dormers.py). */
export const FRONT = { post: 0.16, sill: 0.22, lintel: 0.14 };

export async function loadRoofKit(url = dataUrl('/models/roofs/roof-kit.glb')): Promise<Kit> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const names = (gltf.parser.json as { meshes: { name: string }[] }).meshes.map((m) => m.name);
  const kit = new Map<string, Template>();
  for (const [i, full] of names.entries()) {
    const [name, ...rest] = full.split('.') as [string, ...string[]];
    const g = ((await gltf.parser.getDependency('mesh', i)) as THREE.Mesh).geometry;
    const { position: at, _rule: how, color: c } = g.attributes as Record<string, THREE.BufferAttribute>;
    const n = at!.count, rule = new Float32Array(n * 6), ride = new Uint8Array(n), shade = new Float32Array(n * 3), role = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      rule.set([at!.getX(k) / 1000, at!.getY(k) / 1000, at!.getZ(k) / 1000, how!.getX(k) / 32767, how!.getY(k) / 32767, how!.getZ(k) / 32767], k * 6);
      ride[k] = how!.getW(k);
      shade.set([c!.getX(k), c!.getY(k), c!.getZ(k)], k * 3);
      role[k] = Math.round(c!.getW(k) * 255);
    }
    if (!kit.has(name)) kit.set(name, { name, layers: [] });
    kit.get(name)!.layers.push({ surface: rest.at(-1) as Surface, bay: rest[0] === 'bay', rule, ride, shade, role, index: g.index!.array as Uint16Array });
  }
  return kit;
}

/** Height of a dormer's own top over its foot, `x` right of its middle and `z` out of its front. */
function topOf(name: string, p: Stand, x: number, z: number): number {
  if (name.startsWith('shed')) return p.h - p.more * z;
  if (!name.startsWith('gable')) return p.h;
  const y = p.h + p.more * (1 - Math.abs(x) / (p.w / 2));
  return name === 'gable-c' ? Math.min(y, p.h - (p.more * z) / HIP) : y;
}

/** Sets a template to one place. `windows`: how many stand side by side; `origin`: what the points are given relative to. */
export function fit(t: Template, p: Stand, windows: number, paint: Paint, origin: readonly [number, number, number]): Fitted[] {
  const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const lean = t.name.startsWith('shed') ? p.more : 0, steep = Math.max(p.rise - lean, 0.1), field = p.w / windows;
  const paints: Rgb[] = ROLES.map((r) => (r === 'own' ? [1, 1, 1] : paint[r]));
  return t.layers.map((l) => {
    const n = l.ride.length, times = l.bay ? windows : 1;
    const position = new Float32Array(n * times * 3), colour = new Float32Array(n * times * 4), index = new Uint32Array(l.index.length * times);
    for (let b = 0, k = 0; b < times; b++) {
      for (let i = 0; i < l.index.length; i++) index[b * l.index.length + i] = l.index[i]! + b * n;
      for (let i = 0; i < n; i++, k++) {
        const [ox, oy, oz, ax, ay, back] = l.rule.subarray(i * 6, i * 6 + 6) as unknown as [number, number, number, number, number, number];
        const x = l.bay ? ox + (b + 0.5 + ax) * field - p.w / 2 : ox + ax * p.w, ride = l.ride[i]!;
        // the slope sideways only: at the back a hipped gable is a plain one
        const across = t.name.startsWith('gable') ? p.h + p.more * (1 - Math.abs(x) / (p.w / 2)) : p.h;
        let y = oy + ay * p.h, z = oz - (back * y) / p.rise;
        if (ride > 3) {
          z = oz + back * (p.deep ?? 1);
          y = ride === 4 ? oy + ay * p.h : oy - p.rise * z;
        } else if (ride === 1) {
          z = oz - (back * (across + oy)) / steep;
          y = topOf(t.name, p, x, z) + oy;
        } else if (ride > 1) {
          z = oz - (back * (ride === 2 ? p.h : across)) / steep;
          y = oy - p.rise * z;
        }
        position.set([p.x + c * x + s * z - origin[0], p.y + y - origin[1], p.z - s * x + c * z - origin[2]], k * 3);
        const q = paints[l.role[i]!]!;
        colour.set([l.shade[i * 3]! * q[0], l.shade[i * 3 + 1]! * q[1], l.shade[i * 3 + 2]! * q[2], 1], k * 4);
      }
    }
    // the slopes are another at every house, and with them the way each face looks
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeVertexNormals();
    const normal = g.getAttribute('normal').array as Float32Array;
    return { surface: l.surface, position, normal, colour, uv: flatUv(position, normal), index };
  });
}

/** Metres along the face and up it, as on the walls and roofs of the houses. */
function flatUv(position: Float32Array, normal: Float32Array): Float32Array {
  const out = new Float32Array((position.length / 3) * 2);
  for (let k = 0; k < out.length / 2; k++) {
    const [x, y, z, nx, ny, nz] = [position[k * 3]!, position[k * 3 + 1]!, position[k * 3 + 2]!, normal[k * 3]!, normal[k * 3 + 1]!, normal[k * 3 + 2]!];
    const flat = Math.hypot(nx, nz);
    const [tx, tz] = flat > 0.02 ? [nz / flat, -nx / flat] : [1, 0]; // to the right, seen from outside
    out[k * 2] = (x * tx + z * tz) * UV;
    out[k * 2 + 1] = (x * ny * tz - z * ny * tx) * -UV + y * (flat > 0.02 ? flat : 0) * UV;
  }
  return out;
}

/** Middle of the sill, width and height of each window of a front, metres right of its middle and up. */
export function openings(p: Stand, windows: number): { x: number; y: number; w: number; h: number }[] {
  const field = p.w / windows, y = Math.min(FRONT.sill, p.h - FRONT.lintel - 0.4);
  return Array.from({ length: windows }, (_, i) => ({ x: (i + 0.5) * field - p.w / 2, y, w: field - 2 * FRONT.post, h: p.h - FRONT.lintel - y }));
}

const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const SLATE: Rgb = [0.1, 0.105, 0.115];
const ZINC: Rgb = [0.27, 0.29, 0.3];
const WHITE: Rgb = [0.66, 0.66, 0.63];
const RENDER: readonly Rgb[] = [WHITE, [0.6, 0.57, 0.5], [0.55, 0.52, 0.44], [0.5, 0.5, 0.48]];
const WOOD: readonly Rgb[] = [[0.075, 0.05, 0.035], [0.13, 0.075, 0.045], [0.1, 0.1, 0.095]];
/** Another number between 0 and 1 for the same house. */
const again = (own: number, k: number): number => (own * k + 0.37) % 1;

/** Which look a dormer gets: one for a whole house (`own`). Slate goes with dark roofs, small hipped ones are never wide. */
export function lookOf(kind: 'gable' | 'shed' | 'flat', p: Stand, roof: Rgb, own: number): string {
  const r = again(own, 13.7), dark = roof[0] < 0.15;
  if (kind === 'gable') return p.w > 2.6 ? 'gable-b' : r < (dark ? 0.55 : 0.2) ? 'gable-a' : r < 0.75 || p.w > 2.1 ? 'gable-b' : 'gable-c';
  if (kind === 'shed') return r < 0.45 ? 'shed-a' : r < 0.85 || p.w > 3 ? 'shed-b' : 'shed-c';
  return r < 0.42 ? 'flat-a' : r < 0.65 ? 'flat-b' : 'flat-c';
}

/** How many of a part's repeated pieces stand side by side: fans, domes, pots, lengths of a grating. */
export const piecesIn = (look: string, w: number): number =>
  Math.max(1, Math.round(w / (look === 'unit-a' ? 1.35 : look === 'dome-a' ? 1.25 : look === 'chimney-a' ? 0.42 : 1.05)));

/** Which unit or head stands on a flat roof: small low ones are outdoor units, long ones are boxes with a duct. */
export function plantOf(kind: 'unit' | 'head', p: Stand, own: number): string {
  const r = again(own, 13.7), deep = p.deep ?? 1;
  if (kind === 'head') return p.w > 6 || r < 0.5 ? 'head-b' : 'head-a';
  if (p.h < 0.75 && p.w < 5) return 'dome-a';
  if (p.h < 1.25 && deep < 1.5) return 'unit-c';
  return p.w > 2.4 && r < 0.5 ? 'unit-b' : 'unit-a';
}

/** Its paint: the roof in the colour of the house's roof, the rest as such dormers are painted. */
export function paintOf(look: string, roof: Rgb, own: number): Paint {
  const [a, b] = [again(own, 29.3), again(own, 7.9)];
  const render = RENDER[Math.floor(a * RENDER.length)]!, wood = WOOD[Math.floor(b * WOOD.length)]!, metal = mix(ZINC, [0.2, 0.15, 0.12], b * 0.6);
  // shingles in the colour of the tiles or in slate
  const side = look === 'shed-a' && roof[0] > 0.15 ? mix(roof, [0.2, 0.08, 0.05], 0.35) : mix(SLATE, [0.2, 0.2, 0.19], a * 0.45);
  const felt = mix(roof, [0.16, 0.165, 0.17], 0.75);
  const wall: Rgb = [0.75 + 0.25 * a, 0.75 + 0.25 * a, 0.75 + 0.25 * a];
  const base = { front: render, side, edge: wood, metal, roof, frame: b < 0.8 ? WHITE : ([0.6, 0.57, 0.5] as const), wall };
  if (/^(unit|head|dome|dish|mast)/.test(look)) {
    const sheet = mix([0.4, 0.41, 0.41], b < 0.5 ? [0.55, 0.55, 0.52] : [0.27, 0.29, 0.3], a);
    return { ...base, metal: sheet, side: sheet, edge: mix(ZINC, sheet, 0.4), roof: felt };
  }
  if (look === 'flat-b') return { ...base, front: metal, side: metal, roof: felt };
  if (look.startsWith('flat')) return { ...base, front: look === 'flat-a' ? mix(wood, SLATE, 0.5) : render, roof: felt };
  if (look === 'shed-b' || look === 'gable-b') return { ...base, edge: render };
  if (look === 'gable-a') return { ...base, edge: a < 0.5 ? mix(wood, [0.16, 0.16, 0.14], 0.6) : WHITE };
  return base;
}
