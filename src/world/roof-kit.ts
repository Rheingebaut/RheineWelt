// Parts that stand on the roofs of ordinary houses, drawn with Blender (tools/assets/roofs/, docs/dev/roof-kit.md). A dormer has a width, a
// height and a roof of its own, so the file holds no finished shapes: every point says how it goes with them, and `fit` sets a part to
// one place. What comes out is a list of triangles for the sheets that the houses draw anyway: no material, no mesh, no scene here.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../core/base';

export type Rgb = readonly [number, number, number];
/** Who gives a point its paint; the order is that of ROLE in tools/assets/roofs/template.py. `own`: the colour in the file. */
export const ROLES = ['own', 'front', 'side', 'edge', 'metal', 'roof', 'frame'] as const;
export type Paint = Record<Exclude<(typeof ROLES)[number], 'own'>, Rgb>;
/** `trim`: painted or metal; `top`: what its roof is covered with; `clad`: slates or shingles on its sides. */
export type Surface = 'trim' | 'top' | 'clad';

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
}

interface Layer {
  surface: Surface;
  /** Drawn once for every window. */
  bay: boolean;
  /** Six numbers a point: metres right, up and out; share of the width; share of the height; share of the way back to the roof. */
  rule: Float32Array;
  /** What the height of a point goes by: 0 its own share, 1 the top of the dormer, 2 the roof of the house, 3 that roof where the top runs into it. */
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
        if (ride === 1) {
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
