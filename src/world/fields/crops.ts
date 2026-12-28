/**
 * What stands on the fields round the camera: young corn, rape, stubble, maize stumps, a withered catch crop, cabbages.
 *
 * Patches of about a metre stand in the rows that the ground's shader draws. Which patches there are is worked out once
 * per square of CELL metres and kept; every few steps of the camera the ones in reach are put together in one list per
 * kind and distance. All of it is one program, which is there from the start.
 */
import * as THREE from 'three';
import type { GroundAt } from '../../core/types';
import { WINTER_GREEN, lawn } from '../season';
import { isTrodden, onTrodden } from '../vegetation/trodden';
import { KINDS, MARGIN, across, hash, toTrack, type Field, type Kind } from './data';
import { FIELD_LOOK, growthOf, grows, toneOf } from './look';
import { fieldAt } from './tiles';

export const CROPS = { cell: 8, reach: 42, near: 11, layMs: 1.2, most: 4200 };
/** Cells that are kept; about 90 lie within reach. */
const CELLS = 260;
/** Higher above the ground than this nothing of it is seen. */
const CEILING = 34;

/** `size`: metres of a patch, a whole number of rows. `tall`: of the tallest plant. */
const STANDS: Partial<Record<Kind, { size: number; tall: number }>> = {
  wheat: { size: 1, tall: 0.085 },
  barley: { size: 1, tall: 0.13 },
  rape: { size: 1, tall: 0.17 },
  stubble: { size: 1, tall: 0.13 },
  maize_stubble: { size: 1.5, tall: 0.24 },
  catch_crop: { size: 1, tall: 0.5 },
  greens: { size: 1.2, tall: 0.24 },
};
type Shape = 'corn' | 'rosette' | 'stalks' | 'stumps' | 'withered' | 'heads' | 'heads2' | 'heads3';
const SHAPE: Partial<Record<Kind, Shape>> = { wheat: 'corn', barley: 'corn', rape: 'rosette', stubble: 'stalks', maize_stubble: 'stumps', catch_crop: 'withered', greens: 'heads' };
const SHAPES: readonly Shape[] = ['corn', 'rosette', 'stalks', 'stumps', 'withered', 'heads', 'heads2', 'heads3'];

type P = readonly [number, number, number];

/** One patch: x along the rows, z across them, y from 0 to 1 of the plant's height; the colour is a share of the crop's own. */
export function patchShape(shape: Shape, far: boolean): { position: number[]; normal: number[]; color: number[] } {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  let n = 0;
  const R = (): number => hash(n++, SHAPES.indexOf(shape) * 2 + (far ? 1 : 0) + 77);
  /** Lit mostly from above like the ground it stands on, a little by the side it leans to. */
  type Lean = readonly [number, number];
  const tri = (a: P, b: P, c: P, lean: Lean | readonly [Lean, Lean, Lean], low: number, high: number, tint: P = [1, 1, 1]): void => {
    [a, b, c].forEach((p, i) => {
      const [x, z] = lean.length === 3 ? lean[i]! : lean;
      const l = Math.hypot(x, 1, z);
      position.push(...p);
      normal.push(x / l, 1 / l, z / l);
      const k = low + (high - low) * Math.min(1, p[1]);
      color.push(k * tint[0], k * tint[1], k * tint[2]);
    });
  };
  const blade = (x: number, z: number, wide: number, tall: number, reach: number, low = 0.55, high = 1.2, turn = R() * Math.PI * 2): void => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    tri([x - s * wide, 0, z + c * wide], [x + s * wide, 0, z - c * wide], [x + c * reach, tall, z + s * reach], [c * 0.2, s * 0.2], low, high);
  };
  const leaf = (x: number, z: number, turn: number, long: number, wide: number, up: number, tip: number, low: number, high: number): void => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [mx, mz] = [x + c * long * 0.55, z + s * long * 0.55];
    const [a, b]: [P, P] = [[mx - s * wide, up, mz + c * wide], [mx + s * wide, up, mz - c * wide]];
    tri([x, 0.05, z], b, a, [c * 0.35, s * 0.35], low, high);
    tri(a, b, [x + c * long, tip, z + s * long], [c * 0.6, s * 0.6], low, high);
  };
  switch (shape) {
    case 'corn': // eight drilled rows
      for (let r = 0; r < 8; r++) {
        const count = far ? 5 : 20;
        for (let i = 0; i < count; i++) {
          const x = (i + R()) / count - 0.5;
          const z = (r + 0.5 + (R() - 0.5) * 0.3) / 8 - 0.5;
          blade(x, z, far ? 0.035 : 0.006 + R() * 0.004, 0.55 + R() * 0.45, 0.03 + R() * 0.05, 0.9, 1.6, far ? (R() < 0.5 ? 0 : Math.PI) + Math.PI / 2 + (R() - 0.5) : undefined);
        }
      }
      break;
    case 'rosette':
      for (let i = 0; i < 16; i++) {
        const [x, z] = [((i % 4) + 0.5 + (R() - 0.5) * 0.7) / 4 - 0.5, (Math.floor(i / 4) + 0.5 + (R() - 0.5) * 0.25) / 4 - 0.5];
        const leaves = far ? 3 : 6;
        const start = R() * 6;
        for (let k = 0; k < leaves; k++) {
          const turn = start + (k / leaves) * Math.PI * 2 + R() * 0.5;
          if (far) blade(x, z, 0.07, 0.5 + R() * 0.5, 0.1, 0.8, 1.35, turn);
          else leaf(x, z, turn, 0.11 + R() * 0.07, 0.03 + R() * 0.012, 0.5 + R() * 0.5, 0.3 + R() * 0.4, 0.75, 1.4);
        }
      }
      break;
    case 'stalks':
      for (let r = 0; r < 8; r++) {
        const count = far ? 5 : 13;
        for (let i = 0; i < count; i++) blade((i + R()) / count - 0.5, (r + 0.5 + (R() - 0.5) * 0.35) / 8 - 0.5, far ? 0.014 : 0.004, 0.45 + R() * 0.55, (R() - 0.5) * 0.05, 0.6, 1.15);
      }
      if (!far) for (let i = 0; i < 14; i++) blade(R() - 0.5, R() - 0.5, 0.004, 0.08 + R() * 0.12, 0.12 + R() * 0.12, 0.9, 1.1); // straw that lies about
      break;
    case 'stumps':
      for (const z of [-0.375, 0.375]) {
        for (let i = 0; i < 10; i++) {
          const x = ((i + 0.5 + (R() - 0.5) * 0.6) / 10 - 0.5) * 1.5;
          const [tall, wide, tip] = [0.6 + R() * 0.4, far ? 0.02 : 0.013, (R() - 0.5) * 0.08];
          for (const turn of far ? [R() * 3] : [0.4, 0.4 + Math.PI / 2]) {
            const [c, s] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
            const zz = z + (R() - 0.5) * 0.04;
            tri([x - c, 0, zz - s], [x + c, 0, zz + s], [x + tip + c * 0.8, tall, zz + s * 0.8], [s * 20, c * 20], 0.55, 1.05);
            tri([x - c, 0, zz - s], [x + tip + c * 0.8, tall, zz + s * 0.8], [x + tip - c * 0.8, tall, zz - s * 0.8], [s * 20, c * 20], 0.55, 1.05);
          }
        }
      }
      for (let i = 0; i < (far ? 8 : 22); i++) leaf((R() - 0.5) * 1.5, (R() - 0.5) * 1.5, R() * 6.28, 0.12 + R() * 0.16, far ? 0.03 : 0.016, 0.1 + R() * 0.08, 0.03, 0.75, 1.0); // leaves the chopper left
      break;
    case 'withered':
      for (let i = 0; i < (far ? 40 : 64); i++) {
        const [x, z, tall, turn] = [R() - 0.5, R() - 0.5, 0.45 + R() * 0.55, R() * 6.28];
        const lean = 0.08 + R() * 0.2;
        const tone = 0.7 + R() * 0.6;
        blade(x, z, far ? 0.016 : 0.006, tall, lean, 0.7 * tone, 1.25 * tone, turn);
        for (let k = 0; k < (far ? 0 : 2); k++) {
          const at = 0.35 + R() * 0.45;
          const [px, pz] = [x + Math.cos(turn) * lean * at, z + Math.sin(turn) * lean * at];
          const t = R() * 6.28;
          const long = 0.07 + R() * 0.08;
          tri([px, at * tall, pz], [px + Math.cos(t) * long - Math.sin(t) * 0.02, at * tall - 0.05, pz + Math.sin(t) * long + Math.cos(t) * 0.02], [px + Math.cos(t) * long, at * tall - 0.16, pz + Math.sin(t) * long], [Math.cos(t) * 0.4, Math.sin(t) * 0.4], 0.75 * tone, 1.15 * tone);
        }
      }
      break;
    case 'heads':
    case 'heads2':
    case 'heads3':
      for (const [x0, z0] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]] as const) {
        const [x, z, start, luck] = [x0 + (R() - 0.5) * 0.17, z0 + (R() - 0.5) * 0.07, R() * 6, R()];
        const size = 0.62 + R() * 0.62;
        const hue: P = [0.9 + R() * 0.22, 0.93 + R() * 0.16, 0.85 + R() * 0.28];
        if (luck < 0.1) continue; // did not come up
        const cut = luck < 0.24; // harvested: a stump among its leaves
        const leaves = far ? 4 : 9;
        for (let k = 0; k < leaves; k++) {
          // the outer leaves: broad and round, cupped around the head, their rims bent down to the earth; some are yellow
          const turn = start + (k / leaves) * Math.PI * 2 + (R() - 0.5) * 0.5;
          const [c, sn] = [Math.cos(turn), Math.sin(turn)];
          const [long, wide, up] = [(0.17 + R() * 0.07) * size, (far ? 0.12 : 0.075 + R() * 0.03) * size, (0.3 + R() * 0.3) * size];
          const old = R() < 0.12 ? ([1.35, 1.1, 0.7] as P) : hue;
          const at = (d: number, w: number, y: number): P => [x + c * d * long - sn * w * wide, y * up, z + sn * d * long + c * w * wide];
          const lean = (d: number, w: number): Lean => [c * d - sn * w, sn * d + c * w];
          const rib = at(0.68, 0, 0.92);
          const rim = [[0.2, 0, 0.3], [0.5, 0.8, 0.85], [0.84, 0.8, 0.6], [1, 0.1, 0.3], [0.86, -0.75, 0.55], [0.5, -0.85, 0.9]] as const;
          rim.forEach(([d, w, y], i) => {
            const [d2, w2, y2] = rim[(i + 1) % rim.length]!;
            tri(rib, at(d, w, y), at(d2, w2, y2), [lean(0.3, 0), lean(d * 0.6, w * 0.35), lean(d2 * 0.6, w2 * 0.35)], 0.75, 1.2, old);
          });
        }
        // the head: a leaning, uneven ball, lit as a round thing
        const sides = far ? 5 : 8;
        const [lx, lz] = [(R() - 0.5) * 0.07, (R() - 0.5) * 0.07];
        const uneven = Array.from({ length: sides }, () => 0.86 + R() * 0.28);
        const rings = cut ? ([[0.025, 0], [0.022, 0.3]] as const) : far ? ([[0.095, 0.15], [0.09, 0.62]] as const) : ([[0.075, 0.12], [0.118, 0.42], [0.08, 0.78]] as const);
        const tall = 0.8 * size + 0.2;
        const pale: P = cut ? [1.9, 1.5, 1.5] : [hue[0] * 1.15, hue[1] * 1.08, hue[2] * 1.05];
        const spot = (k: number, i: number): P => {
          const [t, [rad, y]] = [((k % sides) / sides) * Math.PI * 2 + start, rings[i]!];
          const w = rad * size * uneven[k % sides]!;
          return [x + lx * y + Math.cos(t) * w, y * tall, z + lz * y + Math.sin(t) * w];
        };
        const out = (k: number, i: number): readonly [number, number] => {
          const t = ((k % sides) / sides) * Math.PI * 2 + start;
          const flat = i === rings.length - 1 ? 0.45 : 1.3;
          return [Math.cos(t) * flat, Math.sin(t) * flat];
        };
        for (let k = 0; k < sides; k++) {
          for (let i = 0; i + 1 < rings.length; i++) {
            tri(spot(k, i), spot(k + 1, i), spot(k + 1, i + 1), [out(k, i), out(k + 1, i), out(k + 1, i + 1)], 0.6, 1.3, pale);
            tri(spot(k, i), spot(k + 1, i + 1), spot(k, i + 1), [out(k, i), out(k + 1, i + 1), out(k, i + 1)], 0.6, 1.3, pale);
          }
          const last = rings.length - 1;
          tri(spot(k, last), spot(k + 1, last), [x + lx, (cut ? 0.3 : 0.95) * tall, z + lz], [out(k, last), out(k + 1, last), [0, 0]], 0.6, 1.3, pale);
        }
      }
      break;
  }
  return { position, normal, color };
}

/** Numbers per patch: place 3, height; direction 2, of them the length = 1; colour 3. */
const NUMBERS = 9;

/** Single thin blades: they leave no depth behind, or the shade in corners (look.ts) turns them into black specks. */
const THIN: ReadonlySet<Shape> = new Set(['corn', 'rosette', 'stalks']);

function cropMaterial(thin: boolean): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true, depthWrite: !thin });
  m.name = 'crops';
  m.onBeforeCompile = (s) => {
    s.uniforms.uWinter = lawn; // as the ground has it
    s.uniforms.uCropReach = { value: new THREE.Vector2(CROPS.reach * 0.74, CROPS.reach) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aAt; attribute vec2 aWay; attribute vec3 aTint; uniform vec2 uCropReach; varying vec3 vCrop;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( normal.x * aWay.x - normal.z * aWay.y, normal.y, normal.x * aWay.y + normal.z * aWay.x );')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = aAt.xyz + vec3( position.x * aWay.x - position.z * aWay.y, position.y * aAt.w * ( 1.0 - smoothstep( uCropReach.x, uCropReach.y, distance( aAt.xyz, cameraPosition ) ) ), position.x * aWay.y + position.z * aWay.x );
        vCrop = aTint;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCrop; uniform float uWinter;\n${WINTER_GREEN}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = winterGreen( diffuseColor.rgb * vCrop, uWinter );')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
  };
  return m;
}

interface List {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  attributes: [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
  triangles: number;
  n: number;
}

/** Patches of one cell, by shape. */
type Cell = (number[] | undefined)[];

export class Crops extends THREE.Group {
  drawn = { patches: 0, triangles: 0 };
  private lists: [List, List][];
  private cells = new Map<number, Cell>();
  private last = new THREE.Vector3(1e9, 0, 0);
  private lastWay = new THREE.Vector3();
  private waiting = false;
  private way = new THREE.Vector3();

  constructor(private groundAt: GroundAt) {
    super();
    this.name = 'crops';
    const [thin, thick] = [cropMaterial(true), cropMaterial(false)]; // one program: they differ in no line of it
    this.lists = SHAPES.map((shape) => {
      const material = THIN.has(shape) ? thin : thick;
      return [this.list(shape, false, material), this.list(shape, true, material)];
    });
    onTrodden(() => this.forget());
  }

  private list(shape: Shape, far: boolean, material: THREE.Material): List {
    const g = new THREE.InstancedBufferGeometry();
    const { position, normal, color } = patchShape(shape, far);
    for (const [name, v] of [['position', position], ['normal', normal], ['color', color]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, 3));
    const room = far ? CROPS.most : 700;
    const attributes = [4, 2, 3].map((size, i) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * size), size).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(['aAt', 'aWay', 'aTint'][i]!, a);
      return a;
    }) as List['attributes'];
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    if (!material.depthWrite) mesh.renderOrder = 5; // after all that is solid
    mesh.userData.shadow = 'receive';
    this.add(mesh); // drawn with none in it: so the program is there before the first field comes
    return { mesh, attributes, triangles: position.length / 9, n: 0 };
  }

  /** Fields came or went, or somebody pitched his tent on one. */
  forget(): void {
    this.cells.clear();
    this.last.set(1e9, 0, 0);
  }

  /** The patches whose middle lies in a cell; null = the ground is not known yet. */
  private lay(cx: number, cz: number): Cell | null {
    const S = CROPS.cell;
    const [x0, z0] = [cx * S, cz * S];
    const out: Cell = [];
    const here = new Set<Field>();
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const f = fieldAt(x0 + (i / 4) * S, z0 + (j / 4) * S);
      if (f) here.add(f.field);
    }
    for (const f of here) {
      const kind = KINDS[f.kind]!;
      const stand = STANDS[kind];
      if (!stand) continue;
      const { size, tall } = stand;
      const { leaf, tracks } = FIELD_LOOK[kind];
      const tone = toneOf(f);
      const shape = SHAPES.indexOf(SHAPE[kind]!);
      const thick = grows(kind) ? growthOf(f.seed) : 1;
      const [mu, mv] = [(x0 + S / 2) * f.ux + (z0 + S / 2) * f.uz, across(f, x0 + S / 2, z0 + S / 2)];
      const r = (S / 2) * (Math.abs(f.ux) + Math.abs(f.uz));
      for (let b = Math.floor((mv - r) / size); b <= Math.floor((mv + r) / size); b++) {
        const v = (b + 0.5) * size;
        if (tracks && toTrack(v) < size / 2 - 0.01) continue;
        for (let a = Math.floor((mu - r) / size); a <= Math.floor((mu + r) / size); a++) {
          const u = (a + 0.5) * size;
          const [x, z] = [u * f.ux - v * f.uz, u * f.uz + v * f.ux];
          if (x < x0 || z < z0 || x >= x0 + S || z >= z0 + S) continue;
          const at = fieldAt(x, z);
          if (!at || at.field !== f || at.edge < MARGIN + size * 0.25 || isTrodden(x, z)) continue;
          const y = this.groundAt(x, z);
          if (y === null) return null;
          const dice = hash(a * 31 + b, Math.floor(f.seed * 1e6));
          if (dice < (kind === 'greens' ? 0.03 : 0.02 + 0.22 * (1 - thick))) continue; // a gap now and then, more where it was sown late
          const list = (out[shape + (kind === 'greens' ? Math.floor((dice * 911.7) % 3) : 0)] ??= []);
          const [flip, light] = [(a + b) & 1 ? -1 : 1, 0.86 + ((dice * 17.3) % 1) * 0.28];
          list.push(x, y - 0.008, z, tall * (0.65 + 0.4 * thick) * (0.8 + ((dice * 53.7) % 1) * 0.4), f.ux * flip, f.uz * flip, leaf[0] * tone[0] * light, leaf[1] * tone[1] * light, leaf[2] * tone[2] * light);
        }
      }
    }
    return out;
  }

  /** Once per picture; does its work only after the camera moved or turned. */
  update(camera: THREE.PerspectiveCamera, share = 1): void {
    const p = camera.position;
    const way = camera.getWorldDirection(this.way);
    const gone = p.distanceTo(this.last);
    if (!this.waiting && gone < 0.8 && way.dot(this.lastWay) > 0.994) return;
    const t0 = performance.now();
    const budget = gone > 25 ? Infinity : CROPS.layMs; // after a jump all at once
    const S = CROPS.cell;
    this.waiting = false;
    this.last.copy(p);
    this.lastWay.copy(way);
    for (const [a, b] of this.lists) a.n = b.n = 0;
    const up = Math.max(0, p.y - (this.groundAt(p.x, p.z) ?? p.y) - 1.8);
    if (up < CEILING) {
      const reach = CROPS.reach;
      const flat = Math.hypot(way.x, way.z);
      const [fx, fz] = flat > 0.01 ? [way.x / flat, way.z / flat] : [0, 0];
      const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.12;
      const all = Math.abs(way.y) > 0.7;
      const cos = Math.cos(half);
      const r = Math.ceil(reach / S);
      const [cx, cz] = [Math.floor(p.x / S), Math.floor(p.z / S)];
      for (let ring = 0; ring <= r; ring++) {
        for (let i = -ring; i <= ring; i++) {
          for (let j = -ring; j <= ring; j += Math.abs(i) === ring ? 1 : Math.max(1, 2 * ring)) {
            const [mx, mz] = [(cx + i + 0.5) * S - p.x, (cz + j + 0.5) * S - p.z];
            const d = Math.hypot(mx, mz);
            if (d > reach + S * 0.71) continue;
            // the corner of the cell nearest to the view: beside it nothing is seen
            if (!all && d > S && (mx * fx + mz * fz) / d < cos && Math.abs(mx * fz - mz * fx) * cos - (mx * fx + mz * fz) * Math.sin(half) > S * 0.71) continue;
            const key = (cx + i + 1e5) * 262144 + cz + j + 1e5;
            let c = this.cells.get(key);
            if (!c) {
              if (performance.now() - t0 > budget) {
                this.waiting = true;
                continue;
              }
              const made = this.lay(cx + i, cz + j);
              if (!made) continue;
              this.cells.set(key, (c = made));
              if (this.cells.size > CELLS) this.cells.delete(this.cells.keys().next().value!);
            }
            this.put(c, p, up, share);
          }
        }
      }
    }
    this.drawn = { patches: 0, triangles: 0 };
    this.lists.forEach((pair, i) => {
      pair.forEach((l, far) => {
        l.mesh.geometry.instanceCount = l.n;
        l.mesh.visible = l.n > 0 || (i === 0 && far === 1);
        this.drawn.patches += l.n;
        this.drawn.triangles += l.n * l.triangles;
        if (!l.n) return;
        for (const a of l.attributes) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, l.n * a.itemSize);
          a.needsUpdate = true;
        }
      });
    });
  }

  private put(c: Cell, p: THREE.Vector3, up: number, share: number): void {
    c.forEach((list, shape) => {
      if (!list) return;
      const [near, far] = this.lists[shape]!;
      for (let o = 0; o < list.length; o += NUMBERS) {
        const d = Math.hypot(list[o]! - p.x, list[o + 2]! - p.z, up);
        if (d > CROPS.reach) continue;
        if (share < 1 && d > CROPS.near && hash(o, shape) > share) continue;
        const room = near.attributes[0].count;
        const l = d < CROPS.near && near.n < room ? near : far;
        if (l.n >= l.attributes[0].count) continue;
        const [at, way, tint] = l.attributes;
        const n = l.n++;
        at.setXYZW(n, list[o]!, list[o + 1]!, list[o + 2]!, list[o + 3]!);
        way.setXY(n, list[o + 4]!, list[o + 5]!);
        tint.setXYZ(n, list[o + 6]!, list[o + 7]!, list[o + 8]!);
      }
    });
  }
}
