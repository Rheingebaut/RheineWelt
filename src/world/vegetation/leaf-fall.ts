// Autumn on the ground and in the air: dropped leaves under the trees round the camera, in the colours of their tree, and a few
// that come down just now. How many: `fallen` in ../season.ts. Drawn with the litter's own material, so there is no new program;
// the lists have a fixed length.
import * as THREE from 'three';
import { fallenColour, hangOf, turnOf } from '../autumn';
import { fallen, leaf } from '../season';
import { vegetationUniforms, type Part } from './foliage';
import type { Forest, TreePlacement } from './forest';
import { SURFACE } from './ground-info';

/** Metres round the camera with leaves on the ground, and copies per kind that fit in the lists. */
const REACH = 30;
const ROOM = 3200;
/** Patches of leaves under a square metre of crown, and at most under one tree. */
const PER_AREA = 2.6;
const MOST = 200;
/** In the air at once, and how far away, metres. */
const AIR = 70;
const AIR_REACH = 18;
/** Milliseconds a picture may spend on trees that are new. */
const BUDGET = 1;
const HARD = new Set([1, 2, 3]); // asphalt, paved, gravel (surfaces.ts, SURFACE_CLASSES)

export interface LeafGround {
  heightAt(x: number, z: number): number;
  surfaceAt(x: number, z: number): number;
  known?(x: number, z: number): boolean;
}
interface Patch {
  x: number;
  z: number;
  m: THREE.Matrix4;
  kind: 0 | 1;
  /** It lies there as soon as so many have fallen. */
  from: number;
  tone: number;
}

/** Always the same row of numbers for the same tree. */
const numbers = (x: number, z: number): (() => number) => {
  let a = (Math.imul(Math.round(x * 10), 40503) ^ Math.imul(Math.round(z * 10), 9176741)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const UP = new THREE.Vector3(0, 1, 0);

/** Where the leaves of one tree lie: thickest round the trunk, thinner on paving, on a carriageway mostly along the kerb. */
export function patchesUnder(tree: Pick<TreePlacement, 'x' | 'z'>, crown: number, ground: LeafGround): Patch[] {
  const R = numbers(tree.x, tree.z);
  const out: Patch[] = [];
  const reach = crown * 1.35;
  const turn = new THREE.Quaternion();
  const lean = new THREE.Quaternion();
  for (let i = Math.min(MOST, Math.round(Math.PI * crown * crown * PER_AREA)); i > 0; i--) {
    const [r, a] = [reach * R() ** 0.65, R() * 6.283];
    const [x, z] = [tree.x + Math.cos(a) * r, tree.z + Math.sin(a) * r];
    const [dice, size, spin, tone, from] = [R(), 0.6 + 0.65 * R(), R() * 6.283, 0.8 + 0.4 * R(), R()];
    const y = ground.heightAt(x, z);
    const [ex, ez] = [ground.heightAt(x + 0.45, z) - ground.heightAt(x - 0.45, z), ground.heightAt(x, z + 0.45) - ground.heightAt(x, z - 0.45)];
    // a step of a hand's height beside it: the kerb, where wind and rain heap them
    const kerb = Math.max(Math.abs(ex), Math.abs(ez));
    if (kerb > 0.4) continue;
    const atKerb = kerb > 0.06;
    const surface = ground.surfaceAt(x, z);
    const soft = surface === SURFACE.lawn || surface === SURFACE.meadow || surface === SURFACE.forest || surface === 7;
    if (!soft && !(HARD.has(surface) && dice < (atKerb ? 1 : surface === 1 ? 0.25 : 0.9))) continue;
    lean.setFromUnitVectors(UP, new THREE.Vector3(atKerb ? 0 : -ex / 0.9, 1, atKerb ? 0 : -ez / 0.9).normalize());
    const s = size * (soft ? 1.1 : 1);
    // on the blades (grass.ts: 5 to 11 cm on a lawn), not under them
    const lift = surface === SURFACE.lawn ? 0.045 + 0.03 * dice : surface === SURFACE.meadow ? 0.07 + 0.05 * dice : 0.008;
    out.push({ x, z, from: 0.05 + 0.9 * from, tone, kind: R() < 0.5 ? 0 : 1, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y + lift, z), lean.clone().multiply(turn.setFromAxisAngle(UP, spin)), new THREE.Vector3(s, 1, s)) });
  }
  return out;
}

/** One leaf cut out of the litter's picture, folded a little along its rib. */
function oneLeaf(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const [u0, u1, v0, v1] = [0.318, 0.366, 0.425, 0.457];
  const put = (name: string, size: number, of: number[]): unknown => g.setAttribute(name, new THREE.Float32BufferAttribute(of, size));
  put('position', 3, [-0.5, 0.1, -0.28, 0.5, 0.1, -0.28, -0.5, 0, 0, 0.5, 0, 0, -0.5, 0.1, 0.28, 0.5, 0.1, 0.28]);
  put('normal', 3, Array(6).fill([0, 1, 0]).flat());
  put('color', 3, Array(18).fill(1));
  put('_wind', 3, Array(18).fill(0));
  put('uv', 2, [u0, v0, u1, v0, u0, (v0 + v1) / 2, u1, (v0 + v1) / 2, u0, v1, u1, v1]);
  return g.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
}

interface Falling {
  x: number;
  y: number;
  z: number;
  floor: number;
  speed: number;
  phase: number;
  size: number;
  /** Seconds it still lies there. */
  rest: number;
}

export class LeafFall extends THREE.Group {
  private lists: { mesh: THREE.InstancedMesh; tree: THREE.InstancedBufferAttribute }[];
  private air: { mesh: THREE.InstancedMesh; tree: THREE.InstancedBufferAttribute };
  private leaves: Falling[] = [];
  private known = new WeakMap<TreePlacement, Patch[]>();
  private near: ReturnType<Forest['treesNear']> = [];
  private last = new THREE.Vector3(1e9, 0, 0);
  private lay = -1;
  private waiting = false;
  /** The trees it was laid out for: they come later than the camera when one starts or is set down somewhere. */
  private changes = -1;
  private then = 0;
  drawn = { lying: 0, falling: 0 };

  constructor(litter: readonly [Part, Part], private forest: Pick<Forest, 'treesNear' | 'changes'>, private ground: LeafGround) {
    super();
    this.name = 'leaf fall';
    const list = (g: THREE.BufferGeometry, material: THREE.Material, n: number): LeafFall['air'] => {
      const tree = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      g.setAttribute('aTree', tree);
      const mesh = new THREE.InstancedMesh(g, material, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.userData.shadow = 'receive';
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.count = 0;
      this.add(mesh);
      return { mesh, tree };
    };
    this.lists = litter.map((p) => list(p.geometry.clone(), p.material, ROOM));
    this.air = list(oneLeaf(), litter[0].material, AIR);
  }

  /** Once per picture; true if the ground was laid out anew. */
  update(eye: THREE.Vector3): boolean {
    this.fly(eye);
    if (fallen.lie <= 0) {
      if (this.lay > 0) for (const l of this.lists) l.mesh.visible = false;
      this.lay = 0;
      this.drawn.lying = 0;
      return false;
    }
    if (!this.waiting && this.lay === fallen.lie && eye.distanceTo(this.last) < 2 && this.changes === this.forest.changes) return false;
    this.changes = this.forest.changes;
    this.lay = fallen.lie;
    this.last.copy(eye);
    this.waiting = false;
    this.near = this.forest.treesNear(eye.x, eye.z, REACH + 8);
    const from = performance.now();
    const n = [0, 0];
    const small = new THREE.Matrix4();
    const size = new THREE.Vector3();
    const up = Math.max(0, eye.y - this.ground.heightAt(eye.x, eye.z) - 2);
    for (const { tree, crown, code } of this.near) {
      let patches = this.known.get(tree);
      if (!patches) {
        const reach = crown * 1.35;
        if ((this.ground.known && ![-reach, reach].every((o) => this.ground.known!(tree.x + o, tree.z + o) && this.ground.known!(tree.x + o, tree.z - o))) || performance.now() - from > BUDGET) {
          this.waiting = true;
          continue;
        }
        this.known.set(tree, (patches = patchesUnder(tree, crown, this.ground)));
      }
      // what still hangs does not lie there
      const lies = fallen.lie * Math.min(1, 0.15 + 1.2 * (1 - hangOf(code, leaf.value[0])) + 0.85 * turnOf(code, leaf.value[0]));
      const [r, g, b] = fallenColour(code, fallen.fresh);
      for (const p of patches) {
        if (p.from > lies) continue;
        const f = Math.min(1, (REACH - Math.hypot(p.x - eye.x, p.z - eye.z, up)) / 6);
        const k = p.kind;
        if (f <= 0 || n[k]! >= ROOM) continue;
        const l = this.lists[k]!;
        l.mesh.setMatrixAt(n[k]!, small.copy(p.m).scale(size.set(f, 1, f)));
        l.tree.setXYZW(n[k]!++, r * p.tone, g * p.tone, b * p.tone, 1);
      }
    }
    this.lists.forEach((l, k) => show(l, n[k]!));
    this.drawn.lying = n[0]! + n[1]!;
    return true;
  }

  private fly(eye: THREE.Vector3): void {
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, now - this.then);
    this.then = now;
    const want = Math.round(AIR * fallen.air);
    if (!want) {
      this.leaves.length = 0;
      this.air.mesh.visible = false;
      this.drawn.falling = 0;
      return;
    }
    const wind = vegetationUniforms.uWind.value;
    while (this.leaves.length > want) this.leaves.pop();
    for (let i = 0; i < want; i++) {
      let l = this.leaves[i];
      if (!l || l.rest < 0 || Math.hypot(l.x - eye.x, l.z - eye.z) > AIR_REACH + 8) {
        const next = this.drop(eye, !l, i);
        if (!next) {
          this.leaves.length = i; // no tree near that loses any
          break;
        }
        l = this.leaves[i] = next;
      }
      const t = now + l.phase;
      if (l.y > l.floor) {
        // it swings to and fro, and is slowest where it turns
        l.x += (wind.x * 0.7 + Math.sin(t * 2.1) * 0.7) * dt;
        l.z += (wind.z * 0.7 + Math.cos(t * 1.7) * 0.7) * dt;
        l.y = Math.max(l.floor, l.y - l.speed * (0.65 + 0.35 * Math.abs(Math.cos(t * 2.1))) * dt);
      } else l.rest -= dt;
      const lies = l.y <= l.floor;
      turned.setFromEuler(angle.set(lies ? 0 : Math.sin(t * 2.1) * 0.9, l.phase + (lies ? 0 : t * 0.8), lies ? 0 : Math.cos(t * 1.7) * 0.9));
      this.air.mesh.setMatrixAt(i, place.compose(at.set(l.x, l.y + 0.02, l.z), turned, wide.setScalar(l.size)));
    }
    show(this.air, this.leaves.length);
    this.drawn.falling = this.leaves.length;
  }

  /** A new one under a crown that is losing its leaves; the first ones are on their way already. */
  private drop(eye: THREE.Vector3, first: boolean, i: number): Falling | undefined {
    const from = this.near.filter(({ tree, code }) => Math.hypot(tree.x - eye.x, tree.z - eye.z) < AIR_REACH && turnOf(code, leaf.value[0]) > 0.45);
    const one = from[Math.floor(Math.random() * from.length)];
    if (!one) return undefined;
    const [r, a] = [one.crown * Math.sqrt(Math.random()), Math.random() * 6.283];
    const [x, z] = [one.tree.x + Math.cos(a) * r, one.tree.z + Math.sin(a) * r];
    const floor = this.ground.heightAt(x, z);
    const c = fallenColour(one.code, 1);
    this.air.tree.setXYZW(i, c[0], c[1], c[2], 1);
    return { x, z, floor, y: floor + (first ? 0.3 : 3) + Math.random() * 4, speed: 0.7 + Math.random() * 0.6, phase: Math.random() * 6.283, size: 0.09 + Math.random() * 0.05, rest: 1 + Math.random() * 4 };
  }
}
const [turned, angle, place, at, wide] = [new THREE.Quaternion(), new THREE.Euler(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3()];

function show(l: { mesh: THREE.InstancedMesh; tree: THREE.InstancedBufferAttribute }, n: number): void {
  l.mesh.count = n;
  l.mesh.visible = n > 0;
  if (!n) return;
  for (const a of [l.mesh.instanceMatrix, l.tree]) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, n * a.itemSize);
    a.needsUpdate = true;
  }
}
