// What holds the traffic signs up, modelled with Blender (tools/assets/props/signs.py): sheets with a rolled edge for every outline,
// rails, clamps with bolts, posts with cap and mortar foot, bolted flanges for the masts of the motorway, frames of the street names.
// The faces stay the pictures of sign-layer.ts, and where a sign stands is decided in place-signs.ts. Switch `mouldedSigns`.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../../core/base';
import { isOn } from '../../core/switches';
import { hash } from './geometry';
import { grimeFragment, grimeVertex } from './grime';
import type { LayerItem, LayerModel } from './layer';

export const OUTLINES = ['up', 'down', 'octagon', 'diamond', 'rect', 'round'] as const;
export type Outline = (typeof OUTLINES)[number];

export type SignKit = ReadonlyMap<string, THREE.BufferGeometry>;
let kit: SignKit | null = null;
let coming: Promise<void> | null = null;
/** The shapes once they are here; null = switched off or missing: flat plates and bare tubes. */
export const signKit = (): SignKit | null => kit;

/** Kind of part (whole) and shade in corners (behind the point) in one number, for the shaders below and in sign-layer.ts. */
function ready(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
  const [uv, part] = [new Float32Array(p.count * 2), new Float32Array(p.count)];
  for (let i = 0; i < p.count; i++) {
    uv.set([0.5 - p.getX(i), 0.5 - p.getY(i)], i * 2);
    part[i] = Math.round(c.getX(i) * 8) + 0.45 * c.getY(i);
  }
  const out = new THREE.BufferGeometry().setIndex(g.getIndex());
  out.setAttribute('position', p).setAttribute('normal', g.getAttribute('normal'));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)).setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  out.computeBoundingSphere();
  return out;
}

export function useSignKit(shapes: Map<string, THREE.BufferGeometry>): void {
  kit = new Map([...shapes].map(([name, g]) => [name, ready(g)]));
}

export function loadSignKit(): Promise<void> {
  if (!isOn('mouldedSigns')) return Promise.resolve();
  coming ??= new GLTFLoader().loadAsync(dataUrl('/models/props/signs.glb')).then(async ({ parser }) => {
    const names = (parser.json as { meshes: { name: string }[] }).meshes.map((m) => m.name);
    useSignKit(new Map(await Promise.all(names.map(async (n, i) => [n, ((await parser.getDependency('mesh', i)) as THREE.Mesh).geometry] as const))));
  }).catch((e: unknown) => console.warn('world: signs.glb not loaded, the flat signs are drawn', e));
  return coming;
}

/** Outline of a face by its number in the traffic code. Boards with words and extra plates are rectangles. */
export function outlineOfSign(cell: string): Outline {
  const n = /^(\d+)(-\d+)?$/.exec(cell);
  if (!n) return 'rect';
  const k = Number(n[1]);
  if (k === 205) return 'down';
  if (k === 206) return 'octagon';
  if (k === 306 || k === 307) return 'diamond';
  if (k === 301 || (k > 100 && k < 200)) return 'up';
  if ((k >= 208 && k <= 215) || k === 222 || k === 224 || (k >= 237 && k <= 241) || (k >= 245 && k <= 286)) return 'round';
  return 'rect';
}
/** Width of an outline at a height (−0.5 … 0.5), as a share. */
function widthAt(s: Outline, y: number): number {
  if (s === 'up') return 0.5 - y;
  if (s === 'down') return 0.5 + y;
  if (s === 'diamond') return 1 - 2 * Math.abs(y);
  if (s === 'round') return 2 * Math.sqrt(Math.max(0, 0.25 - y * y));
  return s === 'octagon' ? Math.min(1, 1.7 - 2 * Math.abs(y)) : 1;
}

/** The sheet with a face on it: the printed square in front (cut by its picture), the modelled back behind (part 2: never cut). */
export function sheet(shapes: SignKit, outline: Outline, face: THREE.BufferGeometry): THREE.BufferGeometry {
  const back = shapes.get(`${outline}.near`)!;
  const out = new THREE.BufferGeometry();
  // the first four points of a flat plate are its face
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aPart', 1]] as const) {
    const [a, b] = [face.getAttribute(name), back.getAttribute(name)];
    const all = new Float32Array((4 + b.count) * size);
    for (let i = 0; i < 4 + b.count; i++) for (let k = 0; k < size; k++) all[i * size + k] = i < 4 ? a.getComponent(i, k) : b.getComponent(i - 4, k) + (name === 'aPart' ? 1 : 0);
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  out.setIndex([0, 1, 2, 0, 2, 3, ...[...back.getIndex()!.array].map((i) => i + 4)]);
  out.computeBoundingSphere();
  return out;
}

/** Bare aluminium, zinc, mortar, plastic and bolts, with the dirt of the street. */
const METAL = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
METAL.name = 'sign metal';
METAL.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nattribute float aPart; varying float vPart; ${grimeVertex.head}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPart = aPart; ${grimeVertex.body}
#ifdef USE_INSTANCING
  vSpot *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#endif
  if (aPart < 2.5 || aPart > 4.8) vSpot.y += 2.5; // these hang high on the post`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vPart; ${grimeFragment.head}\nfloat signDirt; float signKind;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      signKind = floor(vPart + .02);
      float along_ = vSpot.x + vSpot.z * 1.37 + vSeed * 9.;
      float flakes = grimeNoise(vec2(along_ * 70., vSpot.y * 55.)) * .6 + grimeNoise(vec2(along_ * 24., vSpot.y * 17.)) * .4;
      vec3 c = signKind < 2.5 ? vec3(.44, .45, .46) * (.86 + .2 * flakes) : signKind < 3.5 ? vec3(.36, .375, .385) * (.68 + .5 * flakes) * (.85 + .25 * vSeed)
        : signKind < 4.5 ? vec3(.27, .255, .23) * (.65 + .6 * flakes) : signKind < 5.5 ? vec3(.03) : mix(vec3(.34, .34, .33), vec3(.2, .1, .045), smoothstep(.45, .8, flakes) * vSeed);
      if (signKind == 3.) c = mix(c, vec3(.17, .085, .04) * (.6 + flakes), smoothstep(.16, .03, vSpot.y) * smoothstep(.35, .75, flakes + .4 * vSeed - .1));
      vec3 clean = c; signDirt = grime(c, .5);
      if (signKind == 4.) c = mix(c, clean, .75); // mortar soaks the rain up instead of letting it run
      diffuseColor.rgb = c * (1. - 1.3 * fract(vPart + .02));`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(signKind > 3.5 && signKind < 4.5 ? .95 : .48, .95, signDirt);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = signKind > 3.5 && signKind < 5.5 ? 0. : .55 * (1. - signDirt);');
};
METAL.customProgramCacheKey = () => 'sign-metal';

/** The back of a sheet in the shader of the plates (sign-layer.ts): `vAt` 0 … 1 from the upper edge, `vSize` = its size in metres. */
export const BACK = `
float backDice(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 9173.13); }
float backNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(backDice(i), backDice(i + vec2(1., 0.)), f.x), mix(backDice(i + vec2(0., 1.)), backDice(i + 1.), f.x), f.y); }
/** Bare sheet: rolled grain, stains that ran from the upper edge, a green film below, the joints of a large board, stickers on some. */
vec3 signBack(vec2 at, vec2 size, float age, float part) {
  vec2 m = at * size + age * 40.;
  float mottle = backNoise(m * 9.) * .6 + backNoise(m * 31.) * .4;
  vec3 c = vec3(.41, .42, .43) * (.80 + .16 * mottle + .10 * age) * (.97 + .06 * backNoise(vec2(m.x * 6., m.y * 420.)));
  float run = smoothstep(.45, .9, backNoise(vec2(m.x * 38., m.y * 1.3))) * smoothstep(1., .1, at.y);
  c *= 1. - (.16 + .30 * age) * run;
  c = mix(c, vec3(.13, .145, .075), (.15 + .55 * age) * smoothstep(.45, 1., at.y + .35 * (mottle - .5)) * (.4 + .6 * mottle));
  if (size.y > .95) { float j = abs(fract(at.y * size.y / .30) - .5); c *= 1. - .55 * smoothstep(.478, .492, j); }
  if (backDice(vec2(age, 2.)) < .4 && size.x < 1.7) for (int i = 0; i < 3; i++) {
    vec2 k = vec2(age * 7., float(i));
    if (backDice(k) > .6) continue;
    float a = (backDice(k + 1.) - .5) * 1.1;
    vec2 q = (at - vec2(.3 + .4 * backDice(k + 2.), .42 + .16 * backDice(k + 3.))) * size;
    q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    vec2 h = vec2(.026 + .022 * backDice(k + 4.), .020 + .024 * backDice(k + 5.));
    float torn = backNoise(q * 95. + k * 9.), whole = backDice(k + 6.);
    float on = step(abs(q.x), h.x) * step(abs(q.y), h.y) * smoothstep(.4, .48, torn + whole * .8 - .1);
    vec3 ink = whole > .72 ? vec3(.36, .05, .04) : whole > .5 ? vec3(.05, .13, .28) : vec3(.42, .33, .06);
    vec3 paper = mix(vec3(.52, .50, .45), ink, whole > .35 ? step(abs(q.y), h.y * .55) : 0.);
    c = mix(c, paper * (.72 + .3 * torn), on);
  }
  return c * (1. - 1.3 * fract(part + .02));
}
`;

const HANGS = 30;
/** Rails, clamps, caps, feet and frames; posts under `post` and `mast`, the names the bare tubes have. */
export function kitModels(shapes: SignKit): Map<string, LayerModel> {
  const part = (name: string): LayerModel['levels'][number]['parts'] => [{ geometry: shapes.get(name)!, material: METAL }];
  const small = (name: string, to = HANGS): [string, LayerModel] => [name, { levels: [{ parts: part(`${name}.near`), to, shadow: 'receive' }], radius: 1 }];
  const post = (to: number): LayerModel => ({ levels: [{ parts: part('tube.near'), to: 25, shadow: 'both' }, { parts: part('tube.far'), to, shadow: 'receive' }], caster: shapes.get('tube.far')!, radius: 1 });
  return new Map([['post', post(150)], ['mast', post(450)], small('rail', 60), small('clamp'), small('cap'), small('foot'), small('flange', 80), small('blade', 45), small('grip')]);
}

/** Where a post was pushed: one in six leans away from the road, on whose right it stands; the others are only not quite upright. */
export function leanOf(x: number, z: number): THREE.Matrix4 {
  const [a, b, c] = [hash(x, z + 3.1), hash(x + 5.7, z), hash(x + 1.9, z + 7.3)];
  const pushed = a < 0.16 ? 0.03 + 0.03 * b : 0.016 * (b - 0.5);
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.018 * (c - 0.5), 0, pushed));
}
/** A clamp gives way in the wind: most faces are a little off, few clearly. Boards on two posts cannot turn. */
export const slackOf = (x: number, z: number, face: number, posts: number): number => (posts > 1 ? 0 : hash(x + face * 2.3, z + 11.9) < 0.1 ? 0.2 * (hash(x, z + 1.7) - 0.5) + (hash(x + 9.1, z) < 0.5 ? -0.09 : 0.09) : 0.06 * (hash(x + 4.4, z + face) - 0.5));

export interface Hung {
  /** Turn about the post, metres to the side, height of the middle. */
  turn: number;
  aside: number;
  y: number;
  w: number;
  h: number;
  outline: Outline;
}
/** Frame and clamps of street-name blades; `radius` of the sign post they share, null = the street kit's own, which needs a foot. */
export function* bladeFittings(id: string, foot: THREE.Matrix4, radius: number | null, blades: readonly { matrix: THREE.Matrix4; y: number; turn: number }[]): Generator<LayerItem> {
  let n = 0;
  if (radius === null) yield { id: `${id}${n++}`, model: 'foot', matrix: foot.clone().multiply(at(0, 0, 0, 1.37)) };
  const grip = (radius ?? 0.041) / 0.0345;
  for (const b of blades) {
    yield { id: `${id}${n++}`, model: 'blade', matrix: b.matrix };
    yield { id: `${id}${n++}`, model: 'grip', matrix: foot.clone().multiply(new THREE.Matrix4().makeRotationY(b.turn)).multiply(at(0, b.y, 0, grip, 1, grip)) };
  }
}

const at = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx): THREE.Matrix4 => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z);
/** Most parts that one sign can have here: for whoever has to find them again. */
export const FITS = 48;

/** Everything on the posts of one sign but the plates and the tubes. `posts`: metres to the side, height, radius. */
export function* fittings(id: string, foot: THREE.Matrix4, posts: readonly (readonly [number, number, number])[], hung: readonly Hung[], { arm = false, bolted = false } = {}): Generator<LayerItem> {
  let n = 0;
  const one = (model: string, matrix: THREE.Matrix4): LayerItem => ({ id: `${id}${n++}`, model, matrix });
  for (const [x, high, r] of posts) {
    yield one('cap', foot.clone().multiply(at(x, high, 0, r)));
    yield bolted ? one('flange', foot.clone().multiply(at(x, 0, 0, r / 0.06))) : one('foot', foot.clone().multiply(at(x, 0, 0, r / 0.03)));
  }
  const r = posts[0]?.[2] ?? 0;
  for (const f of hung) {
    const turned = foot.clone().multiply(new THREE.Matrix4().makeRotationY(f.turn));
    const rails = f.h < 0.24 ? 1 : Math.min(5, Math.max(2, Math.round(f.h / 0.55)));
    for (let i = 0; i < rails; i++) {
      const y = rails === 1 ? 0 : 0.27 - (0.54 * i) / (rails - 1);
      const long = Math.min(0.86, widthAt(f.outline, y) - 0.12) * f.w;
      if (long < 0.1 || n + 1 + posts.length > FITS) continue;
      yield one('rail', turned.clone().multiply(at(f.aside, f.y + y * f.h, -0.036 - r, long, 1, 1)));
      if (!arm) for (const [x, , radius] of posts) if (Math.abs(x - f.aside) < long / 2) yield one('clamp', turned.clone().multiply(at(x, f.y + y * f.h, 0, radius / 0.03)));
    }
  }
}
