// The room of the cab: walls with the panes of the body outside, floor, ceiling, the wall to the passengers, sign housing,
// blinds, seat. One mesh; its shapes are seen from inside only.
import * as THREE from 'three';
import { rgb, Shape, type Rgb } from '../../../world/market/shape';
import { PICTURE } from '../../../world/stations/look';
import { noseAt, onFront, type CabPlan, type Hole } from './plan';

type P = [number, number, number];
const BLACK = rgb(0x17191b);
const FLOOR = rgb(0x36393b);
const STEEL = rgb(0x9a9ea2);
const BLIND = rgb(0x4d5558);
const CLOTH = rgb(0x26344d);
const LAMP = rgb(0xfff4dc);
export const COLOURS = {
  engine: { wall: rgb(0xb3ab8e), low: rgb(0x8c8469), trim: rgb(0x5e5a4a) },
  light: { wall: rgb(0xb9bab2), low: rgb(0x7e817d), trim: rgb(0x2a2d2f) },
  low: { wall: rgb(0xaeb3b6), low: rgb(0x565d63), trim: rgb(0x1f2224) },
  new: { wall: rgb(0xb6bbbf), low: rgb(0x47515b), trim: rgb(0x1b1e21) },
  old: { wall: rgb(0xd4cda8), low: rgb(0x7a4f2a), trim: rgb(0x24201b) },
} satisfies Record<CabPlan['desk'], { wall: Rgb; low: Rgb; trim: Rgb }>;

export class Room {
  readonly s = new Shape(PICTURE.white);
  private middle: P;

  constructor(readonly plan: CabPlan) {
    this.middle = [0, (plan.floor + plan.ceiling) / 2, (plan.nose[0]![0] + plan.back) / 2];
  }

  /** Four corners in order, seen from the middle of the cab, or from `eye`. */
  face(q: readonly [P, P, P, P], colour: Rgb, glow = 0, eye: P = this.middle): void {
    const [a, b, c, d] = q.map((p) => new THREE.Vector3(...p)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const n = c.clone().sub(a).cross(d.clone().sub(b));
    const to = new THREE.Vector3(...eye).sub(a);
    if (n.lengthSq() < 1e-12) return;
    if (n.dot(to) >= 0) this.s.quad(...q, colour, glow);
    else this.s.quad(q[1], q[0], q[3], q[2], colour, glow);
  }

  /** A square bar between two points. */
  bar(a: P, b: P, thick: number, colour: Rgb, wide = thick): void {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const long = from.distanceTo(to);
    if (long < 1e-4) return;
    const up = Math.abs(to.y - from.y) > long * 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    this.s.at.lookAt(from, to, up).setPosition(from.add(to).multiplyScalar(0.5));
    this.s.box(0, 0, 0, wide, thick, long, colour);
    this.s.at.identity();
  }

  /** A sheet between z-lines and heights with openings in it; `at` gives the point. */
  private sheet(us: number[], ys: number[], holes: readonly Hole[], at: (u: number, y: number) => P, colour: (y: number) => Rgb, eye?: P): void {
    const cut = (v: number[]): number[] => [...new Set(v.map((x) => Math.round(x * 1e4) / 1e4))].sort((a, b) => a - b);
    const [u, y] = [cut([...us, ...holes.flatMap((h) => [h[0], h[1]])]), cut([...ys, ...holes.flatMap((h) => [h[2], h[3]])])];
    for (let i = 0; i + 1 < u.length; i++) for (let k = 0; k + 1 < y.length; k++) {
      const [mu, my] = [(u[i]! + u[i + 1]!) / 2, (y[k]! + y[k + 1]!) / 2];
      if (holes.some((h) => mu > h[0] && mu < h[1] && my > h[2] && my < h[3])) continue;
      this.face([at(u[i]!, y[k]!), at(u[i + 1]!, y[k]!), at(u[i + 1]!, y[k + 1]!), at(u[i]!, y[k + 1]!)], colour(my), 0, eye);
    }
    // the rubber round each pane
    for (const [a, b, c, d] of holes) for (const [p, q] of [[at(a, c), at(b, c)], [at(b, c), at(b, d)], [at(b, d), at(a, d)], [at(a, d), at(a, c)]] as const) this.bar(p, q, 0.028, BLACK);
  }

  build(): void {
    const { plan: p, s } = this;
    const { floor, ceiling, back, waist } = p;
    const c = COLOURS[p.desk];
    const front = p.nose[0]![0];
    const mid = p.side.y0 - 0.02;
    const paint = (y: number): Rgb => (y < mid ? c.low : c.wall);
    const rim = noseAt(p, front).half;
    this.sheet([-rim, rim], [floor, mid, waist, ceiling], p.glass, (x, y) => onFront(p, x, y, 0.04), (y) => (y > p.glass[0]![2] - 0.02 ? c.trim : c.low));
    const zs = [front, ...p.nose.map((n) => n[0]), back].filter((z) => z <= back);
    for (const side of [-1, 1]) {
      const wall = (z: number, y: number): P => {
        const n = noseAt(p, z);
        return [side * n.half, y, z + (z === front ? 0.04 : 0) + n.lean * Math.max(0, y - waist)];
      };
      this.sheet(zs, [floor, mid, waist, ceiling], p.side.at.map(([a, b]) => [a, b, p.side.y0, p.side.y1] as const), wall, paint);
      // a rail under the window, and the grip beside it
      const [z0, z1] = p.side.at.at(-1)!;
      this.bar([side * (noseAt(p, z0).half - 0.03), p.side.y0 - 0.06, z0], [side * (noseAt(p, z1).half - 0.03), p.side.y0 - 0.06, z1], 0.025, STEEL);
    }
    // floor and ceiling follow the nose
    for (let i = 0; i + 1 < zs.length; i++) {
      const [a, b] = [zs[i]!, zs[i + 1]!];
      const [wa, wb] = [noseAt(p, a), noseAt(p, b)];
      if (b <= a) continue;
      this.face([[-wa.half, floor, a], [wa.half, floor, a], [wb.half, floor, b], [-wb.half, floor, b]], FLOOR);
      const lift = (z: number, lean: number): number => z + lean * (ceiling - waist);
      this.face([[-wa.half, ceiling, lift(a, wa.lean)], [wa.half, ceiling, lift(a, wa.lean)], [wb.half, ceiling, lift(b, wb.lean)], [-wb.half, ceiling, lift(b, wb.lean)]], c.wall);
    }
    // to the passengers, or to the engine room
    const w = noseAt(p, back).half;
    this.sheet([-w, w], [floor, mid, ceiling], p.holes, (x, y) => [x, y, back - 0.03], paint);
    for (const x of [-0.42, 0.42]) this.bar([x, floor, back - 0.035], [x, floor + 2.02, back - 0.035], 0.02, c.trim);
    this.bar([-0.42, floor + 2.02, back - 0.035], [0.42, floor + 2.02, back - 0.035], 0.02, c.trim);
    this.bar([0.36, floor + 1, back - 0.07], [0.25, floor + 1, back - 0.07], 0.022, STEEL);
    s.box(0, ceiling - 0.02, (p.eye[2] + back) / 2, 0.5, 0.03, 0.16, LAMP, 0.15); // the lamp is off while he drives: a trace of light

    this.over();
    this.seat();
  }

  /** What hangs over the glass: the sign's housing and the blinds. */
  private over(): void {
    const { plan: p, s } = this;
    const { sign } = p;
    const y = (sign.y0 + sign.y1) / 2;
    const [, , z] = onFront(p, 0, y, 0.12);
    s.box(0, y, z, sign.half * 2, sign.y1 - sign.y0, 0.16, COLOURS[p.desk].trim);
    for (const [a, b, , top] of p.glass) {
      const parts: [number, number][] = b - a > 1.2 ? [[a, -0.02], [0.02, b]] : [[a, b]];
      for (const [u, v] of parts) {
        const roll = onFront(p, 0, top, 0.075);
        this.bar([u + 0.03, top - 0.02, roll[2]], [v - 0.03, top - 0.02, roll[2]], 0.04, STEEL);
        // on his side it hangs a little lower
        const low = top - (p.eye[0] >= u - 0.05 && p.eye[0] <= v + 0.05 ? 0.13 : 0.07);
        const foot = onFront(p, 0, low, 0.07);
        this.face([[u + 0.05, low, foot[2]], [v - 0.05, low, foot[2]], [v - 0.05, top - 0.02, roll[2]], [u + 0.05, top - 0.02, roll[2]]], BLIND);
        this.bar([u + 0.05, low, foot[2]], [v - 0.05, low, foot[2]], 0.014, STEEL);
      }
    }
  }

  private seat(): void {
    const { plan: { eye: [x, , z], floor }, s } = this;
    const y = floor + 0.47;
    s.box(x, floor + 0.2, z + 0.1, 0.12, 0.4, 0.2, BLACK);
    s.box(x, y - 0.04, z + 0.05, 0.48, 0.1, 0.46, CLOTH);
    s.box(x, y + 0.3, z + 0.32, 0.46, 0.5, 0.09, CLOTH);
    s.box(x, y + 0.3, z + 0.38, 0.48, 0.54, 0.03, BLACK);
  }
}
