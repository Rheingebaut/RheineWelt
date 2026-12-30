// Level streets (switch `levelStreets`). The terrain grid of 2 m carries the noise of the survey, and roads, kerbs and
// pavements were laid on it: they ripple. Here the ground of every street is put on the plane that fits the street round it
// (some 25 m along it), so that small bumps go and real slopes stay. Only the carriageway is asked: the banks and front gardens
// behind a pavement say nothing about its height. The pavement goes on from the same plane and rises evenly behind the kerb, so
// that it falls towards the gutter by 2 %; beyond its back edge it runs out into the old ground. The same numbers go into the picture, the
// solid ground, the raised pavements and the plan of the street kit. Pure; needs nothing but the tile itself: at the border of a
// tile the old ground stays, because there two tiles must agree.
import type { KerbLine, RoadLine } from '../core/types';
import { boxOf, type Outline } from './openings';
import { atOnce, type Steps } from './tiles/pace';

const STEP = 2;
/** Diagonal of a cell and a little: so far from a street its triangles still reach. */
const CELL = 2.3;
/** Width of the bell that weighs the ground round a point, and how far it is asked, metres. */
const BELL = 8;
const REACH = 14;
/** A difference up to the first is noise and goes; from the second on it is a ramp, a dam or an underpass and stays … */
const NOISE = 0.2;
const SHAPE = 0.45;
/** … unless this share of the carriageway round it agrees on the plane: then a single corner is wrong, not the plane. */
const AGREED = [0.2, 0.4] as const;
/** Corners of the carriageway so far from the plane count for a quarter, metres. */
const FAR_OFF = 0.12;
/** Highest that a kerb, a crown or a pavement lies above the ground it was baked on (LIFT + KERB of tools/bake/roads_geom.py), metres. */
const HIGHEST = 0.14;
/** A pinch of flatness keeps thin pieces of street from tipping over. */
const PINCH = 0.4;
/** Carriageway that is off its plane by more than this, or a corner that would move by more: looked at closely, metres. */
const ODD = 0.12;
/** Ground so far above or below belongs to another street, metres. */
const LEVEL = 1;
/** Bridges and tunnels were set by hand: from their edge, metres: nothing moves, all moves. */
const BY_HAND = [12, 20] as const;
/** Where the ground behind a kerb lies so far off the street's plane it is a bank: level only near the kerb, metres off, metres behind. */
const BANK = [0.5, 1] as const;
const FOOT = [5.5, 3] as const;
/** Deeper paving is a square: only so much of it goes with the street. */
const DEEPEST = 7;
/** From the edge of the tile, metres: nothing changes, all changes. */
const RIM = [0, 6] as const;
/** From a stair that goes down, metres: the same. Its steps end on the old ground. */
const STAIR = [3, 11] as const;
/** Open ground that is drawn beside a street goes so far under carriageway and paving, metres: more than the two ever differ. */
const UNDER = 0.06;
const ON_WHEELS = /^(primary|secondary|tertiary|unclassified|residential|living_street|service)/;

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A pit in the ground beside a stair that goes down goes: so far from its opening wholly, from there on nothing, metres. */
const PIT = [3.5, 5.5] as const;

/** The ground sinks round real stairs, and the game has an opening of its own there: the opening (x, z in turn), and the street round it as a plane: height at the middle of the opening, per metre of x and of z. */
export interface Pit {
  hole: readonly number[];
  plane: readonly number[];
}
/** By how much ground of height `h` at a place rises to the level of the street; never down. */
export function filled(p: Pit, x: number, z: number, h: number): number {
  const c = p.hole;
  const [mx, mz] = [(c[0]! + c[4]!) / 2, (c[1]! + c[5]!) / 2];
  if (Math.abs(x - mx) > 30 || Math.abs(z - mz) > 30) return 0;
  // metres outside of the opening, by its two directions
  const out = ([a, b]: readonly [number, number]): number => {
    const [ux, uz] = [c[b]! - c[a]!, c[b + 1]! - c[a + 1]!];
    const l = Math.hypot(ux, uz);
    return Math.max(0, Math.abs(((x - mx) * ux + (z - mz) * uz) / l) - l / 2);
  };
  const by = p.plane[0]! + p.plane[1]! * (x - mx) + p.plane[2]! * (z - mz) - h;
  return by > 0 ? by * smooth(PIT[1], PIT[0], Math.hypot(out([0, 2]), out([2, 4]))) : 0;
}

/** Where the old ground stays: whole tiles whose banks are shaped by hand (riverside/tile.ts), and round openings in the ground. */
export interface Still {
  tiles: readonly string[];
  round: readonly Outline[];
}

export interface LevelsInput {
  x0: number;
  z0: number;
  size: number;
  /** As in height.bin. */
  heights: Float32Array;
  roads: readonly RoadLine[];
  kerbs: readonly KerbLine[];
  /** Openings in the ground (openings.ts). */
  still?: readonly Outline[];
  /** Pits beside such openings, to be filled. */
  pits?: readonly Pit[];
}

interface Side {
  ax: number;
  az: number;
  ux: number;
  uz: number;
  l: number;
  d0: number;
  d1: number;
}

export class Levels {
  /** The new ground. */
  readonly heights: Float32Array;
  /** Metres by which the ground was moved at most, and at how many corners of the grid. */
  readonly stats = { most: 0, moved: 0, mean: 0 };
  /** What the plane changes, without the rise behind kerbs. */
  private plane: Float32Array;
  /** How far a corner may move (0 … 1): not beside bridges and tunnels. */
  private free: Float32Array;
  private n: number;
  private road: Uint8Array;
  private street: Uint8Array;
  private sides = new Map<number, Side[]>();
  private still: ReturnType<typeof boxOf>[] = [];
  /** Answers of `behind` at the corners of the grid, each asked twice while the ground is worked out; let go afterwards. */
  private corners: ReturnType<Levels['behind']>[] | null;

  constructor(q: LevelsInput);
  /** Only for `making`. */
  constructor(q: LevelsInput, later: true);
  constructor(private q: LevelsInput, later = false) {
    const n = (this.n = q.size / STEP + 1);
    this.plane = new Float32Array(n * n);
    this.heights = q.heights.slice();
    [this.road, this.street, this.free] = [new Uint8Array(n * n), new Uint8Array(n * n), new Float32Array(n * n).fill(1)];
    this.corners = new Array(n * n);
    if (!later) atOnce(this.levelling());
  }

  /** The same as the constructor, in steps. */
  static *making(q: LevelsInput): Steps<Levels> {
    const l = new Levels(q, true);
    yield* l.levelling();
    return l;
  }

  private *levelling(): Steps<void> {
    const { n, q } = this;
    const { x0, z0, size, heights } = q;
    const far = STAIR[1];
    this.still = (q.still ?? []).map(boxOf).filter((b) => b.x1 > x0 - far && b.x0 < x0 + size + far && b.z1 > z0 - far && b.z0 < z0 + size + far);
    for (const k of q.kerbs) {
      if (k.behind !== 'pavement') continue;
      for (let i = 0; i * 2 + 3 < k.line.length; i++) {
        const [ax, az, bx, bz] = [k.line[i * 2]!, k.line[i * 2 + 1]!, k.line[i * 2 + 2]!, k.line[i * 2 + 3]!];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 0.01) continue;
        const s: Side = { ax, az, ux: (bx - ax) / l, uz: (bz - az) / l, l, d0: k.depth[i]!, d1: k.depth[i + 1]! };
        for (let a = Math.floor((Math.min(ax, bx) - 12) / 8); a <= Math.floor((Math.max(ax, bx) + 12) / 8); a++) {
          for (let b = Math.floor((Math.min(az, bz) - 12) / 8); b <= Math.floor((Math.max(az, bz) + 12) / 8); b++) {
            const key = a * 100003 + b;
            const list = this.sides.get(key);
            if (list) list.push(s);
            else this.sides.set(key, [s]);
          }
        }
      }
    }
    yield;
    yield* this.streets();
    yield* this.fit(this.road, this.street);
    this.fill();
    let sum = 0;
    for (let j = 0; j < n; j++) {
      yield;
      for (let i = 0; i < n; i++) {
        const o = j * n + i;
        const by = this.plane[o]! + this.rise(x0 + i * STEP, z0 + j * STEP, this.behindCorner(o));
        if (Math.abs(by) < 1e-4) continue;
        this.heights[o] = heights[o]! + by;
        this.stats.most = Math.max(this.stats.most, Math.abs(by));
        this.stats.moved++;
        sum += Math.abs(by);
      }
    }
    this.stats.mean = this.stats.moved ? sum / this.stats.moved : 0;
    this.corners = null;
  }

  /** Up to the border of the tile: the same numbers come out in the next one. */
  private fill(): void {
    const { n, plane, q: { x0, z0, size, heights, pits } } = this;
    for (const p of pits ?? []) {
      const [xs, zs] = [p.hole.filter((_, i) => i % 2 === 0), p.hole.filter((_, i) => i % 2 === 1)];
      const from = (v: readonly number[], o: number): number => Math.max(0, Math.ceil((Math.min(...v) - PIT[1] - o) / STEP));
      const to = (v: readonly number[], o: number): number => Math.min(n - 1, Math.floor((Math.max(...v) + PIT[1] - o) / STEP));
      if (Math.min(...xs) > x0 + size + PIT[1] || Math.max(...xs) < x0 - PIT[1]) continue;
      for (let j = from(zs, z0); j <= to(zs, z0); j++) for (let i = from(xs, x0); i <= to(xs, x0); i++) {
        const o = j * n + i;
        // two stairs side by side fill the same pit once
        plane[o] = Math.max(plane[o]!, filled(p, x0 + i * STEP, z0 + j * STEP, heights[o]!));
      }
    }
  }

  /** Corners of the grid on carriageways; those on streets as a whole and a cell round them; and how far each may move (0 … 1). */
  private *streets(): Steps<void> {
    const { q, n, road, street, free } = this;
    const near = (ax: number, az: number, bx: number, bz: number, r: number, then: (o: number, d: number) => void): void => {
      const [dx, dz] = [bx - ax, bz - az];
      const long = dx * dx + dz * dz || 1;
      const most = r * r + 1e-6;
      const [i0, i1] = [Math.max(0, Math.ceil((Math.min(ax, bx) - r - q.x0) / STEP)), Math.min(n - 1, Math.floor((Math.max(ax, bx) + r - q.x0) / STEP))];
      const [j0, j1] = [Math.max(0, Math.ceil((Math.min(az, bz) - r - q.z0) / STEP)), Math.min(n - 1, Math.floor((Math.max(az, bz) + r - q.z0) / STEP))];
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const [x, z] = [q.x0 + i * STEP, q.z0 + j * STEP];
          const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / long));
          const px = ax + dx * t - x;
          const pz = az + dz * t - z;
          if (px * px + pz * pz > most) continue; // most corners of the square: seen without the slower exact root
          const d = Math.hypot(px, pz);
          if (d <= r) then(j * n + i, d);
        }
      }
    };
    const each = (line: readonly number[], r: number, then: (o: number, d: number) => void): void => {
      for (let i = 0; i + 3 < line.length; i += 2) near(line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!, r, then);
    };
    for (const r of q.roads) {
      if (!ON_WHEELS.test(r.class) || r.bridge || r.tunnel) continue;
      const half = (r.width ?? 5) / 2;
      each(r.line, half + CELL, (o, d) => {
        street[o] = 1;
        if (d < half) road[o] = 1;
      });
    }
    for (const k of q.kerbs) {
      yield;
      for (let i = 0; i * 2 + 3 < k.line.length; i++) {
        const [ax, az, bx, bz] = [k.line[i * 2]!, k.line[i * 2 + 1]!, k.line[i * 2 + 2]!, k.line[i * 2 + 3]!];
        near(ax, az, bx, bz, Math.min(DEEPEST, Math.max(k.depth[i]!, k.depth[i + 1]!)) + CELL, (o, d) => {
          const [dx, dz] = [q.x0 + (o % n) * STEP - ax, q.z0 + Math.floor(o / n) * STEP - az];
          if (d < CELL || dx * -(bz - az) + dz * (bx - ax) >= 0) street[o] = 1;
        });
      }
    }
    // the kerb knows better than the width on the map what is carriageway
    for (let o = 0; o < n * n; o++) {
      if (o % n === 0) yield;
      const d = street[o] ? this.behindCorner(o)?.d : undefined;
      if (d !== undefined && d > -3) road[o] = d < -0.2 ? 1 : 0;
    }
    // bridges and tunnels were set by hand: nothing moves at their ends
    for (const r of q.roads) if (r.bridge || r.tunnel) each(r.line, (r.width ?? 5) / 2 + BY_HAND[1], (o, d) => (free[o] = Math.min(free[o]!, smooth(...BY_HAND, d - (r.width ?? 5) / 2))));
  }

  /** Height of the carriageway next to a corner: the middle one of the nearest few. None on the slope between two streets on different levels: it stays. */
  private beside(road: Uint8Array, i: number, j: number): number | null {
    const { n, q: { heights } } = this;
    const near: [d: number, h: number][] = [];
    for (let r = 1; r <= 5 && (r <= 3 || near.length < 5); r++) {
      for (let b = Math.max(0, j - r); b <= Math.min(n - 1, j + r); b++) {
        for (let a = Math.max(0, i - r); a <= Math.min(n - 1, i + r); a++) if (road[b * n + a] && (r === 1 || Math.max(Math.abs(a - i), Math.abs(b - j)) === r)) near.push([(a - i) ** 2 + (b - j) ** 2, heights[b * n + a]!]);
      }
    }
    if (!near.length) return null;
    const few = near.sort((a, b) => a[0] - b[0]).slice(0, 5).map((v) => v[1]).sort((a, b) => a - b);
    const own = few[few.length >> 1]!;
    return !road[j * n + i] && near.filter((v) => Math.abs(v[1] - own) > LEVEL).length > 2 ? null : own;
  }

  /** The planes with every corner of the carriageway counting in full: by how much each lies above the ground, and how far the carriageway round it is off (metres, middle). */
  private *quick(road: Uint8Array, street: Uint8Array, bell: readonly number[], R: number): Steps<{ by: Float64Array; odd: Float64Array }> {
    const { n, q: { heights } } = this;
    const [ramp, bowl] = [bell.map((w, d) => w * (d - R)), bell.map((w, d) => w * (d - R) ** 2)];
    const middle = heights[(n * n - 1) / 2]!;
    // All sums over the square are made row by row first, then column by column. A row of the square without carriageway adds
    // nothing, and only what a corner of a street asks for is summed at all.
    const reach = (from: Uint8Array, step: number): Uint8Array => {
      const out = new Uint8Array(n * n);
      for (let o = 0; o < n * n; o++) {
        if (!from[o]) continue;
        const at = step === 1 ? o % n : Math.floor(o / n);
        for (let d = Math.max(-R, -at); d <= Math.min(R, n - 1 - at); d++) out[o + d * step] = 1;
      }
      return out;
    };
    const asked = reach(street, n);
    yield;
    const there = reach(road, 1);
    const rows = function* (each: (o: number, from: number, to: number) => void): Steps<void> {
      for (let o = 0; o < n * n; o++) {
        if (o % n === 0) yield;
        if (asked[o] && there[o]) each(o, Math.max(-R, -(o % n)), Math.min(R, n - 1 - (o % n)));
      }
    };
    const [m0, m1, m2, h0, h1] = [new Float64Array(n * n), new Float64Array(n * n), new Float64Array(n * n), new Float64Array(n * n), new Float64Array(n * n)];
    yield* rows((o, from, to) => {
      let s0 = 0, s1 = 0, s2 = 0, t0 = 0, t1 = 0;
      for (let d = from; d <= to; d++) {
        if (!road[o + d]) continue;
        const h = heights[o + d]! - middle;
        s0 += bell[d + R]!;
        s1 += ramp[d + R]!;
        s2 += bowl[d + R]!;
        t0 += h * bell[d + R]!;
        t1 += h * ramp[d + R]!;
      }
      m0[o] = s0;
      m1[o] = s1;
      m2[o] = s2;
      h0[o] = t0;
      h1[o] = t1;
    });
    const weight = new Float64Array(n * n);
    const by = new Float64Array(n * n);
    for (let o = 0; o < n * n; o++) {
      if (o % n === 0) yield;
      if (!street[o]) continue;
      const j = Math.floor(o / n);
      let s = 0, x = 0, z = 0, xx = 0, zz = 0, xz = 0, h = 0, hx = 0, hz = 0;
      for (let d = Math.max(-R, -j); d <= Math.min(R, n - 1 - j); d++) {
        const k = o + d * n;
        if (!m0[k]) continue;
        const [b0, b1, b2] = [bell[d + R]!, ramp[d + R]!, bowl[d + R]!];
        s += m0[k]! * b0;
        x += m1[k]! * b0;
        z += m0[k]! * b1;
        xx += m2[k]! * b0;
        zz += m0[k]! * b2;
        xz += m1[k]! * b1;
        h += h0[k]! * b0;
        hx += h1[k]! * b0;
        hz += h0[k]! * b1;
      }
      weight[o] = s;
      if (s < 0.05) continue;
      const [mx, mz, mh] = [x / s, z / s, h / s];
      const [vxx, vzz, vxz] = [xx / s - mx * mx + PINCH, zz / s - mz * mz + PINCH, xz / s - mx * mz];
      const [chx, chz] = [hx / s - mx * mh, hz / s - mz * mh];
      const det = vxx * vzz - vxz * vxz;
      by[o] = middle + mh - ((chx * vzz - chz * vxz) / det) * mx - ((chz * vxx - chx * vxz) / det) * mz - heights[o]!;
    }
    // how far the carriageway round each corner is off, by the same bell
    const off = new Float64Array(n * n);
    yield* rows((o, from, to) => {
      let sum = 0;
      for (let d = from; d <= to; d++) if (road[o + d]) sum += Math.abs(by[o + d]!) * bell[d + R]!;
      off[o] = sum;
    });
    const odd = new Float64Array(n * n).fill(1);
    for (let o = 0; o < n * n; o++) {
      if (o % n === 0) yield;
      if (weight[o]! < 0.05) continue;
      const j = Math.floor(o / n);
      let sum = 0;
      for (let d = Math.max(-R, -j); d <= Math.min(R, n - 1 - j); d++) sum += off[o + d * n]! * bell[d + R]!;
      odd[o] = sum / weight[o]!;
    }
    return { by, odd };
  }

  /**
   * The plane that fits the carriageway round every corner of the street best, by weighed least squares. Where the ground does
   * not agree with it (a bank that reaches into the road, a street beside it on another level), once more corner by corner:
   * what lies far off hardly counts then.
   */
  private *fit(road: Uint8Array, street: Uint8Array): Steps<void> {
    const { q: { heights, x0, z0 }, n, plane, free } = this;
    const R = REACH / STEP;
    const bell = Array.from({ length: 2 * R + 1 }, (_, d) => Math.exp(-(((d - R) * STEP) ** 2) / (2 * BELL * BELL)));
    const { by: first, odd } = yield* this.quick(road, street, bell, R);
    const found: number[] = [];
    for (let j = 0; j < n; j++) {
      yield;
      for (let i = 0; i < n; i++) {
        const o = j * n + i;
        const rim = smooth(RIM[0], RIM[1], Math.min(i, j, n - 1 - i, n - 1 - j) * STEP) * this.openings(x0 + i * STEP, z0 + j * STEP);
        if (!street[o] || !free[o] || !rim) continue;
        if (odd[o]! < ODD && Math.abs(first[o]!) < ODD) {
          plane[o] = first[o]! * rim * free[o]!;
          continue;
        }
        const own = this.beside(road, i, j);
        if (own === null) continue;
        found.length = 0;
        for (let b = Math.max(-R, -j); b <= Math.min(R, n - 1 - j); b++) {
          for (let a = Math.max(-R, -i), k = o + b * n + a; a <= Math.min(R, n - 1 - i); a++, k++) if (road[k]) found.push(a, b, heights[k]! - own, bell[a + R]! * bell[b + R]!);
        }
        let [h, gx, gz, near, agree] = [0, 0, 0, 0, 0];
        for (const wide of [LEVEL, FAR_OFF]) {
          let [s, sx, sz, sxx, szz, sxz, sh, shx, shz] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
          [near, agree] = [0, 0];
          for (let k = 0; k < found.length; k += 4) {
            const a = found[k]!;
            const b = found[k + 1]!;
            const v = found[k + 2]!;
            const bellHere = found[k + 3]!;
            const off = (v - h - gx * a - gz * b) / wide;
            const fits = 1 / (1 + off * off) ** 2;
            // what lies on another level altogether is another street
            if (Math.abs(v) < LEVEL) {
              near += bellHere;
              agree += bellHere * fits;
            }
            const w = bellHere * fits;
            s += w; sx += w * a; sz += w * b; sxx += w * a * a; szz += w * b * b; sxz += w * a * b; sh += w * v; shx += w * a * v; shz += w * b * v;
          }
          if (s < 0.05) break;
          const [mx, mz, mh] = [sx / s, sz / s, sh / s];
          const [vxx, vzz, vxz] = [sxx / s - mx * mx + PINCH, szz / s - mz * mz + PINCH, sxz / s - mx * mz];
          const [chx, chz] = [shx / s - mx * mh, shz / s - mz * mh];
          const det = vxx * vzz - vxz * vxz;
          [gx, gz] = [(chx * vzz - chz * vxz) / det, (chz * vxx - chx * vxz) / det];
          h = mh - gx * mx - gz * mz;
        }
        if (!near) continue;
        const by = own + h - heights[o]!;
        const off = Math.abs(by);
        const bank = off > BANK[0] && !road[o] ? smooth(...BANK, off) * (1 - smooth(...FOOT, this.behindCorner(o)?.d ?? 0)) : 0;
        plane[o] = by * Math.max(smooth(...AGREED, agree / near), 1 - smooth(NOISE, SHAPE, off)) * (1 - bank) * rim * free[o]!;
      }
    }
    // beyond the street it runs out within three corners: a slope, no step
    let edge = street.slice();
    for (const part of [0.66, 0.5]) {
      yield;
      const [own, was] = [plane.slice(), edge];
      edge = was.slice();
      for (let j = 1; j < n - 1; j++) {
        for (let i = 1; i < n - 1; i++) {
          const o = j * n + i;
          if (was[o]) continue;
          let [sum, count] = [0, 0];
          for (const k of [o - 1, o + 1, o - n, o + n, o - n - 1, o - n + 1, o + n - 1, o + n + 1]) if (was[k]) [sum, count] = [sum + own[k]!, count + 1];
          if (!count) continue;
          plane[o] = (sum / count) * part;
          edge[o] = 1;
        }
      }
    }
  }

  /** Metres behind the nearest kerb (below 0: in front) and how deep the pavement is there. */
  private behind(x: number, z: number): { d: number; deep: number } | null {
    const near = this.sides.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8));
    if (!near) return null;
    let best = 144;
    let [side, at, on] = [null as Side | null, 0, false];
    for (const s of near) {
      const dx = x - s.ax;
      const dz = z - s.az;
      const t = Math.min(s.l, Math.max(0, dx * s.ux + dz * s.uz));
      const px = dx - s.ux * t;
      const pz = dz - s.uz * t;
      const d2 = px * px + pz * pz;
      if (d2 >= best) continue;
      best = d2;
      side = s;
      at = t;
      on = px * -s.uz + pz * s.ux >= 0;
    }
    return side && { d: Math.sqrt(best) * (on ? 1 : -1), deep: side.d0 + (side.d1 - side.d0) * (at / side.l) };
  }

  /** The same at a corner of the grid. */
  private behindCorner(o: number): ReturnType<Levels['behind']> {
    const known = this.corners?.[o];
    if (known !== undefined) return known;
    const { n, q } = this;
    const k = this.behind(q.x0 + (o % n) * STEP, q.z0 + Math.floor(o / n) * STEP);
    if (this.corners) this.corners[o] = k;
    return k;
  }

  /** Rise of the ground behind a kerb. The baked pavement lies 12 cm above it at the kerb and less behind: together they fall by 2 %. */
  private rise(x: number, z: number, k = this.behind(x, z)): number {
    if (!k || k.d <= 0 || k.deep < 0.5) return 0;
    const d = Math.min(k.d, 5);
    const rim = smooth(RIM[0], RIM[1], Math.min(x - this.q.x0, z - this.q.z0, this.q.x0 + this.q.size - x, this.q.z0 + this.q.size - z));
    return Math.min(0.045 * d, 0.075 + 0.02 * d) * smooth(4, 1, k.d - k.deep) * rim * this.openings(x, z);
  }

  /** 0 at an opening in the ground, 1 away from all of them. */
  private openings(x: number, z: number): number {
    let least = Infinity;
    for (const b of this.still) least = Math.min(least, Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)));
    return least < STAIR[1] ? smooth(STAIR[0], STAIR[1], least) : 1;
  }

  private at(grid: Float32Array, x: number, z: number): number {
    const { n, q } = this;
    const [gx, gz] = [(x - q.x0) / STEP, (z - q.z0) / STEP];
    const [i, j] = [Math.min(n - 2, Math.max(0, Math.floor(gx))), Math.min(n - 2, Math.max(0, Math.floor(gz)))];
    const [a, b] = [Math.min(1, Math.max(0, gx - i)), Math.min(1, Math.max(0, gz - j))];
    const o = j * n + i;
    // the diagonal of the ground (docs/contracts/world.md)
    return a + b <= 1 ? grid[o]! * (1 - a - b) + grid[o + 1]! * a + grid[o + n]! * b : grid[o + n + 1]! * (a + b - 1) + grid[o + 1]! * (1 - b) + grid[o + n]! * (1 - a);
  }

  /** Metres by which paving and carriageway go up at a point: the exact rise, not that of the grid. */
  readonly paving = (x: number, z: number): number => this.at(this.plane, x, z) + this.rise(x, z);
  /** … and what lies on the open ground. */
  readonly open = (x: number, z: number): number => this.at(this.heights, x, z) - this.at(this.q.heights, x, z);
  /** Height of the gutter line, without the rise behind the kerb: for the stones of the kerb. */
  readonly gutter = (x: number, z: number): number => this.at(this.q.heights, x, z) + this.at(this.plane, x, z);

  /**
   * New height of a point of a carriageway or pavement baked at `y`. Where the ground was changed after the streets had been
   * baked, they stand too high in the air: they come down to it.
   */
  readonly laid = (x: number, y: number, z: number): number => {
    const over = y - this.at(this.q.heights, x, z) - HIGHEST;
    return y + this.paving(x, z) - (over > 0 ? over * this.at(this.free, x, z) : 0);
  };

  /**
   * How far the corners of the open ground go down in the picture, metres. A triangle of 2 m that the street covers only in part is drawn
   * whole: from a corner on the carriageway to one that rises behind the kerb it came up through the asphalt as a sharp shard of
   * lawn. `hide` as in terrain_hide.bin. Only for the eye: one drives on `heights`.
   */
  sunk(hide: Uint8Array): Float32Array {
    return atOnce(this.sinking(hide));
  }

  *sinking(hide: Uint8Array): Steps<Float32Array> {
    const { n, road, q: { x0, z0 } } = this;
    const out = new Float32Array(n * n);
    /** What a corner that lies on the street goes down, on the carriageway itself or beside it; below 0: not asked yet. */
    const known = new Float32Array(n * n).fill(-1);
    const paved = (o: number): number => {
      if (known[o]! >= 0) return known[o]!;
      const k = this.street[o] ? this.behind(x0 + (o % n) * STEP, z0 + Math.floor(o / n) * STEP) : null;
      return (known[o] = k && k.d >= 0 && k.deep > 0.5 && k.d < Math.min(k.deep, DEEPEST) ? UNDER : 0);
    };
    for (let j = 0; j < n - 1; j++) {
      yield;
      for (let i = 0; i < n - 1; i++) {
        const [o, k] = [j * n + i, (j * (n - 1) + i) * 2];
        for (const far of [0, 1]) {
          if ((hide[(k + far) >> 3]! >> ((k + far) & 7)) & 1) continue;
          const t = far ? [o + 1, o + n, o + n + 1] : [o, o + 1, o + n];
          const lane = t.some((c) => road[c]);
          if (!t.some((c) => this.street[c])) continue;
          // the border of the tile stays: the next one meets it there
          for (const c of t) if (c % n && c % n < n - 1 && c >= n && c < n * (n - 1)) out[c] = Math.max(out[c]!, road[c] ? UNDER : paved(c) || (this.street[c] ? UNDER / 2 : 0), lane && !road[c] ? this.rise(x0 + (c % n) * STEP, z0 + Math.floor(c / n) * STEP) : 0);
        }
      }
    }
    return out;
  }

  /** Moves the solid pavements ([x, y, z, …]) with the ground. */
  lift(vertices: Float32Array): Float32Array {
    const out = vertices.slice();
    for (let k = 0; k < out.length; k += 3) out[k + 1] = this.laid(out[k]!, out[k + 1]!, out[k + 2]!);
    return out;
  }
}
