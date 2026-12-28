// The church as one shape: tower with a copper spire, a hall nave, a transept with polygonal ends, a choir. Drawn after the
// outline of the open map and a look at photographs; simplified. All in the church's own frame (place.ts), in metres.
//
// Every corner carries what it is made of (`aPart.x`, KIND), and for windows their size, so that one material draws it all (church-look.ts).
import * as THREE from 'three';
import { EAVES, HALF, LOW_RIDGE, RIDGE } from './place';

export const KIND = { tuff: 0, red: 1, window: 2, slate: 3, copper: 4, rail: 5, wood: 6, roof: 7, beam: 8, vault: 9, clock: 10, louvre: 11 } as const;
type Kind = (typeof KIND)[keyof typeof KIND];
type P3 = readonly [number, number, number];
type P2 = readonly [number, number];

const [A, B, C, N] = Array.from({ length: 4 }, () => new THREE.Vector3());

export class Mason {
  private p: number[] = [];
  private n: number[] = [];
  private uv: number[] = [];
  private part: number[] = [];

  /** Corners against the clock, seen from outside. `uvs` in metres, or −1 … 1 across a window. */
  tri(a: P3, b: P3, c: P3, kind: Kind, uvs: readonly [P2, P2, P2], w = 0, h = 0): void {
    N.crossVectors(B.set(...b).sub(A.set(...a)), C.set(...c).sub(A)).normalize();
    for (const [i, q] of [a, b, c].entries()) {
      this.p.push(...q);
      this.n.push(N.x, N.y, N.z);
      this.uv.push(...uvs[i]!);
      this.part.push(kind, w, h);
    }
  }

  quad(a: P3, b: P3, c: P3, d: P3, kind: Kind, uvs?: readonly [P2, P2, P2, P2], w = 0, h = 0): void {
    const wide = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const [low, high] = [a[1], a[1] + Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2])];
    const u = uvs ?? [[0, low], [wide, low], [wide, high], [0, high]];
    this.tri(a, b, c, kind, [u[0]!, u[1]!, u[2]!], w, h);
    this.tri(a, c, d, kind, [u[0]!, u[2]!, u[3]!], w, h);
  }

  /** A ring of points (against the clock seen from above, z down: outside on the right hand) from one height to another, `top` = its points up there. */
  walls(ring: readonly P2[], y0: number, y1: number, kind: Kind, top: readonly P2[] = ring): void {
    ring.forEach((a, i) => {
      const j = (i + 1) % ring.length;
      const [b, c, d] = [ring[j]!, top[j]!, top[i]!];
      this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], kind);
    });
  }

  lid(ring: readonly P2[], y: number, kind: Kind): void {
    for (let i = 1; i + 1 < ring.length; i++) {
      const [a, b, c] = [ring[0]!, ring[i]!, ring[i + 1]!];
      this.tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], kind, [[...a], [...b], [...c]]);
    }
  }

  /** Up to one point. */
  spire(ring: readonly P2[], y0: number, y1: number, kind: Kind, at?: P2): void {
    const [cx, cz] = at ?? [ring.reduce((s, q) => s + q[0], 0) / ring.length, ring.reduce((s, q) => s + q[1], 0) / ring.length];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const h = Math.hypot((a[0] + b[0]) / 2 - cx, y1 - y0, (a[1] + b[1]) / 2 - cz);
      this.tri([a[0], y0, a[1]], [b[0], y0, b[1]], [cx, y1, cz], kind, [[0, 0], [w, 0], [w / 2, h]]);
    });
  }

  box(x: number, z: number, hx: number, hz: number, y0: number, y1: number, kind: Kind): void {
    const r = square(x, z, hx, hz);
    this.walls(r, y0, y1, kind);
    this.lid(r, y1, kind);
  }

  /** A pointed post of sandstone. */
  pinnacle(x: number, z: number, y0: number, high: number, half = 0.34): void {
    const r = square(x, z, half, half);
    this.walls(r, y0, y0 + high * 0.42, KIND.red);
    this.walls(square(x, z, half * 1.35, half * 1.35), y0 + high * 0.42, y0 + high * 0.47, KIND.red);
    this.spire(square(x, z, half * 1.1, half * 1.1), y0 + high * 0.47, y0 + high, KIND.red);
  }

  /** A window (or a clock, a door) that lies on the wall from `a` to `b`, `at` 0 … 1 along it. */
  opening(a: P2, b: P2, at: number, wide: number, y0: number, y1: number, kind: Kind = KIND.window, off = 0.05): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uz] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const [nx, nz] = [-uz, ux]; // outside of such a ring
    const [mx, mz] = [a[0] + ux * len * at + nx * off, a[1] + uz * len * at + nz * off];
    const h = wide / 2;
    const [l, r]: P2[] = [[mx - ux * h, mz - uz * h], [mx + ux * h, mz + uz * h]];
    this.quad([l![0], y0, l![1]], [r![0], y0, r![1]], [r![0], y1, r![1]], [l![0], y1, l![1]], kind, [[-1, 0], [1, 0], [1, y1 - y0], [-1, y1 - y0]], wide, y1 - y0);
  }

  /** A stepped buttress before the wall at `at`, looking out along `n`. */
  buttress(at: P2, n: P2, top: number, deep = 1.25, half = 0.55, pin = 5): void {
    const step = (d: number, y0: number, y1: number): void => {
      const [tx, tz] = [-n[1], n[0]];
      const c = (s: number, o: number): P2 => [at[0] + tx * half * s + n[0] * o, at[1] + tz * half * s + n[1] * o];
      const r: P2[] = [c(1, -0.2), c(-1, -0.2), c(-1, d), c(1, d)];
      const ring = area(r) > 0 ? r : [...r].reverse();
      this.walls(ring, y0, y1, KIND.tuff);
      const inner = [c(1, -0.2), c(-1, -0.2), c(-1, d * 0.55), c(1, d * 0.55)] as P2[];
      this.walls(ring, y1, y1 + 0.9, KIND.red, area(r) > 0 ? inner : [...inner].reverse());
    };
    step(deep * 1.35, 0, top * 0.34);
    step(deep, 0, top * 0.72);
    step(deep * 0.65, 0, top - 0.6);
    if (pin) this.pinnacle(at[0] + n[0] * deep * 0.35, at[1] + n[1] * deep * 0.35, top - 0.6, pin + 0.6);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/** > 0 = `walls` looks outwards. */
const area = (r: readonly P2[]): number => r.reduce((s, a, i) => {
  const b = r[(i + 1) % r.length]!;
  return s + (a[1] * b[0] - a[0] * b[1]);
}, 0);
const square = (x: number, z: number, hx: number, hz: number): P2[] => [[x - hx, z + hz], [x + hx, z + hz], [x + hx, z - hz], [x - hx, z - hz]];
const round = (x: number, z: number, r: number, n: number, from = 0): P2[] => Array.from({ length: n }, (_, i) => [x + r * Math.sin(from + (i / n) * 2 * Math.PI), z + r * Math.cos(from + (i / n) * 2 * Math.PI)] as const);
const grown = (r: readonly P2[], by: number): P2[] => {
  const [cx, cz] = [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length];
  return r.map(([x, z]) => [x + Math.sign(x - cx) * by, z + Math.sign(z - cz) * by]);
};

/** East half of the body from the tower to the choir; the west is its mirror. */
const EAST: P2[] = [[HALF - 0.1, -23.4], [HALF - 0.1, 3.4], [14.6, 4.6], [17.2, 7.6], [17.2, 12.6], [14.6, 15.6], [6, 17], [6, 27.5], [5, 30.6], [2.2, 33]];
/** The whole outline, `walls` looks outwards. */
export const BODY: P2[] = [...EAST.map(([x, z]) => [-x, z] as const), ...[...EAST].reverse()];

const TOWER_Z = -29;

function tower(m: Mason): void {
  const stages = [[5.3, 0, 21], [5.05, 21, 36], [4.8, 36, 50]] as const;
  for (const [half, y0, y1] of stages) {
    const r = square(0, TOWER_Z, half, half);
    m.walls(r, y0, y1, KIND.tuff);
    m.walls(grown(r, 0.28), y1 - 0.55, y1 - 0.1, KIND.red);
    m.walls(r, y1 - 0.1, y1 + 0.25, KIND.red);
    m.lid(grown(r, 0.28), y1 - 0.1, KIND.red);
    r.forEach((a, i) => {
      const b = r[(i + 1) % 4]!;
      const inner = i === 0; // the nave stands there
      if (y0 === 0) {
        if (inner) return;
        m.opening(a, b, 0.5, 4.6, 6.4, 19, KIND.window);
        if (i === 2) m.opening(a, b, 0.5, 3.4, 0.6, 5.6, KIND.wood, 0.12);
      } else if (y0 === 21) {
        if (!inner) for (const t of [0.24, 0.5, 0.76]) m.opening(a, b, t, 1.7, 23, 33.6, KIND.louvre);
        m.opening(a, b, 0.5, 2.7, 26.2, 28.9, KIND.clock, 0.22);
      } else {
        m.opening(a, b, 0.5, 3.9, 37.6, 48.4, KIND.louvre);
        for (const t of [0.14, 0.86]) m.opening(a, b, t, 0.8, 40, 46, KIND.louvre);
      }
    });
    // stepped corner posts
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const out = y0 === 0 ? 0.95 : y0 === 21 ? 0.6 : 0.35;
      m.box(x * half, TOWER_Z + z * half, 0.75 + out * 0.3, 0.75 + out * 0.3, y0, y1 - (y0 === 0 ? 2 : 0.6), KIND.red);
      if (y0 < 36) m.pinnacle(x * (half + 0.35), TOWER_Z + z * (half + 0.35), y1 - 2, 6.4, 0.42);
    }
  }
  // the gallery, a gable on each side, four corner turrets, the spire
  const top = square(0, TOWER_Z, 5, 5);
  m.walls(grown(top, 0.12), 36.2, 37.3, KIND.rail);
  m.walls(top, 50.2, 51.5, KIND.rail);
  top.forEach((a, i) => {
    const b = top[(i + 1) % 4]!;
    const at = (t: number, inwards: number): P2 => [(a[0] + (b[0] - a[0]) * t) * (1 - inwards), TOWER_Z + (a[1] + (b[1] - a[1]) * t - TOWER_Z) * (1 - inwards)];
    const [l, r, k, back] = [at(0.27, 0.05), at(0.73, 0.05), at(0.5, 0.05), at(0.5, 0.75)];
    m.tri([l[0], 50, l[1]], [r[0], 50, r[1]], [k[0], 56.4, k[1]], KIND.red, [[0, 0], [4.4, 0], [2.2, 6.4]]);
    m.tri([r[0], 50, r[1]], [back[0], 55.5, back[1]], [k[0], 56.4, k[1]], KIND.copper, [[0, 0], [3, 0], [3, 6]]);
    m.tri([back[0], 55.5, back[1]], [l[0], 50, l[1]], [k[0], 56.4, k[1]], KIND.copper, [[0, 0], [3, 0], [3, 6]]);
    m.opening(l, r, 0.5, 1.1, 51.3, 53.8, KIND.louvre);
  });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const r = square(x * 4.35, TOWER_Z + z * 4.35, 1.05, 1.05);
    m.walls(r, 50, 54.6, KIND.tuff);
    r.forEach((a, i) => m.opening(a, r[(i + 1) % 4]!, 0.5, 1.2, 51, 54, KIND.louvre));
    m.walls(grown(r, 0.15), 54.4, 54.8, KIND.red);
    m.lid(grown(r, 0.15), 54.8, KIND.copper);
    m.spire(round(x * 4.35, TOWER_Z + z * 4.35, 1.05, 8), 54.8, 63.2, KIND.copper);
  }
  const [low, mid] = [round(0, TOWER_Z, 4.3, 8, Math.PI / 8), round(0, TOWER_Z, 3.1, 8, Math.PI / 8)];
  m.walls(low, 50.6, 56, KIND.copper, mid);
  m.spire(mid, 56, 77.4, KIND.copper);
  m.box(0, TOWER_Z, 0.07, 0.07, 77, 80, KIND.wood);
  m.box(0, TOWER_Z, 0.7, 0.07, 78.7, 78.85, KIND.wood);
  // steps
  for (let i = 0; i < 3; i++) m.box(0, TOWER_Z - 5.6 - 0.45 * (3 - i), 4.2, 0.6, 0, 0.2 * (i + 1), KIND.tuff);
}

function body(m: Mason): void {
  m.walls(BODY, 0, EAVES - 0.4, KIND.tuff);
  m.walls(grown(BODY, 0.1), 0, 1.2, KIND.red);
  m.walls(grown(BODY, 0.22), EAVES - 0.7, EAVES - 0.2, KIND.red);
  m.walls(grown(BODY, 0.12), EAVES - 0.2, EAVES + 1.05, KIND.rail);
  m.walls([...BODY].reverse(), EAVES - 0.4, EAVES + 1.05, KIND.rail);
  const nave = [-23.4, -17.9, -12.4, -6.9, -1.4, 3.4];
  for (const side of [-1, 1]) {
    const [n, x] = [[side, 0] as P2, side * (HALF - 0.1)];
    for (let i = 0; i + 1 < nave.length; i++) {
      const [z0, z1] = [nave[i]!, nave[i + 1]!];
      const [a, b]: [P2, P2] = side < 0 ? [[x, z0], [x, z1]] : [[x, z1], [x, z0]];
      m.opening(a, b, 0.5, 2.7, 6, 15.6);
      if (i) m.buttress([x, z0], n, EAVES);
    }
  }
  // polygonal ends: a tall window in each face, a buttress on each corner
  const faces: [P2, P2][] = BODY.map((a, i) => [a, BODY[(i + 1) % BODY.length]!]);
  for (const [a, b] of faces) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / len;
    if (a[1] < 3.3 || b[1] < 3.3) continue;
    if (len > 9) continue; // where the side rooms lean on the choir
    if (len > 3) m.opening(a, b, 0.5, Math.min(2.2, len * 0.55), 4.6, 15.8);
    void nx;
  }
  BODY.forEach((q, i) => {
    if (q[1] < 4 || (Math.abs(q[0]) === 6 && q[1] < 20)) return;
    const [a, b] = [BODY[(i + BODY.length - 1) % BODY.length]!, BODY[(i + 1) % BODY.length]!];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz);
    m.buttress(q, [-dz / l, dx / l], EAVES, 0.9, 0.45, 5.4);
  });
  for (const side of [-1, 1]) {
    // porches beside the tower, a round chapel, side doors, the rooms beside the choir, a stair turret
    const room = (x: number, z: number, hx: number, hz: number, high: number, up: number): void => {
      const r = square(x, z, hx, hz);
      m.walls(r, 0, high, KIND.tuff);
      m.walls(grown(r, 0.15), high - 0.35, high, KIND.red);
      m.spire(grown(r, 0.3), high, high + up, KIND.slate);
      r.forEach((a, i) => m.opening(a, r[(i + 1) % 4]!, 0.5, 1.5, high * 0.4, high * 0.84));
    };
    room(side * 8, -26.2, 2.7, 2.8, 13, 5);
    room(side * 13.1, 1.5, 1.4, 2, 7, 2.6);
    room(side * (side < 0 ? 14.2 : 14), 23, 3.2, side < 0 ? 3 : 5, side < 0 ? 7.5 : 9.5, 5);
    room(side * 8.4, 22.5, 2.5, 5, 11, 4);
    const oct = round(side * 14.4, -20.6, 2.5, 8, Math.PI / 8);
    m.walls(oct, 0, 6.5, KIND.tuff);
    m.walls(grown(oct, 0.12), 6.2, 6.6, KIND.red);
    m.spire(oct.map(([x, z]) => [side * 14.4 + (x - side * 14.4) * 1.12, -20.6 + (z + 20.6) * 1.12] as const), 6.6, 12, KIND.slate);
    oct.forEach((a, i) => m.opening(a, oct[(i + 1) % 8]!, 0.5, 1, 2.4, 5.4));
    const stair = round(side * 7, 18.2, 1.5, 8, Math.PI / 8);
    m.walls(stair, 0, 23, KIND.tuff);
    m.walls(grown(stair, 0.18), 19, 19.5, KIND.red);
    m.walls(grown(stair, 0.18), 22.6, 23.1, KIND.red);
    m.spire(stair, 23.1, 29, KIND.red);
    for (let i = 0; i < 8; i += 2) m.pinnacle(stair[i]![0], stair[i]![1], 22.8, 3, 0.16);
  }
}

/** The roof's skin: what burns. Kept apart from the walls, because it is seen from both sides. */
export function roofGeometry(): THREE.BufferGeometry {
  const m = new Mason();
  const slope = (a: P3, b: P3, c: P3, d: P3): void => {
    const [w, h] = [Math.hypot(b[0] - a[0], b[2] - a[2]), Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2])];
    m.quad(a, b, c, d, KIND.roof, [[0, 0], [w, 0], [w, h], [0, h]]);
  };
  const fan = (a: P3, b: P3, top: P3): void => {
    const w = Math.hypot(b[0] - a[0], b[2] - a[2]);
    m.tri(a, b, top, KIND.roof, [[0, 0], [w, 0], [w / 2, Math.hypot((a[0] + b[0]) / 2 - top[0], a[1] - top[1], (a[2] + b[2]) / 2 - top[2])]]);
  };
  const e = EAVES + 0.1;
  const [z0, z1] = [-23.4, 12.5];
  for (const s of [-1, 1]) {
    const [out, end] = [s * (HALF + 0.05), 16.5];
    if (s < 0) slope([out, e, z0], [out, e, end], [0, RIDGE, z1], [0, RIDGE, z0]);
    else slope([out, e, end], [out, e, z0], [0, RIDGE, z0], [0, RIDGE, z1]);
    // the transept
    const tip: P3 = [s * 12, LOW_RIDGE, 10];
    const rim: P2[] = [[11.8, 3.3], [14.7, 4.5], [17.35, 7.55], [17.35, 12.65], [14.7, 15.75], [11.8, 16.9]];
    for (let i = 0; i + 1 < rim.length; i++) {
      const [a, b] = [rim[i]!, rim[i + 1]!];
      if (s > 0) fan([b[0], e, b[1]], [a[0], e, a[1]], tip);
      else fan([-a[0], e, a[1]], [-b[0], e, b[1]], tip);
    }
    const mid: P3 = [0, LOW_RIDGE, 10];
    if (s > 0) {
      slope([11.8, e, 3.3], [0, e, 3.3], mid, tip);
      slope([0, e, 16.9], [11.8, e, 16.9], tip, mid);
    } else {
      slope([0, e, 3.3], [-11.8, e, 3.3], tip, mid);
      slope([-11.8, e, 16.9], [0, e, 16.9], mid, tip);
    }
    // the choir
    const [c0, c1]: [P3, P3] = [[0, LOW_RIDGE, 12], [0, LOW_RIDGE, 27.2]];
    if (s > 0) slope([6.15, e, 27.5], [6.15, e, 12], c0, c1);
    else slope([-6.15, e, 12], [-6.15, e, 27.5], c1, c0);
    const apse: P2[] = [[6.15, 27.5], [5.15, 30.7], [2.25, 33.15]];
    for (let i = 0; i < 2; i++) {
      const [a, b] = [apse[i]!, apse[i + 1]!];
      if (s > 0) fan([b[0], e, b[1]], [a[0], e, a[1]], c1);
      else fan([-a[0], e, a[1]], [-b[0], e, b[1]], c1);
    }
  }
  fan([-2.25, e, 33.15], [2.25, e, 33.15], [0, LOW_RIDGE, 27.2]);
  fan([-(HALF + 0.05), e, 16.5], [HALF + 0.05, e, 16.5], [0, RIDGE, 12.5]);
  return m.build();
}

/** What shows when the skin is gone: rafters, tie beams, and the top of the vaults. */
function inside(m: Mason): void {
  const rod = (a: P3, b: P3, half: number): void => {
    const [d, up] = [new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), new THREE.Vector3(0, 0, 1)];
    const s = new THREE.Vector3().crossVectors(d, Math.abs(d.z) > 0.9 ? up.set(0, 1, 0) : up).normalize().multiplyScalar(half);
    const t = new THREE.Vector3().crossVectors(d, s).normalize().multiplyScalar(half);
    const ends = [a, b].map((q) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [q[0] + s.x * i! + t.x * j!, q[1] + s.y * i! + t.y * j!, q[2] + s.z * i! + t.z * j!] as const));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      m.quad(ends[0]![j]!, ends[0]![i]!, ends[1]![i]!, ends[1]![j]!, KIND.beam);
    }
  };
  const e = EAVES;
  for (let z = -22.6; z < 13; z += 1.9) {
    for (const s of [-1, 1]) rod([s * (HALF - 0.5), e, z], [0, RIDGE - 0.6, z], 0.15);
    rod([-6.2, 23.4, z], [6.2, 23.4, z], 0.13);
    rod([0, e, z], [0, RIDGE - 0.6, z], 0.14);
  }
  for (const s of [-1, 1]) {
    for (const t of [0.33, 0.66]) rod([s * (HALF - 0.6) * (1 - t), e + (RIDGE - e - 0.7) * t, -23.2], [s * (HALF - 0.6) * (1 - t), e + (RIDGE - e - 0.7) * t, 13], 0.14);
    for (let x = 2; x < 11.9; x += 1.9) for (const q of [-1, 1]) rod([s * x, e, 10 + q * 6], [s * x, LOW_RIDGE - 0.5, 10], 0.13);
    for (let z = 17.5; z < 28; z += 1.9) rod([s * 5.6, e, z], [0, LOW_RIDGE - 0.5, z], 0.13);
  }
  rod([0, RIDGE - 0.5, -23.2], [0, RIDGE - 0.5, 12.5], 0.17);
  rod([-12, LOW_RIDGE - 0.4, 10], [12, LOW_RIDGE - 0.4, 10], 0.15);
  rod([0, LOW_RIDGE - 0.4, 13], [0, LOW_RIDGE - 0.4, 27], 0.15);
  m.lid([[-11.8, 17], [11.8, 17], [11.8, -23.4], [-11.8, -23.4]], e - 0.3, KIND.vault);
  m.lid([[-17, 15], [17, 15], [17, 5], [-17, 5]], e - 0.28, KIND.vault);
  m.lid([[-6, 32], [6, 32], [6, 17], [-6, 17]], e - 0.3, KIND.vault);
}

export function churchGeometry(): THREE.BufferGeometry {
  const m = new Mason();
  tower(m);
  body(m);
  inside(m);
  return m.build();
}
