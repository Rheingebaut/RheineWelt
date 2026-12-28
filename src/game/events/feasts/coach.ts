// The king's open coach: a landau on four wheels behind two horses, with flowers along its sides. Its frame: origin on the
// ground in the middle between the axles, looking towards −z.
import * as THREE from 'three';
import { Horse } from './horse';
import { Pieces } from './pieces';

const LACQUER = '#14251c';
const LINE = '#d8a531';
const SEAT = '#7a1620';
const FRONT = { z: -1.12, r: 0.43 };
const REAR = { z: 1.08, r: 0.56 };
/** Seat of the king (left, so that he waves with the left hand over the side) and of the queen, of the coachman; height of what they sit on. */
export const SEATS = { king: [-0.27, 1.12, 0.52], queen: [0.27, 1.12, 0.52], coachman: [0, 1.52, -1.3] } as const;

function wheel(r: number): THREE.Mesh {
  const p = new Pieces().add(new THREE.TorusGeometry(r - 0.03, 0.032, 8, 36).rotateY(Math.PI / 2), '#1b1c1e').add(new THREE.TorusGeometry(r - 0.075, 0.024, 6, 36).rotateY(Math.PI / 2), LINE);
  p.rod([-0.09, 0, 0], [0.09, 0, 0], 0.062, LACQUER, 12).ball(0.045, LINE, [0.09, 0, 0], [0.5, 1, 1]).ball(0.045, LINE, [-0.09, 0, 0], [0.5, 1, 1]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    p.rod([0, Math.sin(a) * 0.05, Math.cos(a) * 0.05], [0, Math.sin(a) * (r - 0.07), Math.cos(a) * (r - 0.07)], 0.018, LINE, 6, 0.013);
  }
  return p.mesh('coach wheel');
}

function body(): THREE.Mesh {
  const p = new Pieces();
  const side = [0, -Math.PI / 2, 0] as const; // an outline in (z, y)
  // the tub: high at both ends, low at the door
  const tub: [number, number][] = [[-0.86, 0.98], [-0.8, 0.72], [-0.55, 0.58], [0.55, 0.58], [0.84, 0.74], [0.98, 1.18], [0.92, 1.5], [0.82, 1.5], [0.74, 1.14], [0.36, 0.98], [-0.36, 0.98], [-0.66, 1.1], [-0.8, 1.2]];
  for (const k of [-1, 1]) {
    p.cut(tub, 0.04, LACQUER, [k * 0.58, 0, 0], side);
    // golden lines and a door
    for (let i = 5; i < tub.length - 1; i++) p.rod([k * 0.605, tub[i]![1], tub[i]![0]], [k * 0.605, tub[i + 1]![1], tub[i + 1]![0]], 0.012, LINE, 5);
    p.box(0.012, 0.36, 0.5, '#1b3a2a', [k * 0.603, 0.79, 0]).box(0.02, 0.02, 0.09, LINE, [k * 0.615, 0.86, 0.17]);
    // step, lamp, wing over the wheels
    p.box(0.26, 0.025, 0.3, '#22242a', [k * 0.72, 0.38, 0]).rod([k * 0.62, 0.58, 0.1], [k * 0.7, 0.39, 0.1], 0.012, '#22242a').rod([k * 0.62, 0.58, -0.1], [k * 0.7, 0.39, -0.1], 0.012, '#22242a');
    p.rod([k * 0.6, 1.15, -0.82], [k * 0.72, 1.18, -0.86], 0.012, LINE).box(0.12, 0.17, 0.12, '#1a1b1e', [k * 0.75, 1.25, -0.86]).shine(0.7).box(0.09, 0.12, 0.125, '#ffe2a0', [k * 0.75, 1.25, -0.86]).shine(0).ball(0.05, LINE, [k * 0.75, 1.36, -0.86], [1, 0.8, 1]);
    for (const w of [FRONT, REAR]) for (let i = 0; i < 7; i++) {
      const [a, b] = [i, i + 1].map((n) => -1.15 + (n / 7) * 2.3) as [number, number];
      const at = (t: number): number[] => [k * 0.8, w.r + Math.cos(t) * (w.r + 0.09), w.z + Math.sin(t) * (w.r + 0.09)];
      const [u, v] = [at(a), at(b)];
      p.box(0.24, 0.018, Math.hypot(v[1]! - u[1]!, v[2]! - u[2]!) + 0.02, LACQUER, u.map((n, j) => (n + v[j]!) / 2), [-Math.atan2(v[1]! - u[1]!, v[2]! - u[2]!), 0, 0]);
    }
    // C springs
    for (const w of [FRONT, REAR]) p.add(new THREE.TorusGeometry(0.19, 0.018, 6, 16, 4.2).rotateY(Math.PI / 2), '#1d1f22', [k * 0.5, w.r + 0.24, w.z * 0.93], [w.z > 0 ? 2.4 : -0.2, 0, 0]);
    // flowers along the edge
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const z = 0.86 - 1.6 * t;
      const y = 1.0 + 0.42 * Math.max(0, (z - 0.35) / 0.5) ** 1.4 + 0.16 * Math.max(0, (-z - 0.36) / 0.4);
      p.ball(0.045, '#2f7a3a', [k * 0.62, Math.min(1.46, y) - 0.02, z], [0.9, 1, 1], 7).ball(0.032, ['#f3f0e6', '#c9281f', '#f3f0e6', '#e8c23a'][i % 4]!, [k * 0.652, Math.min(1.46, y) + 0.012 * Math.sin(i * 3), z + 0.01], [0.8, 1, 1], 7);
    }
  }
  p.box(1.16, 0.04, 1.5, LACQUER, [0, 0.6, 0]).box(1.14, 0.03, 1.3, '#5a1a20', [0, 0.635, 0]);
  p.cut([[0.82, 0.74], [0.98, 1.18], [0.92, 1.5], [0.8, 1.48], [0.74, 1.14], [0.7, 0.7]], 1.14, LACQUER, [0, 0, 0], side).cut([[-0.86, 0.98], [-0.8, 0.7], [-0.7, 0.7], [-0.72, 1.1], [-0.8, 1.2]], 1.14, LACQUER, [0, 0, 0], side);
  // seats with buttons, facing each other
  p.box(1.08, 0.16, 0.5, SEAT, [0, 1.0, 0.5]).box(1.08, 0.5, 0.12, SEAT, [0, 1.3, 0.79], [-0.22, 0, 0]).box(1.08, 0.13, 0.32, SEAT, [0, 0.92, -0.5]);
  for (let i = 0; i < 6; i++) for (const y of [1.22, 1.4]) p.ball(0.012, LINE, [-0.45 + i * 0.18, y, 0.715 + (y - 1.22) * 0.22]);
  // the folded hood
  for (let i = 0; i < 4; i++) p.rod([-0.62, 1.42 + i * 0.045, 0.98 + i * 0.05], [0.62, 1.42 + i * 0.045, 0.98 + i * 0.05], 0.045, '#1c1c1f', 8);
  // box of the coachman, foot board, undercarriage, pole to the horses
  p.box(0.86, 0.36, 0.36, LACQUER, [0, 1.24, -1.16]).box(0.9, 0.09, 0.42, SEAT, [0, 1.47, -1.2]).box(0.9, 0.03, 0.5, '#22242a', [0, 1.04, -1.62], [0.45, 0, 0]);
  p.rod([0, 0.52, REAR.z], [0, 0.52, FRONT.z], 0.045, LINE, 8).rod([-0.72, REAR.r, REAR.z], [0.72, REAR.r, REAR.z], 0.032, '#1d1f22', 8).rod([-0.72, FRONT.r, FRONT.z], [0.72, FRONT.r, FRONT.z], 0.032, '#1d1f22', 8);
  p.rod([0, 0.62, -1.3], [0, 0.92, -4.6], 0.036, LINE, 8, 0.026).rod([-0.7, 0.66, -1.75], [0.7, 0.66, -1.75], 0.028, LACQUER, 8);
  for (const k of [-1, 1]) for (const m of [-0.26, 0.26]) p.rod([k * 0.52 + m, 0.68, -1.78], [k * 0.55 + m * 1.08, 1.08, -3.42], 0.012, '#16130f', 5);
  return p.mesh('coach');
}

export class Coach {
  readonly root = new THREE.Group();
  private wheels: { mesh: THREE.Mesh; r: number }[] = [];
  readonly horses: readonly [Horse, Horse];
  constructor() {
    this.root.name = 'coach of the king';
    this.root.add(body());
    for (const w of [FRONT, REAR]) for (const k of [-1, 1]) {
      const mesh = wheel(w.r);
      mesh.position.set(k * 0.78, w.r, w.z);
      this.root.add(mesh);
      this.wheels.push({ mesh, r: w.r });
    }
    this.horses = [new Horse('bay', 'harness', 0.1), new Horse('black', 'harness', 0.6)];
  }
  /** Rolls by `v` m/s for `dt`. */
  roll(dt: number, v: number): void {
    for (const { mesh, r } of this.wheels) mesh.rotation.x -= (v * dt) / r;
    for (const h of this.horses) h.step(dt, v);
  }
  drop(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const h of this.horses) h.drop();
  }
}
