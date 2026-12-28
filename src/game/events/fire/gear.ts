// What stands round the fire while one plays: the hoses of the job, the standpipe on the hydrant, the tape and the onlookers behind it.
// The onlookers are plain meshes, one for each line of tape: they stand still and cost two draw calls.
import * as THREE from 'three';
import type { FigureLibrary } from '../../../people/library';
import { MAT, Sketch, type V3 } from '../../../vehicles/sketch';
import { bake } from '../concert/bake';
import { reach, type Spot3 } from '../concert/limbs';
import { firePlace } from './place';

export type At = readonly [number, number];
export type Ground = (x: number, z: number) => number;
export type Rgb = readonly [number, number, number];

/** The same places on every run. */
export function dice(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Heading at `from` that looks at `to`. */
export const look = (from: At, to: At): number => Math.atan2(-(to[0] - from[0]), -(to[1] - from[1]));

/** Says so when an arm is nearly straight and lifted more than 40 degrees from hanging down. */
function stretched(root: THREE.Object3D, hand: 'L' | 'R'): string | null {
  root.updateWorldMatrix(true, true);
  const [a, b, c] = ['UpperArm', 'Forearm', 'Hand'].map((n) => {
    const joint = root.getObjectByName(`${hand}_${n}`);
    return joint ? new THREE.Vector3().setFromMatrixPosition(joint.matrixWorld) : null;
  });
  if (!a || !b || !c) return 'joints not found';
  const bend = (b.clone().sub(a).angleTo(c.clone().sub(b)) * 180) / Math.PI;
  const lift = (c.clone().sub(a).angleTo(new THREE.Vector3(0, -1, 0)) * 180) / Math.PI;
  return bend < 45 && lift > 40 ? `bend ${bend.toFixed(0)} lift ${lift.toFixed(0)}` : null;
}

/** Many bodies in one mesh. */
export class Heap {
  private at: number[] = [];
  private normal: number[] = [];
  private colour: number[] = [];
  private index: number[] = [];

  add(g: { position: ArrayLike<number>; normal: ArrayLike<number>; index: ArrayLike<number> | null }, m: THREE.Matrix4, colour: (i: number) => Rgb): void {
    const first = this.at.length / 3;
    const [v, turn] = [new THREE.Vector3(), new THREE.Matrix3().getNormalMatrix(m)];
    const n = g.position.length / 3;
    for (let i = 0; i < n; i++) {
      v.fromArray(g.position as number[], i * 3).applyMatrix4(m);
      this.at.push(v.x, v.y, v.z);
      v.fromArray(g.normal as number[], i * 3).applyMatrix3(turn).normalize();
      this.normal.push(v.x, v.y, v.z);
      this.colour.push(...colour(i));
    }
    if (g.index) for (let i = 0; i < g.index.length; i++) this.index.push(first + g.index[i]!);
    else for (let i = 0; i < n; i++) this.index.push(first + i);
  }

  shape(g: THREE.BufferGeometry, m: THREE.Matrix4, colour: Rgb): void {
    this.add({ position: g.getAttribute('position').array, normal: g.getAttribute('normal').array, index: g.index?.array ?? null }, m, () => colour);
    g.dispose();
  }

  mesh(name: string, roughness: number): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colour, 3));
    g.setIndex(this.index);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness }));
    mesh.name = name;
    mesh.userData.shadow = 'both';
    return mesh;
  }
}

export interface Pose {
  hands: readonly [Spot3, Spot3];
  holds?: 'phone' | 'radio' | 'camera';
}
/** The onlookers are a crowd: none of them lifts a stretched arm. The crews at work reach and point as they need. */
export const POSES = (): Record<string, Pose> => ({ DOWN, HIPS, PHONE, CAMERA, MOUTH, FOLDED });
export const DOWN: Pose = { hands: [[-0.26, 0.86, -0.08], [0.26, 0.86, -0.08]] };
const HIPS: Pose = { hands: [[-0.2, 1.02, -0.06], [0.2, 1.02, -0.06]] };
const PHONE: Pose = { hands: [[-0.05, 1.5, -0.27], [0.05, 1.5, -0.27]], holds: 'phone' };
const CAMERA: Pose = { hands: [[-0.08, 1.58, -0.2], [0.09, 1.58, -0.2]], holds: 'camera' };
const MOUTH: Pose = { hands: [[-0.24, 0.95, -0.12], [0.05, 1.52, -0.13]] };
export const FOLDED: Pose = { hands: [[0.06, 1.18, -0.22], [-0.06, 1.23, -0.24]] };

export const elbow = (side: number, hand: Spot3): Spot3 => (hand[1] > 1.4 ? [side * 0.8, -0.5, 0.1] : [side * 0.7, -0.4, 0.8]);

const ONLOOKERS = ['man_jacket', 'woman_leather', 'man_argyle', 'woman_pink', 'woman_senior', 'man_senior', 'woman_dress', 'teen_mo_summer', 'teen_kira_summer', 'man_red', 'woman_blazer', 'man_office', 'woman_headscarf', 'teen_schulle_summer', 'woman_skirt', 'man_vest', 'teen_juno_summer', 'woman_cardigan'] as const;
/** What they do. */
const WATCHES = [PHONE, DOWN, MOUTH, FOLDED, HIPS, DOWN, CAMERA, FOLDED, MOUTH, DOWN] as const;

/** What somebody has in his hands. */
export function holding(heap: Heap, m: THREE.Matrix4, pose: Pose): void {
  if (!pose.holds) return;
  const [l, r] = pose.hands;
  const mid: Spot3 = pose.holds === 'radio' ? r : [(l[0] + r[0]) / 2, l[1] + 0.05, l[2] - 0.03];
  const box: Spot3 = pose.holds === 'phone' ? [0.05, 0.1, 0.02] : pose.holds === 'radio' ? [0.055, 0.17, 0.04] : [0.13, 0.08, 0.06];
  heap.shape(new THREE.BoxGeometry(...box), m.clone().multiply(new THREE.Matrix4().makeTranslation(...mid)), [0.02, 0.02, 0.022]);
  // the small bright picture of a phone of the time, on the side of its owner
  if (pose.holds === 'phone') heap.shape(new THREE.BoxGeometry(0.036, 0.034, 0.003), m.clone().multiply(new THREE.Matrix4().makeTranslation(mid[0], mid[1] + 0.022, mid[2] + 0.012)), [1.6, 1.9, 2.4]);
}

export interface Hose {
  way: readonly At[];
  r: number;
  colour: Rgb;
}
/** From the hydrant into the pump, on to the distributor, to the ladder. */
const LINES: readonly Hose[] = [
  { way: [[-6378.6, -6890.2], [-6376.5, -6893.4], [-6372.8, -6892.2], [-6370.0, -6895.6], [-6366.9, -6894.6]], r: 0.05, colour: [0.42, 0.4, 0.34] },
  { way: [[-6366.4, -6891.6], [-6368.4, -6888.2], [-6367.2, -6885.6], [-6369.6, -6883.4], [-6370.7, -6882.6]], r: 0.05, colour: [0.42, 0.4, 0.34] },
  { way: [[-6371.0, -6881.8], [-6372.8, -6879.2], [-6371.6, -6875.0], [-6373.0, -6870.4], [-6371.6, -6866.4], [-6369.2, -6866.6]], r: 0.05, colour: [0.42, 0.4, 0.34] },
];

export function hoses(list: readonly Hose[], ground: Ground): THREE.Mesh {
  const heap = new Heap();
  for (const { way, r, colour } of list) {
    const rough = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const n = Math.ceil(rough.getLength() / 0.35);
    const lies = rough.getSpacedPoints(n).map((p) => p.setY(ground(p.x, p.z) + r * 0.85));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lies), n * 3, r, 9);
    heap.shape(g, new THREE.Matrix4(), colour);
    // the couplings, every few metres and at the ends
    const curve = new THREE.CatmullRomCurve3(lies);
    for (const t of [0.004, 0.5, 0.996]) {
      const [p, d] = [curve.getPointAt(t), curve.getTangentAt(t)];
      const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), new THREE.Vector3(1, 1, 1));
      heap.shape(new THREE.CylinderGeometry(r * 1.6, r * 1.6, 0.16, 14), m, [0.42, 0.43, 0.44]);
    }
  }
  return heap.mesh('hoses', 0.75);
}

function tape(ground: Ground): THREE.Group {
  const s = new Sketch();
  for (const line of firePlace.tape) {
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [a, b] = [[line[i]!, line[i + 1]!], [line[i + 2]!, line[i + 3]!]] as [At, At];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const posts = Math.max(1, Math.round(long / 3.2));
      const at = (t: number): V3 => {
        const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const between = (t * posts) % 1;
        return [x, ground(x, z) + 1.02 - 0.32 * between * (1 - between), z];
      };
      for (let k = 0; k <= posts; k++) {
        const [x, y, z] = at(k / posts);
        s.tube(MAT.dullSteel, [x, y - 1.02, z], [x, y + 0.05, z], 0.018).tube(MAT.black, [x, y - 1.02, z], [x, y - 0.98, z], 0.16, 16);
      }
      const bits = Math.ceil(long / 0.22);
      for (let k = 0; k < bits; k++) {
        const [p, q] = [at(k / bits), at((k + 1) / bits)];
        s.box(k % 2 ? MAT.white : MAT.red, [Math.hypot(q[0] - p[0], q[2] - p[2]) + 0.004, 0.075, 0.003], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [0.12 * Math.sin(k * 0.6), Math.atan2(-(q[2] - p[2]), q[0] - p[0]), 0]);
      }
    }
  }
  return s.build('tape');
}

/** The standpipe that goes onto the hydrant under the pavement. */
function standpipe(ground: Ground): THREE.Group {
  const s = new Sketch();
  const on = (x: number, z: number, y = 0): V3 => [x, ground(x, z) + y, z];
  const { x: hx, z: hz } = firePlace.hydrants[0]!;
  s.tube(MAT.red, on(hx, hz), on(hx, hz, 0.95), 0.045, 12).box(MAT.red, [0.42, 0.1, 0.1], on(hx, hz, 0.92), undefined, 0.03).tube(MAT.steel, on(hx, hz, 0.95), on(hx, hz, 1.12), 0.025, 10).box(MAT.steel, [0.34, 0.03, 0.03], on(hx, hz, 1.12));
  return s.build('standpipe');
}

export class Gear {
  readonly group = new THREE.Group();
  /** Hoses and distributor: there once the player has put them on. */
  private readonly lines: THREE.Object3D;
  /** Onlookers left out because an arm came out stretched and lifted, measured on the finished figures. */
  readonly stiff: string[] = [];
  people = 0;
  private readonly next = dice(77);
  private gone = false;

  constructor(private readonly library: FigureLibrary, private readonly ground: Ground) {
    this.group.name = 'fire gear';
    this.lines = hoses(LINES, ground);
    this.lines.visible = false;
    this.group.add(this.lines, standpipe(ground), tape(ground));
    this.folk().catch((err: unknown) => console.error('church fire: no onlookers', err));
  }

  hoses(on: boolean): void {
    this.lines.visible = on;
  }

  private async folk(): Promise<void> {
    let n = 0;
    for (const line of firePlace.tape) {
      const folk = new Heap();
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [ax, az, bx, bz] = line.slice(i, i + 4) as [number, number, number, number];
        const long = Math.hypot(bx - ax, bz - az);
        // the side away from the church
        const side: At = [(bz - az) / long, -(bx - ax) / long];
        const away = side[0] * (firePlace.church.x - ax) + side[1] * (firePlace.church.z - az) > 0 ? -1 : 1;
        for (let row = 0; row < 2; row++) {
          for (let d = 0.4 + row * 0.35; d < long; d += 0.75 + this.next() * (row ? 1.3 : 0.8)) {
            const off = (0.45 + row * 0.75 + this.next() * 0.3) * away;
            const at: At = [ax + ((bx - ax) * d) / long + side[0] * off, az + ((bz - az) * d) / long + side[1] * off];
            const talks = this.next() < 0.16 ? (this.next() - 0.5) * 2.4 : (this.next() - 0.5) * 0.5;
            await this.person(folk, ONLOOKERS[(n * 7 + row) % ONLOOKERS.length]!, at, look(at, [firePlace.church.x - 8, firePlace.church.z]) + talks, WATCHES[Math.floor(this.next() * WATCHES.length)]!, n * 0.37, 0.94 + this.next() * 0.12);
            if (this.gone) return;
            n++;
          }
        }
      }
      this.group.add(folk.mesh('onlookers', 0.85));
    }
  }

  private async person(heap: Heap, id: string, at: At, heading: number, pose: Pose, moment: number, size: number): Promise<void> {
    let stiff = false;
    const b = await bake(this.library, id, 'far', 'idle', moment, (root) => pose.hands.forEach((hand, i) => {
      const side = i ? 'R' : 'L';
      reach(root, side, hand, elbow(i ? 1 : -1, hand));
      const why = stretched(root, side);
      if (why) stiff = this.stiff.push(`${id} ${side} ${why}`) > 0;
    }));
    if (!b || stiff) return;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(at[0], this.ground(at[0], at[1]), at[1]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading), new THREE.Vector3(size, size, size));
    heap.add(b, m, (i) => [b.colour[i * 3]!, b.colour[i * 3 + 1]!, b.colour[i * 3 + 2]!]);
    holding(heap, m, pose);
    this.people++;
  }

  /** Everything goes, the figures too that are not finished yet. */
  dispose(): void {
    this.gone = true;
    this.group.removeFromParent();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}
