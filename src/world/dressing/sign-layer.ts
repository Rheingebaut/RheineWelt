// Draws the traffic signs: one flat plate for every shape (the picture's clear corners cut it), one tube
// for every post and arm. So all faces of a picture are one draw call, and all posts another.
import * as THREE from 'three';
import { isOn } from '../../core/switches';
import type { Placed } from './catalogue';
import type { LayerItem, LayerModel } from './layer';
import type { SignBook } from './sign-facts';
import { BACK, FITS, OUTLINES, fittings, kitModels, outlineOfSign, sheet, signKit, slackOf, type Outline } from './sign-kit';

/** Metres up to which plates and posts are drawn; the simple plate (no clamps) begins at NEAR. */
const NEAR = 25;
const FAR = 190;

/** One metre square, front to −z. `part`: 0 face, 1 galvanised back, 2 rails and clamps on the back. */
function plate(clamps: boolean): THREE.BufferGeometry {
  const [p, n, uv, part, index]: number[][] = [[], [], [], [], []];
  const quad = (c: [number, number, number][], normal: [number, number, number], kind: number): void => {
    const b = p.length / 3;
    for (const [x, y, z] of c) {
      p.push(x, y, z);
      n.push(...normal);
      uv.push(0.5 - x, 0.5 - y); // read from the front: +x is on the left, the picture begins at the top
      part.push(kind);
    }
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const [a, b] = [0.5, -0.5];
  quad([[a, b, 0], [b, b, 0], [b, a, 0], [a, a, 0]], [0, 0, -1], 0);
  quad([[b, b, 0.003], [a, b, 0.003], [a, a, 0.003], [b, a, 0.003]], [0, 0, 1], 1);
  if (clamps) {
    for (const y of [-0.22, 0.22]) {
      const [w, h, z0, z1] = [0.24, 0.025, 0.004, 0.034];
      quad([[-w, y - h, z1], [w, y - h, z1], [w, y + h, z1], [-w, y + h, z1]], [0, 0, 1], 2);
      quad([[-w, y + h, z1], [w, y + h, z1], [w, y + h, z0], [-w, y + h, z0]], [0, 1, 0], 2);
      quad([[-w, y - h, z0], [w, y - h, z0], [w, y - h, z1], [-w, y - h, z1]], [0, -1, 0], 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

const RECT = ['#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = mix(iRect.xy, iRect.zw, uv); vAt = uv; vPart = aPart;'] as const;
const HEAD = '#include <common>\nattribute vec4 iRect; attribute float aPart; varying vec2 vAt; varying float vPart;';
/** Thin the edge less in the smaller levels of the picture, so that far signs keep their size. */
const CUT = `{ vec2 tx = vMapUv * vec2(textureSize(map, 0)); float lv = max(0., .5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx))))); diffuseColor.a = vPart > 1.5 ? 1. : min(1., diffuseColor.a * (1. + lv * .3)); }`;

/** `aPart` of a cycle sign's parts: printed face like 0, but new and clean, so that the plates of one board do not differ from each other. */
const CLEAN = -1;

/** A flat plate's front alone, for what has something solid or its other side behind it. */
function front(): THREE.BufferGeometry {
  const g = plate(false);
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(CLEAN), 1));
  return g;
}

/** A cube of one metre in one colour: the middle of its cell, scaled to a board, a clamp. */
function solid(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const n = g.getAttribute('position').count;
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(2 * n).fill(0.5), 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(CLEAN), 1));
  g.clearGroups();
  g.computeBoundingSphere();
  return g;
}

/** A grey-green film in the lower corners and along the edges, where the rain leaves what it carries. */
const FILM = `{ vec2 q = min(vAt, 1. - vAt); float edge = smoothstep(.12, 0., min(q.x, q.y)), low = smoothstep(.65, 1., vAt.y);
            float patchy = .5 + .5 * sin(vAt.x * 19. + vAge * 50.) * sin(vAt.y * 27. + vAge * 31.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .205, .15), (.3 + .5 * vAge) * patchy * max(edge * .8, low * .6)); }`;

/** A face sends light back to where it came from: how much of it, from the player's headlights (values of night/headlight.ts, which look.ts gives to every lit material). */
const IN_BEAM = `vec3 from = - vViewPosition - hlAt; float far = length(from); from /= far;
          back += hlLight * (hlLamps.x + hlLamps.y) * .057 * smoothstep(75., 8., far) * smoothstep(.87, .97, dot(from, hlAhead)) * smoothstep(.2, .7, - dot(from, normal));`;
/** The boards of a motorway are read from further away than the beam reaches: they shine for whoever looks at them. */
const FOR_THE_EYE = 'back += uNight * .4 * smoothstep(.82, .97, normalize(vViewPosition).z) * smoothstep(260., 30., length(vViewPosition));';

/** `beam`: the face lights up in the headlights only; without it, wherever the player looks. */
export function plateMaterial(map: THREE.Texture, night: { value: number }, beam = true): THREE.MeshStandardMaterial {
  const bare = signKit() !== null;
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.45 });
  m.name = 'traffic sign';
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = night;
    s.vertexShader = s.vertexShader.replace('#include <common>', `${HEAD} varying float vAge; ${bare ? 'varying vec2 vSize;' : ''}`).replace(RECT[0], `${RECT[1]}\nvAge = aPart < -.5 ? 0. : fract(sin(dot(floor(instanceMatrix[3].xz * 4.), vec2(12.9898, 78.233))) * 43758.5453);${bare ? ' vSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAt; varying float vPart; varying float vAge; uniform float uNight;' + (bare ? `varying vec2 vSize; ${BACK}` : ''))
      .replace('#include <map_fragment>', `#include <map_fragment>\n${CUT}
        if (vPart > .5) diffuseColor.rgb = ${bare ? 'signBack(vAt, vSize, vAge, vPart)' : 'vec3(.36, .37, .38) * (.86 + .14 * vAge) * (vPart > 1.5 ? .8 : 1.)'};
        else if (vPart > -.5) { // sun-bleached a little, and dirt that ran down from the upper edge
          float g = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(g * .8 + .06), .16 * vAge * vAge);
          ${isOn('mouldedStops') ? FILM : ''}
          float run = .5 + .5 * sin(vAt.x * (23. + 17. * vAge) + vAge * 40.) * sin(vAt.x * 61. + vAge * 9.);
          diffuseColor.rgb *= 1. - .22 * vAge * run * smoothstep(.75, 0., vAt.y) - .05 * vAge; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vPart > .5) roughnessFactor = .55;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vPart > .5) metalnessFactor = .6;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vPart < .5 && uNight > 0.) { vec3 back = vec3(.03 * uNight); ${beam ? IN_BEAM : FOR_THE_EYE}
          totalEmissiveRadiance += diffuseColor.rgb * back; }`);
  };
  m.customProgramCacheKey = () => `traffic-sign ${beam}${bare ? ' bare' : ''}`;
  return m;
}

/** The same cut for the shadow. */
function plateDepth(map: THREE.Texture): THREE.Material {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', HEAD).replace(RECT[0], RECT[1]);
  };
  m.customProgramCacheKey = () => 'traffic-sign-depth';
  return m;
}

const POST = new THREE.MeshStandardMaterial({ color: 0x8c9092, roughness: 0.5, metalness: 0.55 });
POST.name = 'sign post';

/** Copies of a plate for every outline there is a sheet for; without the kit, one for all. */
function outlined(shapes: ReturnType<typeof signKit>, name: string, face: THREE.BufferGeometry, model: (near: THREE.BufferGeometry) => LayerModel): [string, LayerModel][] {
  return shapes ? OUTLINES.map((o) => [`${name}-${o}`, model(sheet(shapes, o, face))]) : [[name, model(face)]];
}
/** Name of a plate's model, as `outlined` gives them. */
export const plateModel = (name: string, outline: Outline): string => (signKit() ? `${name}-${outline}` : name);

export interface SignLook {
  plates: { name: string; words: boolean; cycle?: true; models: Map<string, LayerModel> }[];
  posts: Map<string, LayerModel>;
}

export function signLook(faces: THREE.Texture, words: THREE.Texture | null, night: { value: number }, cycle: THREE.Texture | null = null): SignLook {
  const shapes = signKit();
  const [near, far] = [plate(true), plate(false)];
  const models = (map: THREE.Texture): Map<string, LayerModel> => {
    const [material, depth] = [plateMaterial(map, night, true), plateDepth(map)];
    return new Map(outlined(shapes, 'plate', near, (geometry) => ({ levels: [{ parts: [{ geometry, material, depth }], to: NEAR, shadow: 'both' }, { parts: [{ geometry: far, material }], to: FAR, shadow: 'receive' }], radius: 0.75 })));
  };
  /** The cycle signs: their plates make up boards, so no rolled edges; boards and clamps are solids, seen near only. */
  const flat = (map: THREE.Texture): Map<string, LayerModel> => {
    const material = plateMaterial(map, night, true);
    const [depth, face, box] = [plateDepth(map), front(), solid()];
    const plates = (geometry: THREE.BufferGeometry, shadow: 'both' | 'receive'): LayerModel => ({ levels: [{ parts: [{ geometry, material, depth }], to: NEAR, shadow }, { parts: [{ geometry, material }], to: FAR, shadow: 'receive' }], radius: 0.75 });
    return new Map([
      ['plate-flat', plates(far, 'both')],
      ['plate-front', plates(face, 'receive')],
      ['plate-box', { levels: [{ parts: [{ geometry: box, material, depth }], to: NEAR, shadow: 'both' }], radius: 0.75 }],
    ]);
  };
  const tube = (sides: number): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(1, 1, 1, sides, 1, false).translate(0, 0.5, 0);
    g.computeBoundingSphere();
    return g;
  };
  const caster = tube(4);
  return {
    plates: [{ name: 'traffic signs', words: false, models: models(faces) }, ...(words ? [{ name: 'sign boards', words: true, models: models(words) }] : []), ...(cycle ? [{ name: 'cycle signs', words: false, cycle: true as const, models: flat(cycle) }] : [])],
    posts: shapes ? kitModels(shapes) : new Map([['post', { levels: [{ parts: [{ geometry: tube(10), material: POST }], to: NEAR, shadow: 'both' }, { parts: [{ geometry: tube(5), material: POST }], to: 150, shadow: 'receive' }], caster, radius: 1 }]]),
  };
}

/** The boards of a motorway (src/world/motorway/): `large` ones are read from far away. */
export function boardModels(map: THREE.Texture, night: { value: number }): { models: Map<string, LayerModel>; free(): void } {
  const [near, far] = [plate(true), plate(false)];
  const [material, depth] = [plateMaterial(map, night, false), plateDepth(map)];
  const levels = (a: number, b: number) => (geometry: THREE.BufferGeometry): LayerModel => ({ levels: [{ parts: [{ geometry, material, depth }], to: a, shadow: 'both' }, { parts: [{ geometry: far, material }], to: b, shadow: 'receive' }], radius: 0.75 });
  const models = new Map([...outlined(signKit(), 'large', near, levels(40, 900)), ...outlined(signKit(), 'small', near, levels(NEAR, 260))]);
  return {
    models,
    free: () => [near, far, material, depth, ...[...models.values()].map((m) => m.levels[0]!.parts[0]!.geometry)].forEach((x) => x.dispose()),
  };
}

/** Their posts: thin ones and the masts of the large boards. */
export function postModels(): Map<string, LayerModel> {
  const shapes = signKit();
  if (shapes) return kitModels(shapes);
  const tube = (sides: number): THREE.BufferGeometry => new THREE.CylinderGeometry(1, 1, 1, sides, 1, false).translate(0, 0.5, 0);
  const levels = (to: number): LayerModel => ({ levels: [{ parts: [{ geometry: tube(8), material: POST }], to: NEAR, shadow: 'both' }, { parts: [{ geometry: tube(4), material: POST }], to, shadow: 'receive' }], radius: 1 });
  return new Map([['post', levels(150)], ['mast', levels(450)]]);
}

type MatrixOf = (o: Placed) => THREE.Matrix4;
/** Foot of the object without the stretch that belongs to its solid body. */
export const footOfSign = (o: Placed, matrixOf: MatrixOf): THREE.Matrix4 => matrixOf({ ...o, scaleX: 1 });
/** Two numbers that stay with a sign when it falls: its name says where it stood. */
const spot = (o: Placed): [number, number] => [...o.id].reduce<[number, number]>(([a, b], c, i) => (i % 2 ? [a, (b * 31 + c.charCodeAt(0)) % 997] : [(a * 31 + c.charCodeAt(0)) % 997, b]), [7, 13]);
const turnOf = (o: Placed, i: number): number => o.signs!.faces[i]!.turn + (signKit() && o.signs!.faces[i]!.off === undefined ? slackOf(...spot(o), i, o.signs!.arm ? 2 : o.signs!.posts.length) : 0);
const move = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);
const size = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeScale(x, y, z);

export function* plateItems(objects: readonly Placed[], book: SignBook, words: boolean, matrixOf: MatrixOf, cycle = false): Generator<LayerItem> {
  for (const o of objects) {
    for (const [i, f] of (o.signs?.faces ?? []).entries()) {
      const own = f.cell in book.facts.cells;
      if ((f.off !== undefined) !== cycle || (!cycle && own !== words)) continue;
      const [cw, ch, ...rect] = cycle ? book.cycle!.cells[f.cell]! : own ? book.facts.cells[f.cell]! : book.faces[f.cell]!;
      const [w, h] = [f.wide ?? cw, f.tall ?? ch];
      const matrix = footOfSign(o, matrixOf).multiply(new THREE.Matrix4().makeRotationY(turnOf(o, i))).multiply(move(f.aside, f.y, f.off ?? -0.036 - o.signs!.radius)).multiply(size(w, h, f.deep ?? 1));
      yield { id: `${o.id}#sign${i}`, model: cycle ? `plate-${f.model ?? 'flat'}` : plateModel('plate', outlineOfSign(f.cell)), matrix, data: rect };
    }
  }
}

export function* postItems(objects: readonly Placed[], matrixOf: MatrixOf, book: SignBook): Generator<LayerItem> {
  for (const o of objects) {
    const s = o.signs;
    if (!s) continue;
    for (const [i, x] of s.posts.entries()) yield { id: `${o.id}#post${i}`, model: 'post', matrix: footOfSign(o, matrixOf).multiply(move(x, -0.1, 0)).multiply(size(s.radius, s.height + 0.1, s.radius)) };
    // the arm of a mast, two tubes one above the other, out over the lanes
    if (s.arm) for (const k of [0, 1]) yield { id: `${o.id}#arm${k}`, model: 'post', matrix: footOfSign(o, matrixOf).multiply(move(0, s.height - 0.25 - k * 0.7, 0)).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)).multiply(size(0.05, s.arm, 0.05)) };
    if (!signKit()) continue;
    const hung = s.faces.flatMap((f, i) => {
      if (f.off !== undefined) return [];
      const [w, h] = book.facts.cells[f.cell] ?? book.faces[f.cell]!;
      return { turn: turnOf(o, i), aside: f.aside, y: f.y, w: w!, h: h!, outline: outlineOfSign(f.cell) };
    });
    yield* fittings(`${o.id}#fit`, footOfSign(o, matrixOf), s.posts.map((x) => [x, s.height, s.radius] as const), hung, { arm: s.arm !== undefined });
  }
}

/** Names of the blades of a street-name post, their frames and clamps. */
export const nameIds = (id: string): string[] => [`${id}#name0`, `${id}#name1`, ...[0, 1, 2, 3, 4].map((i) => `${id}#hold${i}`)];

/** Names of everything that hangs on an object, for hiding or toppling it. */
export const signIds = (o: Placed): string[] => (o.stop ? [`${o.id}#post0`, `${o.id}#sign0`, `${o.id}#sign1`] : o.signs ? [...o.signs.faces.map((_, i) => `${o.id}#sign${i}`), ...o.signs.posts.map((_, i) => `${o.id}#post${i}`), ...(o.signs.arm ? [`${o.id}#arm0`, `${o.id}#arm1`] : []), ...(signKit() ? Array.from({ length: FITS }, (_, i) => `${o.id}#fit${i}`) : []), ...(o.blades ? nameIds(o.id) : [])] : []);
