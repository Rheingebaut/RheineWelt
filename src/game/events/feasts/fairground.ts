// What stands on the fairground before the palace: bird pole with the wooden bird, the rifle on its rest, wind flag, stalls,
// tables and a chain carousel. Places: content/feasts/fair.json. The bird's own frame is that of the rules (bird.ts).
import * as THREE from 'three';
import { PIECES, type Piece } from './bird';
import { dice, Pieces, piecesMaterial } from './pieces';

const WOOD = '#8a6236';
const GREEN = '#1f6a3a';
const WHITE = '#f3f0e6';
const RED = '#c2261f';
const GOLD = '#e0ac2c';

// ---------------------------------------------------------------- the bird
const feather = (p: Pieces, k: 1 | -1): Pieces => {
  // a wing: three rows of boards like feathers
  for (let i = 0; i < 5; i++) p.cut([[0, -0.035], [0.3 - i * 0.035, -0.055], [0.33 - i * 0.035, -0.02], [0.28 - i * 0.03, 0.015], [0, 0.035]].map(([x, y]) => [x! * k, y!] as const), 0.035, i % 2 ? '#b98a2a' : GREEN, [k * 0.02, 0.1 - i * 0.055, 0.012 * i], [0, 0, k * (0.42 - i * 0.12)]);
  return p;
};
/** The pieces, each in a frame at the place it is fastened. */
const SHAPES: Record<Piece, () => Pieces> = {
  head: () => new Pieces().ball(0.085, GREEN, [0, 0.02, 0], [0.9, 1.1, 0.8], 14).rod([0, 0.0, 0.05], [0, -0.03, 0.19], 0.03, GOLD, 8, 0.004).ball(0.014, '#f5f2ea', [-0.045, 0.05, 0.055]).ball(0.014, '#f5f2ea', [0.045, 0.05, 0.055]).ball(0.008, '#17161a', [-0.047, 0.052, 0.067]).ball(0.008, '#17161a', [0.047, 0.052, 0.067])
    .cut([[-0.07, 0], [0.07, 0], [0.085, 0.09], [0.04, 0.05], [0, 0.11], [-0.04, 0.05], [-0.085, 0.09]], 0.03, GOLD, [0, 0.1, 0]).rod([0, -0.1, 0], [0, 0.0, 0], 0.045, GREEN, 9),
  right: () => feather(new Pieces(), 1),
  left: () => feather(new Pieces(), -1),
  tail: () => {
    const p = new Pieces();
    for (let i = -2; i <= 2; i++) p.cut([[-0.03, 0], [0.03, 0], [0.045, -0.2], [0, -0.25], [-0.045, -0.2]], 0.03, i % 2 ? GOLD : RED, [i * 0.03, 0.09, -0.01 * Math.abs(i)], [0, 0, i * 0.2]);
    return p;
  },
  body: () => new Pieces().ball(0.17, '#7a3d1f', [0, 0, 0], [0.95, 1.5, 0.75], 18).ball(0.12, '#c98a3a', [0, -0.02, 0.055], [0.85, 1.45, 0.65], 16).box(0.07, 0.07, 0.06, WOOD, [0, 0, -0.12]),
};

export class Bird {
  readonly root = new THREE.Group();
  private parts = new Map<Piece, { mesh: THREE.Mesh; v: THREE.Vector3 | null; spin: number }>();
  private chips: THREE.InstancedMesh;
  private flying: { at: THREE.Vector3; v: THREE.Vector3; turn: number }[] = [];
  private next = 0;

  constructor(private floor: number) {
    for (const [name, make] of Object.entries(SHAPES) as [Piece, () => Pieces][]) {
      const mesh = make().mesh(`bird ${name}`);
      this.parts.set(name, { mesh, v: null, spin: 0 });
      this.root.add(mesh);
    }
    const g = new Pieces().cut([[-0.02, -0.01], [0.03, 0], [0.005, 0.025]], 0.008, '#d9b07a').geometry();
    this.chips = new THREE.InstancedMesh(g, piecesMaterial(), 48);
    this.chips.name = 'chips';
    this.chips.userData.shadow = 'none';
    this.chips.frustumCulled = false;
    this.root.add(this.chips);
    this.whole();
  }

  whole(): void {
    for (const [name, p] of this.parts) {
      const [x, y] = PIECES[name].at;
      p.mesh.position.set(x * 0.48, y * 0.72, name === 'body' ? 0 : 0.01);
      if (name === 'head' || name === 'tail') p.mesh.position.set(x, y * (name === 'head' ? 0.86 : 0.72), 0);
      p.mesh.rotation.set(0, 0, 0);
      p.mesh.visible = true;
      p.v = null;
    }
    this.flying = Array.from({ length: 48 }, () => ({ at: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), turn: 0 }));
    this.update(0);
  }

  drop(piece: Piece): void {
    const p = this.parts.get(piece)!;
    p.v = new THREE.Vector3((piece === 'right' ? 0.8 : piece === 'left' ? -0.8 : 0.2), 1.4, 0.7);
    p.spin = piece === 'left' ? 5 : -5;
  }
  /** Wood flies where a shot tells. */
  splinter(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const c = this.flying[this.next++ % this.flying.length]!;
      c.at.set(x, y, 0.1);
      c.v.set((Math.random() - 0.5) * 2.4, Math.random() * 2.2, 0.4 + Math.random() * 1.6);
      c.turn = Math.random() * 6;
    }
  }

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private one = new THREE.Vector3(1, 1, 1);
  private axis = new THREE.Vector3(0.5, 0.7, 0.5).normalize();
  update(dt: number): void {
    for (const p of this.parts.values()) if (p.v) {
      p.v.y -= 9.81 * dt;
      p.mesh.position.addScaledVector(p.v, dt);
      p.mesh.rotation.z += p.spin * dt;
      p.mesh.rotation.x += p.spin * 0.6 * dt;
      if (p.mesh.position.y < -this.floor + 0.06) {
        // it lies in the grass
        p.mesh.position.y = -this.floor + 0.06;
        p.v = null;
      }
    }
    this.flying.forEach((c, i) => {
      if (c.at.y > -this.floor) {
        c.v.y -= 9.81 * dt;
        c.at.addScaledVector(c.v, dt);
        c.turn += dt * 11;
      }
      this.chips.setMatrixAt(i, this.m.compose(c.at, this.q.setFromAxisAngle(this.axis, c.turn), this.one));
    });
    this.chips.instanceMatrix.needsUpdate = true;
  }
}

/** The pole with its guys and the box behind the bird that catches the shots. */
export function pole(high: number): THREE.Mesh {
  const p = new Pieces().rod([0, 0, -0.42], [0, high - 0.5, -0.42], 0.11, WOOD, 10, 0.075);
  p.box(1.5, 1.6, 0.05, '#5d646b', [0, high, -0.62]).box(1.5, 0.05, 0.5, '#4d545b', [0, high + 0.8, -0.38]);
  for (const k of [-1, 1]) p.box(0.05, 1.6, 0.5, '#565d64', [k * 0.75, high, -0.38]);
  p.rod([0, high, -0.6], [0, high, -0.1], 0.02, '#2b2d30', 6);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283 + 0.5;
    p.rod([0, high - 1.2, -0.42], [Math.sin(a) * 4.2, 0, -0.42 + Math.cos(a) * 3.2], 0.008, '#9a9da0', 4).rod([Math.sin(a) * 4.2, -0.05, -0.42 + Math.cos(a) * 3.2], [Math.sin(a) * 4.25, 0.35, -0.42 + Math.cos(a) * 3.25], 0.03, WOOD, 6);
  }
  return p.mesh('bird pole');
}

/** Table with the sport rifle on its rest; it looks towards −z and up by `rise`. */
export function rifle(rise: number): THREE.Mesh {
  const p = new Pieces().box(1.6, 0.05, 0.7, WOOD, [0, 0.82, 0]);
  for (const x of [-0.7, 0.7]) for (const z of [-0.28, 0.28]) p.rod([x, 0, z], [x * 0.95, 0.8, z], 0.028, WOOD);
  p.rod([0, 0.84, -0.16], [0, 1.16, -0.16], 0.025, '#33363a').box(0.13, 0.04, 0.05, '#33363a', [0, 1.17, -0.16]);
  p.place(0, 1.22, -0.1, [rise, 0, 0]).rod([0, 0.02, -0.75], [0, 0.02, 0.1], 0.011, '#1d1f22', 8).box(0.045, 0.06, 0.5, '#7d5430', [0, -0.01, 0.0]).cut([[0.05, 0.02], [0.42, -0.01], [0.44, -0.14], [0.36, -0.13], [0.16, -0.04]], 0.04, '#7d5430', [0, 0, 0], [0, -Math.PI / 2, 0]).rod([0, 0.05, 0.08], [0, 0.05, 0.0], 0.012, '#1d1f22', 8);
  p.place().box(0.34, 0.1, 0.24, '#d8d3c4', [0.5, 0.9, 0.05]).box(0.06, 0.03, 0.06, RED, [0.5, 0.965, 0.05]);
  // a low fence of rope to both sides
  for (let i = -4; i <= 4; i++) if (i) p.rod([i * 1.5, 0, -0.9], [i * 1.5, 0.95, -0.9], 0.03, WHITE, 7).ball(0.045, RED, [i * 1.5, 0.97, -0.9]);
  for (let i = -4; i < 4; i++) if (i !== -1 && i !== 0) for (let k = 0; k < 4; k++) {
    const y = (t: number): number => 0.88 - 0.2 * 4 * t * (1 - t);
    p.rod([(i + k / 4) * 1.5, y(k / 4), -0.9], [(i + (k + 1) / 4) * 1.5, y((k + 1) / 4), -0.9], 0.012, WHITE, 5);
  }
  return p.mesh('rifle on its rest');
}

/** A cloth on a mast that shows the wind: it turns and rises with it. */
export class WindFlag {
  readonly root = new THREE.Group();
  private cloth: THREE.Mesh;
  private rest: Float32Array;
  constructor() {
    this.root.add(new Pieces().rod([0, 0, 0], [0, 4.2, 0], 0.03, WHITE).ball(0.05, GOLD, [0, 4.24, 0]).mesh('wind mast'));
    const g = new THREE.PlaneGeometry(1.1, 0.42, 12, 3).translate(0.55, 0, 0);
    this.cloth = new Pieces().add(g, RED).mesh('wind flag');
    this.cloth.position.y = 3.9;
    this.rest = Float32Array.from(this.cloth.geometry.getAttribute('position').array);
    this.cloth.frustumCulled = false;
    this.root.add(this.cloth);
  }
  /** `wind` −1..1, positive = to the right (+x). */
  update(t: number, wind: number): void {
    const p = this.cloth.geometry.getAttribute('position');
    const [k, side] = [Math.abs(wind), wind < 0 ? -1 : 1];
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [this.rest[i * 3]!, this.rest[i * 3 + 1]!];
      const hang = (1 - Math.min(1, k * 1.5)) * 1.35;
      p.setXYZ(i, side * x * Math.cos(hang), y - x * Math.sin(hang), 0.09 * x * (0.4 + k) * Math.sin(x * 6 - t * (4 + 7 * k)));
    }
    p.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- stalls
const CLOTH: Record<string, readonly [string, string]> = { beer: [GREEN, WHITE], sweets: ['#d85a8a', WHITE], sausage: [RED, WHITE], toys: ['#2b62a8', '#f2c230'] };
export function stall(kind: string): THREE.Mesh {
  const [a, b] = CLOTH[kind] ?? CLOTH.beer!;
  const p = new Pieces();
  // striped roof with a scalloped edge, coloured bulbs under it; the counter looks towards −z
  for (let i = 0; i < 12; i++) {
    const x = -2.2 + (i + 0.5) * (4.4 / 12);
    const c = i % 2 ? b : a;
    p.box(4.4 / 12, 0.03, 1.75, c, [x, 2.98, -0.72], [0.32, 0, 0]).box(4.4 / 12, 0.03, 1.3, c, [x, 3.0, 0.72], [-0.42, 0, 0]);
    p.box(4.4 / 12, 0.24, 0.02, c, [x, 2.6, -1.56]).ball(0.09, c, [x, 2.47, -1.56], [1.9, 1, 0.12], 8);
    p.shine(1.2).ball(0.04, ['#ffd24a', '#ff5a3a', '#58c8ff', '#7be36a'][i % 4]!, [x, 2.42, -1.62], [1, 1.2, 1], 8).shine(0);
  }
  for (const x of [-2.1, 2.1]) for (const z of [-1.45, 1.1]) p.rod([x, 0, z], [x, 2.75, z], 0.04, WHITE);
  p.box(4.3, 0.06, 0.6, WOOD, [0, 1.05, -1.2]).box(4.3, 1.02, 0.04, a, [0, 0.52, -1.46]).box(4.3, 2.5, 0.04, b, [0, 1.3, 1.12]).box(0.04, 2.5, 2.4, b, [-2.15, 1.3, -0.1]).box(0.04, 2.5, 2.4, b, [2.15, 1.3, -0.1]);
  const random = dice(kind.length * 91);
  if (kind === 'beer') {
    for (let i = 0; i < 3; i++) p.lathe([[0.001, 0.6], [0.2, 0.6], [0.26, 0.3], [0.2, 0], [0.001, 0]], '#9a6a38', [-1.2 + i * 0.8, 1.1, -0.3]);
    for (let i = 0; i < 18; i++) p.lathe([[0.001, 0], [0.028, 0], [0.028, 0.13]], '#e8a92a', [-1.8 + i * 0.21, 1.08, -1.3 + 0.12 * (i % 2)], [0, 0, 0], [1, 1, 1], 8).lathe([[0.029, 0.13], [0.001, 0.16]], WHITE, [-1.8 + i * 0.21, 1.08, -1.3 + 0.12 * (i % 2)], [0, 0, 0], [1, 1, 1], 8);
  } else if (kind === 'sausage') {
    p.box(1.6, 0.2, 0.55, '#3a3d42', [-0.8, 1.16, -1.15]);
    for (let i = 0; i < 16; i++) p.rod([-1.5 + (i % 8) * 0.19, 1.29, -1.25 + Math.floor(i / 8) * 0.22], [-1.46 + (i % 8) * 0.19, 1.29, -1.08 + Math.floor(i / 8) * 0.22], 0.02, '#8a4522', 7);
    for (let i = 0; i < 12; i++) p.ball(0.055, '#d9a45a', [0.5 + (i % 6) * 0.18, 1.12, -1.3 + Math.floor(i / 6) * 0.16], [1.1, 0.7, 0.8], 8);
  } else for (let i = 0; i < 42; i++) {
    const [x, y] = [-1.85 + (i % 14) * 0.285, 1.45 + Math.floor(i / 14) * 0.38];
    const c = ['#e8402a', '#f2c230', '#58a8e8', '#7bc85a', '#e87ab0', WHITE][Math.floor(random() * 6)]!;
    if (kind === 'sweets') p.cut([[0, -0.1], [0.09, -0.01], [0.1, 0.05], [0.05, 0.09], [0, 0.06], [-0.05, 0.09], [-0.1, 0.05], [-0.09, -0.01]], 0.02, c, [x, y, -0.9 - 0.2 * (i % 2)]).rod([x, y + 0.06, -0.9 - 0.2 * (i % 2)], [x, y + 0.22, -0.9 - 0.2 * (i % 2)], 0.004, WHITE, 3);
    else p.ball(0.09, c, [x, y, 0.85], [1, 1.15, 0.8], 9).ball(0.06, c, [x, y + 0.13, 0.83], [1, 1, 0.9], 8).ball(0.022, c, [x - 0.05, y + 0.19, 0.83]).ball(0.022, c, [x + 0.05, y + 0.19, 0.83]);
  }
  return p.mesh(`stall ${kind}`);
}

/** Tables with benches; the places are written into the matrices. */
export function tables(at: readonly (readonly [number, number, number])[]): THREE.InstancedMesh {
  const p = new Pieces().box(2.2, 0.03, 0.55, '#c98a42', [0, 0.77, 0]);
  for (const k of [-1, 1]) p.box(2.2, 0.03, 0.26, '#c98a42', [0, 0.46, k * 0.6]);
  for (const x of [-0.8, 0.8]) {
    p.rod([x, 0, -0.22], [x, 0.76, 0.1], 0.016, GREEN).rod([x, 0, 0.22], [x, 0.76, -0.1], 0.016, GREEN);
    for (const k of [-1, 1]) p.rod([x, 0, k * 0.68], [x, 0.45, k * 0.55], 0.014, GREEN).rod([x, 0, k * 0.52], [x, 0.45, k * 0.65], 0.014, GREEN);
  }
  for (let i = 0; i < 5; i++) p.lathe([[0.001, 0], [0.028, 0], [0.028, 0.14]], '#e8a92a', [-0.8 + i * 0.4, 0.785, i % 2 ? 0.13 : -0.12], [0, 0, 0], [1, 1, 1], 8);
  const mesh = new THREE.InstancedMesh(p.geometry(), piecesMaterial(), at.length);
  const m = new THREE.Matrix4();
  at.forEach(([x, y, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, y, z)));
  mesh.name = 'fair tables';
  mesh.userData.shadow = 'both';
  mesh.frustumCulled = false;
  return mesh;
}

/** Strings of pennants from point to point. */
export function pennants(lines: readonly (readonly [readonly number[], readonly number[]])[]): THREE.Mesh {
  const p = new Pieces();
  for (const [a, b] of lines) {
    const long = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!);
    const n = Math.max(2, Math.round(long / 0.42));
    const at = (t: number): number[] => [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t - long * 0.05 * 4 * t * (1 - t), a[2]! + (b[2]! - a[2]!) * t];
    const turn = Math.atan2(-(b[2]! - a[2]!), b[0]! - a[0]!);
    for (let i = 0; i < n; i++) {
      p.rod(at(i / n), at((i + 1) / n), 0.006, WHITE, 3);
      p.cut([[-0.13, 0], [0.13, 0], [0, -0.32]], 0.004, [GREEN, WHITE, RED, WHITE][i % 4]!, at((i + 0.5) / n), [0.15 * Math.sin(i * 2.3), turn, 0]);
    }
  }
  return p.mesh('pennants', 'none');
}

// ---------------------------------------------------------------- chain carousel
const SEATS = 14;
export class Carousel {
  readonly root = new THREE.Group();
  private turning = new THREE.Group();
  private seats: THREE.InstancedMesh;
  private angle = 0;
  /** Where people sit now: x, y, z of the seat in the world and the way they look. */
  readonly riders: { x: number; y: number; z: number; heading: number }[] = Array.from({ length: SEATS }, () => ({ x: 0, y: 0, z: 0, heading: 0 }));
  constructor() {
    const base = new Pieces().lathe([[2.9, 0], [2.9, 0.22], [2.6, 0.24], [0.5, 0.26]], '#8f3a2a', [0, 0, 0], [0, 0, 0], [1, 1, 1], 28).lathe([[0.55, 0.2], [0.42, 1.2], [0.36, 4.6]], WHITE, [0, 0, 0], [0, 0, 0], [1, 1, 1], 14);
    for (let i = 0; i < 7; i++) base.lathe([[0.5 - i * 0.022, 0.7 + i * 0.55], [0.5 - i * 0.022, 0.86 + i * 0.55]], i % 2 ? RED : GOLD, [0, 0, 0], [0, 0, 0], [1, 1, 1], 14);
    this.root.add(base.mesh('carousel mast'));
    const top = new Pieces();
    for (let i = 0; i < SEATS * 2; i++) {
      const [a, b] = [(i / SEATS) * Math.PI, ((i + 1) / SEATS) * Math.PI];
      const c = i % 2 ? WHITE : [RED, GREEN][(i / 2) % 2]!;
      const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 5.75, 0, Math.sin(a) * 3.1, 4.95, Math.cos(a) * 3.1, Math.sin(b) * 3.1, 4.95, Math.cos(b) * 3.1, 0, 4.72, 0, Math.sin(b) * 3.1, 4.75, Math.cos(b) * 3.1, Math.sin(a) * 3.1, 4.75, Math.cos(a) * 3.1], 3));
      tri.computeVertexNormals();
      top.add(tri, c).box(0.71, 0.34, 0.03, c, [Math.sin((a + b) / 2) * 3.1, 4.84, Math.cos((a + b) / 2) * 3.1], [0, (a + b) / 2, 0]);
      top.shine(1.3).ball(0.05, i % 2 ? '#ffd24a' : '#ff7a3a', [Math.sin(a) * 3.14, 4.66, Math.cos(a) * 3.14]).shine(0);
    }
    this.turning.add(top.ball(0.16, GOLD, [0, 5.85, 0]).mesh('carousel roof'));
    this.root.add(this.turning);
    // seat hangs at its frame's origin by four chains; the frame looks the way it flies
    const seat = new Pieces();
    for (const [x, z] of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]]) seat.rod([x!, 0.1, z!], [x! * 0.35, 3.2, z! * 0.35], 0.007, '#8d9196', 3);
    seat.box(0.44, 0.03, 0.38, RED, [0, 0.02, 0]).box(0.44, 0.34, 0.03, RED, [0, 0.2, 0.19], [-0.15, 0, 0]).rod([-0.2, 0.32, -0.16], [0.2, 0.32, -0.16], 0.01, '#8d9196', 5);
    this.seats = new THREE.InstancedMesh(seat.geometry(), piecesMaterial(), SEATS);
    this.seats.name = 'carousel seats';
    this.seats.userData.shadow = 'both';
    this.seats.frustumCulled = false;
    this.root.add(this.seats);
  }
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  /** `speed` radians a second; the chains fly out with it. */
  update(dt: number, speed: number): void {
    this.angle += speed * dt;
    this.turning.rotation.y = this.angle;
    const out = Math.min(0.75, speed * speed * 0.55);
    const { position: o } = this.root;
    for (let i = 0; i < SEATS; i++) {
      const a = this.angle + (i / SEATS) * 2 * Math.PI;
      const r = 2.8 + 3.2 * Math.sin(out);
      const y = 4.75 - 3.2 * Math.cos(out);
      const h = a - Math.PI / 2;
      // the seats look the way they fly, and the chains lead up and inwards
      this.q.setFromEuler(this.e.set(0, h, out));
      this.seats.setMatrixAt(i, this.m.compose(this.v.set(Math.sin(a) * r, y, Math.cos(a) * r), this.q, this.one));
      const p = this.riders[i]!;
      p.x = o.x + Math.sin(a) * r;
      p.z = o.z + Math.cos(a) * r;
      p.y = o.y + y;
      p.heading = h;
    }
    this.seats.instanceMatrix.needsUpdate = true;
  }
}
