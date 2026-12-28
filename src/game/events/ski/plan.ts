// The snow track of a ski race in the middle of a town: its line, its snow hills, who stands where. Pure, no three.js.
// Where all of it lies comes from the region (content/ski/). `s` = metres along the track from the first point in the
// direction of the race, `u` = metres to the right of its middle.
export interface SkiPlace {
  /** The middle of the track, x, z, …, a closed loop in the direction of the race. */
  track: number[];
  width: number;
  start: [number, number];
  /** Hills of snow: metres up, on top and down again; `at` = the middle of the top. */
  hills: { at: [number, number]; height: number; up: number; top: number; down: number }[];
  /** Skiers lie at x = `mats` and shoot along −x at the discs; `lanes` = z of each lane. `in`, `out`: where they leave the track and come back. */
  range: { mats: number; targets: number; wall: number; lanes: number[]; in: [number, number]; out: [number, number] };
  /** An oval lying along x. `gate`: where it leaves the track. */
  penalty: { x: number; z: number; straight: number; radius: number; gate: [number, number] };
  arches: { at: [number, number]; text: string; colour: string }[];
  stands: { from: [number, number]; to: [number, number]; rows: number; faces: 'track' | 'north' }[];
  banners: string[];
  /** Masts that stand in the track and are wrapped in mats. */
  posts?: [number, number][];
}

export interface Spot {
  x: number;
  z: number;
  /** Direction of the race here. */
  dx: number;
  dz: number;
}

const wrap = (s: number, n: number): number => ((s % n) + n) % n;

/** A closed line with a point every metre or so. */
export class Loop {
  readonly length: number;
  private step: number;
  private p: Float64Array;
  private n: number;

  constructor(corners: readonly number[]) {
    // Catmull-Rom through the corners, then points at even distances
    const c: [number, number][] = [];
    for (let i = 0; i + 1 < corners.length; i += 2) c.push([corners[i]!, corners[i + 1]!]);
    const at = (i: number): [number, number] => c[wrap(i, c.length)]!;
    const fine: [number, number][] = [];
    for (let i = 0; i < c.length; i++) {
      const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      // parts by the root of the distance: no loops where a long piece meets a short one
      const t = [0, 0, 0, 0];
      [a, b, d, e].forEach((q, k, l) => k && (t[k] = t[k - 1]! + Math.sqrt(Math.hypot(q[0] - l[k - 1]![0], q[1] - l[k - 1]![1]) || 1e-6)));
      const steps = Math.max(2, Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) / 0.5));
      for (let k = 0; k < steps; k++) {
        const x = t[1]! + ((t[2]! - t[1]!) * k) / steps;
        const mix = (u: readonly number[], v: readonly number[], s0: number, s1: number): [number, number] => {
          const f = (x - s0) / (s1 - s0);
          return [u[0]! + (v[0]! - u[0]!) * f, u[1]! + (v[1]! - u[1]!) * f];
        };
        const [p, q, r] = [mix(a, b, t[0]!, t[1]!), mix(b, d, t[1]!, t[2]!), mix(d, e, t[2]!, t[3]!)];
        fine.push(mix(mix(p, q, t[0]!, t[2]!), mix(q, r, t[1]!, t[3]!), t[1]!, t[2]!));
      }
    }
    const far = [0];
    fine.forEach((q, i) => far.push(far[i]! + Math.hypot(fine[(i + 1) % fine.length]![0] - q[0], fine[(i + 1) % fine.length]![1] - q[1])));
    this.length = far[fine.length]!;
    this.n = Math.round(this.length);
    this.step = this.length / this.n;
    this.p = new Float64Array(this.n * 2);
    for (let i = 0, k = 0; i < this.n; i++) {
      while (far[k + 1]! < i * this.step) k++;
      const f = (i * this.step - far[k]!) / (far[k + 1]! - far[k]! || 1);
      const [q, r] = [fine[k]!, fine[(k + 1) % fine.length]!];
      this.p.set([q[0] + (r[0] - q[0]) * f, q[1] + (r[1] - q[1]) * f], i * 2);
    }
  }

  at(s: number, u = 0): Spot {
    const { n, p, step } = this;
    const f = wrap(s, this.length) / step;
    const i = Math.floor(f) % n;
    const [a, b, c, d] = [wrap(i - 1, n), i, (i + 1) % n, (i + 2) % n];
    const t = f - Math.floor(f);
    const way = (k: 0 | 1): number => (p[c * 2 + k]! - p[a * 2 + k]!) * (1 - t) + (p[d * 2 + k]! - p[b * 2 + k]!) * t;
    const len = Math.hypot(way(0), way(1)) || 1;
    const [dx, dz] = [way(0) / len, way(1) / len];
    return { x: p[b * 2]! + (p[c * 2]! - p[b * 2]!) * t - dz * u, z: p[b * 2 + 1]! + (p[c * 2 + 1]! - p[b * 2 + 1]!) * t + dx * u, dx, dz };
  }

  /** The place on the loop nearest to a point. */
  near(x: number, z: number): { s: number; u: number; off: number } {
    let [best, off] = [0, Infinity];
    for (let i = 0; i < this.n; i++) {
      const d = Math.hypot(this.p[i * 2]! - x, this.p[i * 2 + 1]! - z);
      if (d < off) [best, off] = [i, d];
    }
    const q = this.at(best * this.step);
    const along = (x - q.x) * q.dx + (z - q.z) * q.dz;
    return { s: wrap(best * this.step + along, this.length), u: -(x - q.x) * q.dz + (z - q.z) * q.dx, off };
  }
}

/** Metres from a to b along the loop in the direction of the race. */
export const ahead = (a: number, b: number, length: number): number => wrap(b - a, length);

export class SkiPlan {
  readonly loop: Loop;
  readonly penalty: Loop;
  /** Places on the track. */
  readonly start: number;
  readonly rangeIn: number;
  readonly rangeOut: number;
  readonly gate: number;
  private hills: { from: number; up: number; top: number; down: number; height: number }[];

  constructor(readonly place: SkiPlace) {
    this.loop = new Loop(place.track);
    const { x, z, straight, radius: r } = place.penalty;
    const oval: number[] = [];
    // against the clock, as the track itself; eight corners a bend
    for (const [side, mid] of [[1, x + straight / 2], [-1, x - straight / 2]] as const) for (let k = side < 0 && !straight ? 1 : 0; k < (side < 0 && !straight ? 7 : 8); k++) {
      const a = (k / 7) * Math.PI;
      oval.push(mid + side * Math.sin(a) * r, z + side * Math.cos(a) * r);
    }
    this.penalty = new Loop(oval);
    const s = (p: readonly [number, number]): number => this.loop.near(p[0], p[1]).s;
    [this.start, this.rangeIn, this.rangeOut, this.gate] = [s(place.start), s(place.range.in), s(place.range.out), s(place.penalty.gate)];
    this.hills = place.hills.map((h) => ({ from: s(h.at) - h.top / 2 - h.up, up: h.up, top: h.top, down: h.down, height: h.height }));
  }

  /** Metres of snow heaped up here, beyond the plain layer. */
  hill(s: number): number {
    for (const h of this.hills) {
      const d = ahead(h.from, s, this.loop.length);
      if (d < h.up) return h.height * ease(d / h.up);
      if (d < h.up + h.top) return h.height;
      if (d < h.up + h.top + h.down) return h.height * ease(1 - (d - h.up - h.top) / h.down);
    }
    return 0;
  }

  /** Between leaving the track for the range and coming back. */
  atRange(s: number): boolean {
    return ahead(this.rangeIn, s, this.loop.length) < ahead(this.rangeIn, this.rangeOut, this.loop.length);
  }
}

const ease = (t: number): number => t * t * (3 - 2 * t);

/** Heights of the snow along the track, one a metre: over the highest ground across it, without steps, with the hills. */
export function snowLine(plan: SkiPlan, ground: (x: number, z: number) => number | null, layer = 0.14): Float32Array {
  const n = Math.round(plan.loop.length);
  const step = plan.loop.length / n;
  const half = plan.place.width / 2 + 0.3;
  const top = new Float32Array(n);
  let last = 0;
  for (let i = 0; i < n; i++) {
    let y = -Infinity;
    for (const u of [-half, -half / 2, 0, half / 2, half]) {
      const p = plan.loop.at(i * step, u);
      y = Math.max(y, ground(p.x, p.z) ?? -Infinity);
    }
    top[i] = last = y === -Infinity ? last : y;
  }
  const most = top.map((_, i) => Math.max(...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => top[wrap(i + k, n)]!)));
  return most.map((_, i) => {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += most[wrap(i + k, n)]!;
    return sum / 9 + layer + plan.hill(i * step);
  });
}

export interface Fan {
  x: number;
  z: number;
  /** Metres above the ground: the step of a stand. */
  up: number;
  heading: number;
  seed: number;
  /** Works here; everybody else only watches. */
  role?: 'coach' | 'steward' | 'photo' | 'speaker';
}

/** Who watches: rows behind the barriers, thick at the start and the range, thin elsewhere, and the stands full. The same every time. */
export function fans(plan: SkiPlan, free: (x: number, z: number) => boolean): Fan[] {
  const out: Fan[] = [];
  let seed = 11;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { loop, place } = plan;
  const edge = place.width / 2 + 1.25;
  const cells = new Set<string>();
  const taken = (x: number, z: number): boolean => {
    const key = `${Math.round(x / 0.42)} ${Math.round(z / 0.42)}`;
    return cells.has(key) || !cells.add(key);
  };
  // the feet of the arches
  const feet = place.arches.flatMap((a) => [-1, 1].map((k) => loop.at(loop.near(a.at[0], a.at[1]).s, k * (place.width / 2 + 1.15))));
  const inFoot = (x: number, z: number): boolean => feet.some((f) => Math.hypot(f.x - x, f.z - z) < 1.05);
  for (const w of staff(plan)) if (free(w.x, w.z) && !shotOver(place, w.x, w.z) && loop.near(w.x, w.z).off > edge - 0.2) {
    out.push(w);
    for (const dx of [-0.42, 0, 0.42]) for (const dz of [-0.42, 0, 0.42]) taken(w.x + dx, w.z + dz);
  }
  for (let s = 0; s < loop.length; s += 0.72) {
    const near = Math.min(ahead(plan.start - 60, s, loop.length), ahead(plan.rangeIn - 20, s, loop.length)) < 130;
    for (const side of [-1, 1]) {
      // inside at the range and the penalty loop there is nobody: that is where they shoot
      if (side < 0 && plan.atRange(s)) continue;
      for (let row = 0; row < (near ? 3 : 2); row++) {
        if (rnd() > (near ? 0.86 : 0.5) - row * 0.2) continue;
        const u = side * (edge + row * 0.62 + rnd() * 0.2);
        const p = loop.at(s + rnd() * 0.3, u);
        // where two legs of the track lie side by side, nobody stands on the other one, and nobody in anybody
        if (shotOver(place, p.x, p.z) || loop.near(p.x, p.z).off < edge - 0.1 || inFoot(p.x, p.z) || taken(p.x, p.z) || !free(p.x, p.z)) continue;
        out.push({ x: p.x, z: p.z, up: 0, heading: Math.atan2(side * -p.dz, side * p.dx) + (rnd() - 0.5) * 0.7, seed: rnd() });
      }
    }
  }
  for (const t of place.stands) {
    const { rows } = t;
    for (const q of standRows(t, plan)) for (let d = 0.35; d < q.len - 0.3; d += 0.58) {
      if (rnd() > 0.9 || q.row >= rows) continue;
      out.push({ x: q.x + q.ux * d, z: q.z + q.uz * d, up: q.up, heading: q.heading + (rnd() - 0.5) * 0.6, seed: rnd() });
    }
  }
  return out;
}

/** Coaches along the inner barrier, photographers after the finish, stewards at the start, the speaker on his tower. */
export function staff(plan: SkiPlan): Fan[] {
  const { loop, place } = plan;
  const out: Fan[] = [];
  const put = (role: NonNullable<Fan['role']>, s: number, u: number, turn: number, up = 0): void => {
    const p = loop.at(plan.start + s, u + Math.sign(u) * (place.width / 2));
    out.push({ x: p.x, z: p.z, up, heading: Math.atan2(-p.dx, -p.dz) + turn, seed: ((out.length * 37 + 11) % 97) / 97, role });
  };
  // to the left of the track one looks to the right, back to where they come from
  for (const s of [-31, -27.5, -22, -13, -9.4, 24, 31]) put('coach', s, -1.2, -Math.PI / 2 - 0.5);
  for (const [s, u] of [[9.5, -1.25], [10.4, -1.3], [11.6, -1.2], [13, -1.35], [10, 1.2], [11.2, 1.3]] as const) put('photo', s, u, Math.PI + (u < 0 ? 0.3 : -0.3));
  for (const [s, u] of [[-1.5, -1.15], [1.6, 1.2], [-6, 1.3], [-36, -1.2], [38, 1.2]] as const) put('steward', s, u, u < 0 ? -Math.PI / 2 : Math.PI / 2);
  put('speaker', 3.3, -2.65, Math.PI - 0.4, 2.64);
  return out;
}

/** The ground between the mats and the wall, and the penalty loop: nobody stands there. */
export function shotOver(place: SkiPlace, x: number, z: number): boolean {
  const { range, penalty: q } = place;
  const [z0, z1] = [Math.min(...range.lanes) - 3, Math.max(...range.lanes) + 3];
  if (x > range.wall - 16 && x < range.mats + 1 && z > z0 && z < z1) return true;
  return Math.abs(x - q.x) < q.straight / 2 + q.radius + 3 && Math.abs(z - q.z) < q.radius + 3;
}

/** The steps of a stand: where each begins, which way it runs and which way people on it look. */
export function standRows(t: SkiPlace['stands'][number], plan: SkiPlan): { x: number; z: number; ux: number; uz: number; len: number; up: number; row: number; heading: number }[] {
  const len = Math.hypot(t.to[0] - t.from[0], t.to[1] - t.from[1]);
  const [ux, uz] = [(t.to[0] - t.from[0]) / len, (t.to[1] - t.from[1]) / len];
  // away from what they look at
  let [bx, bz] = [-uz, ux];
  if (t.faces === 'north' ? bz < 0 : plan.loop.near(t.from[0] + bx, t.from[1] + bz).off < plan.loop.near(t.from[0], t.from[1]).off) [bx, bz] = [-bx, -bz];
  return Array.from({ length: t.rows }, (_, row) => ({
    x: t.from[0] + bx * (row + 0.4) * 0.75, z: t.from[1] + bz * (row + 0.4) * 0.75, ux, uz, len, up: 0.35 + row * 0.38, row, heading: Math.atan2(bx, bz),
  }));
}

/** Where nobody of the town walks while the event lasts: the track with its fences, the penalty loop, and the range up to its wall. */
export function closedGround({ loop, penalty, place }: SkiPlan): { line: [number, number][]; half: number }[] {
  const round = (l: Loop): [number, number][] => {
    const n = Math.ceil(l.length / 5);
    return Array.from({ length: n + 1 }, (_, i) => {
      const p = l.at(((i % n) * l.length) / n);
      return [p.x, p.z];
    });
  };
  const { mats, wall, lanes } = place.range;
  const [z0, z1] = [Math.min(...lanes), Math.max(...lanes)];
  const mid = (z0 + z1) / 2;
  return [
    { line: round(loop), half: place.width / 2 + 0.9 },
    { line: round(penalty), half: 2 },
    { line: [[mats, mid], [wall, mid]], half: (z1 - z0) / 2 + 1.5 },
  ];
}

/** Outlines (x, z, x, z …) of all that the race needs, a metre wider than it is: the track with the people beside it, tents and tower at the
 * start, the stands, the range and the penalty loop. The furniture of the place goes while the event lasts. */
export function ownGround(plan: SkiPlan): number[][] {
  const { loop, penalty, place } = plan;
  const out: number[][] = [];
  const wide = place.width / 2 + 3.9;
  const band = (s0: number, s1: number, left: number, right: number): void => {
    const n = Math.max(1, Math.ceil((s1 - s0) / 4));
    const side = (u: number): number[][] => Array.from({ length: n + 1 }, (_, i) => {
      const p = loop.at(s0 + ((s1 - s0) * i) / n, u);
      return [p.x, p.z];
    });
    out.push([...side(-left), ...side(right).reverse()].flat());
  };
  // all inside the loop, and strips on its outer side, which is the right one
  out.push(Array.from({ length: Math.ceil(loop.length / 3) }, (_, i) => loop.at(i * 3)).flatMap((p) => [p.x, p.z]));
  for (let s = 0; s < loop.length; s += 24) band(s, Math.min(loop.length, s + 24) + 0.5, 0.5, wide);
  band(plan.start - 30, plan.start + 14, 0.5, place.width / 2 + 10);
  out.push(Array.from({ length: 24 }, (_, i) => penalty.at((i * penalty.length) / 24, 3)).flatMap((p) => [p.x, p.z]));
  const { mats, wall, lanes } = place.range;
  const [z0, z1] = [Math.min(...lanes) - 3, Math.max(...lanes) + 3];
  out.push([wall - 1, z0, mats + 4, z0, mats + 4, z1, wall - 1, z1]);
  for (const t of place.stands) {
    const rows = standRows(t, plan);
    const [a, b] = [rows[0]!, rows[rows.length - 1]!];
    const [bx, bz] = [Math.sin(a.heading), Math.cos(a.heading)]; // backwards
    const corner = (q: typeof a, along: number, back: number): number[] => [q.x + q.ux * along + bx * back, q.z + q.uz * along + bz * back];
    out.push([...corner(a, -1, -1.3), ...corner(a, a.len + 1, -1.3), ...corner(b, b.len + 1, 1.5), ...corner(b, -1, 1.5)]);
  }
  return out;
}
