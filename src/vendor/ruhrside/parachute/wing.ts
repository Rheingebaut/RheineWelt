// The shape of the square canopy, from ruhrside.com: nine cells, filled by the air bit by bit, its edges pulled down by the
// brakes; and the same cloth falling to the ground. Its frame: y up from the harness, +z is ahead, +x is left.
import { clamp, ease, mix, soft } from '../sums';

const PER_CELL = 6;
/** Metres from side to side, from nose to tail, and from the harness to the wing. */
const SPAN = 7;
const DEEP = 2.6;
export const LINE = 4.15;
const HALF_ANGLE = SPAN / 2 / LINE;
export const ACROSS = 55;
const TOP = [0, 0.03, 0.08, 0.16, 0.27, 0.4, 0.55, 0.7, 0.83, 0.93, 1];
const UNDER = [0.02, 0.12, 0.27, 0.42, 0.57, 0.72, 0.85, 1];
const NOSE = ACROSS * (TOP.length + UNDER.length);
const SIDES = NOSE + 2 * ACROSS;
export const POINTS = SIDES + 4 * TOP.length;
/** Middle of the tail on top: the small chute hangs there. */
export const TAIL = 357;
/** For each of the ten seams the points its lines go to, from the front to the tail. */
export const SEAMS = Array.from({ length: 10 }, (_, i) => [1, 2, 4, 5, 7].map((row) => (TOP.length + row) * ACROSS + i * PER_CELL));

const thick = (l: number): number => 0.3 * (l < 0.22 ? 0.8 + 0.2 * Math.sin((l / 0.22) * Math.PI * 0.5) : Math.cos(((l - 0.22) / 0.78) * Math.PI * 0.5) ** 0.9);
const bulge = (i: number): number => {
  const m = (i % PER_CELL) / PER_CELL;
  return 4 * m * (1 - m);
};

/** Which points make its faces, and where they are in the picture of the cloth. */
export function wingFaces(): { index: number[]; uv: Float32Array } {
  const index: number[] = [];
  const uv = new Float32Array(POINTS * 2);
  const sheet = (first: number, wide: number, rows: number, over: boolean): void => {
    for (let r = 0; r + 1 < rows; r++) for (let i = 0; i + 1 < wide; i++) {
      const a = first + r * wide + i;
      const [b, c, d] = [a + 1, a + wide, a + wide + 1];
      index.push(...(over ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  };
  sheet(0, ACROSS, TOP.length, false);
  sheet(ACROSS * TOP.length, ACROSS, UNDER.length, true);
  sheet(NOSE, ACROSS, 2, true);
  sheet(SIDES, TOP.length, 2, true);
  sheet(SIDES + TOP.length * 2, TOP.length, 2, false);
  const put = (i: number, u: number, v: number): void => void ([uv[i * 2], uv[i * 2 + 1]] = [u, v]);
  for (let i = 0; i < ACROSS; i++) {
    const u = i / (ACROSS - 1);
    TOP.forEach((l, r) => put(r * ACROSS + i, u, 1 - 0.46 * l));
    UNDER.forEach((l, r) => put((TOP.length + r) * ACROSS + i, u, 0.46 - 0.46 * l));
    put(NOSE + i, u, 0.53);
    put(NOSE + ACROSS + i, u, 0.47);
  }
  for (let side = 0; side < 2; side++) TOP.forEach((l, n) => {
    for (let i = 0; i < 2; i++) put(SIDES + (side * 2 + i) * TOP.length + n, side ? 0.985 : 0.015, 0.46 - 0.46 * l);
  });
  return { index, uv };
}

/** Its points in flight. `fill` 0 … 1, `left`/`right` brakes 0 … 1, `gust`: how much it flutters. */
export function shapeWing(out: Float32Array, { fill, left, right, t, gust }: { fill: number; left: number; right: number; t: number; gust: number }): void {
  let o = 0;
  const line = LINE * (1 - 0.05 * (1 - fill));
  const put = (i: number, l: number, top: boolean, lower = 0): void => {
    const f = (i / (ACROSS - 1)) * 2 - 1;
    const p = Math.abs(f);
    const full = soft(fill * 1.75 - p * 0.75);
    const slack = 1 - full;
    const b = bulge(i);
    const brake = mix(right, left, soft(f * 1.6 + 0.5));
    const angle = f * HALF_ANGLE * mix(0.07, 1, soft(fill * 1.15 - 0.15 * p));
    const folds = slack * 0.3 * Math.sin(i * 1.9) * (0.4 + l);
    const down = brake * soft((l - 0.55) / 0.45) * (0.35 + 0.65 * Math.min(1, p * 2.4)) * 0.62;
    const flutter = gust * (0.02 + 0.09 * slack) * Math.sin(t * 17 + f * 9 + l * 5) * (0.25 + l * l) + 0.018 * Math.sin(t * 11 + i * 0.9) * l ** 4;
    const high = top ? thick(l) * mix(0.35, 1, full) + b * 0.085 * full * Math.sqrt(Math.max(0, 1 - l)) : -b * 0.055 * full * (1 - l) - lower;
    const r = line + high * (1 - 0.3 * p ** 4) - down + folds + flutter - 0.11 * l;
    const deep = DEEP * mix(0.5, 1, full) * (1 - 0.16 * p ** 5);
    out[o++] = Math.sin(angle) * r;
    out[o++] = Math.cos(angle) * r;
    out[o++] = deep * (0.4 - l) + down * 0.16 - slack * 0.4 * p * l;
  };
  for (const l of TOP) for (let i = 0; i < ACROSS; i++) put(i, l, true);
  for (const l of UNDER) for (let i = 0; i < ACROSS; i++) put(i, l, false);
  for (let i = 0; i < ACROSS; i++) put(i, TOP[0]!, true);
  for (let i = 0; i < ACROSS; i++) put(i, UNDER[0]!, false);
  for (const i of [0, ACROSS - 1]) for (let n = 0; n < 2; n++) for (const l of TOP) put(i, l, !n, n * 0.42 * Math.sin(Math.PI * (0.2 + l * 0.7)) * fill);
}

// ---- the cloth on the ground: 28 × 7 weights on springs
const [WIDE, ROWS] = [28, 7];
const COUNT = WIDE * ROWS;
const STEP = 1 / 60;
const ties: [a: number, b: number, long: number, firm: number][] = [];
for (let r = 0; r < ROWS; r++) for (let i = 0; i < WIDE; i++) for (const [di, dr, firm] of [[1, 0, 1], [0, 1, 1], [1, 1, 0.6], [-1, 1, 0.6], [2, 0, 0.12], [0, 2, 0.12]] as const) {
  const [i2, r2] = [i + di, r + dr];
  if (i2 >= 0 && i2 < WIDE && r2 < ROWS) ties.push([(r * WIDE + i) * 3, (r2 * WIDE + i2) * 3, Math.hypot((di * SPAN) / (WIDE - 1), (dr * DEEP) / (ROWS - 1)), firm * 0.5]);
}

export type Floor = (x: number, z: number, y: number) => number;
interface Point { x: number; y: number; z: number }

export class Cloth {
  private p = new Float32Array(COUNT * 3);
  private was = new Float32Array(COUNT * 3);
  private normal = new Float32Array(COUNT * 3);
  private low = new Float32Array(COUNT).fill(-1e9);
  private asked = new Float32Array(COUNT * 2).fill(1e9);
  private t = 0;
  private left = 0;
  private air = 1;
  still = false;

  /** `points`: those of the wing, in the world. */
  constructor(points: Float32Array, v: readonly [number, number, number], readonly floor: Floor) {
    for (let r = 0; r < ROWS; r++) for (let i = 0; i < WIDE; i++) {
      const at = r / (ROWS - 1);
      let n = 0;
      while (n < UNDER.length - 2 && UNDER[n + 1]! < at) n++;
      const k = clamp((at - UNDER[n]!) / (UNDER[n + 1]! - UNDER[n]!), 0, 1);
      const column = Math.round((i / (WIDE - 1)) * (ACROSS - 1));
      for (let l = 0; l < 3; l++) {
        const from = (row: number): number => points[((TOP.length + row) * ACROSS + column) * 3 + l]!;
        const o = (r * WIDE + i) * 3 + l;
        this.p[o] = mix(from(n), from(n + 1), k);
        this.was[o] = this.p[o]! - v[l]! * STEP * (1 + 0.25 * (at - 0.5)) - Math.sin(i * 12.9 + r * 78.2 + l * 37.7) * 0.004;
      }
    }
  }

  /** True when it has moved. `held`: the harness its lines still hang on; `body`: feet of the one it falls around. */
  update(dt: number, held: Point | null, body: Point | null): boolean {
    if (this.still) return false;
    this.left = Math.min(this.left + dt, 4 * STEP);
    const moved = this.left >= STEP;
    for (; this.left >= STEP; this.left -= STEP) this.step(held, body);
    return moved;
  }

  private step(held: Point | null, body: Point | null): void {
    const { p, was, normal, low, asked } = this;
    this.t += STEP;
    this.air += (0.13 - this.air) * ease(1.7, STEP);
    this.normals();
    for (let e = 0, o = 0; e < COUNT; e++, o += 3) {
      const v = [0, 1, 2].map((l) => (p[o + l]! - was[o + l]!) / STEP) as [number, number, number];
      const through = v[0] * normal[o]! + v[1] * normal[o + 1]! + v[2] * normal[o + 2]!;
      const drag = Math.min(0.85, Math.abs(through) * 1.15 * STEP * 3);
      for (let l = 0; l < 3; l++) {
        const next = (v[l]! - normal[o + l]! * through * drag) * (1 - 0.35 * STEP) - (l === 1 ? 9.81 * STEP : 0);
        was[o + l] = p[o + l]!;
        p[o + l]! += next * STEP;
      }
      if ((p[o]! - asked[e * 2]!) ** 2 + (p[o + 2]! - asked[e * 2 + 1]!) ** 2 > 0.04) {
        asked[e * 2] = p[o]!;
        asked[e * 2 + 1] = p[o + 2]!;
        low[e] = this.floor(p[o]!, p[o + 2]!, p[o + 1]!) + 0.035 + 0.05 * Math.abs(Math.sin(e * 7.3));
      }
    }
    for (let round = 0; round < 5; round++) {
      for (const [a, b, long, firm] of ties) {
        const [x, y, z] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
        const l = Math.sqrt(x * x + y * y + z * z) || 1e-6;
        if (l < long && firm < 0.1) continue;
        const k = ((l - long) / l) * firm * (l < long ? 0.65 : 1);
        p[a]! += x * k; p[a + 1]! += y * k; p[a + 2]! += z * k;
        p[b]! -= x * k; p[b + 1]! -= y * k; p[b + 2]! -= z * k;
      }
      for (let e = 0, o = 0; e < COUNT; e++, o += 3) {
        if (p[o + 1]! < low[e]!) {
          p[o + 1] = low[e]!;
          was[o]! += (p[o]! - was[o]!) * 0.35;
          was[o + 2]! += (p[o + 2]! - was[o + 2]!) * 0.35;
          was[o + 1] = p[o + 1]!;
        }
        if (held) {
          const [x, y, z] = [p[o]! - held.x, p[o + 1]! - held.y, p[o + 2]! - held.z];
          const l = Math.sqrt(x * x + y * y + z * z);
          if (l > 4.4) {
            const k = (0.5 * (l - LINE - 0.25)) / l;
            p[o]! -= x * k; p[o + 1]! -= y * k; p[o + 2]! -= z * k;
          }
        }
        if (!body || p[o + 1]! > body.y + 2 || p[o + 1]! < body.y + 0.15) continue;
        const [x, z] = [p[o]! - body.x, p[o + 2]! - body.z];
        const l = Math.hypot(x, z);
        if (l < 0.45 && l > 1e-4) {
          p[o]! += (x / l) * (0.45 - l);
          p[o + 2]! += (z / l) * (0.45 - l);
        }
      }
    }
    let way = 0;
    for (let o = 0; o < COUNT * 3; o += 3) way += Math.hypot(p[o]! - was[o]!, p[o + 1]! - was[o + 1]!, p[o + 2]! - was[o + 2]!);
    if ((way / COUNT / STEP < 0.09 && this.t > 2) || this.t > 9) this.still = true;
  }

  private normals(): void {
    const { p, normal } = this;
    for (let r = 0, o = 0; r < ROWS; r++) for (let i = 0; i < WIDE; i++, o += 3) {
      const a = (r * WIDE + Math.max(0, i - 1)) * 3;
      const b = (r * WIDE + Math.min(WIDE - 1, i + 1)) * 3;
      const c = (Math.max(0, r - 1) * WIDE + i) * 3;
      const d = (Math.min(ROWS - 1, r + 1) * WIDE + i) * 3;
      const [lx, ly, lz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
      const [fx, fy, fz] = [p[d]! - p[c]!, p[d + 1]! - p[c + 1]!, p[d + 2]! - p[c + 2]!];
      const [x, y, z] = [fy * lz - fz * ly, fz * lx - fx * lz, fx * ly - fy * lx];
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      normal[o] = x / l;
      normal[o + 1] = y / l;
      normal[o + 2] = z / l;
    }
  }

  /** Lays the points of the wing over it, seen from (x, y, z). */
  lay(out: Float32Array, x: number, y: number, z: number): void {
    const { p, normal, air } = this;
    let o = 0;
    const put = (i: number, along: number, high: number): void => {
      const u = Math.min(WIDE - 1.001, (i / (ACROSS - 1)) * (WIDE - 1));
      const v = Math.min(ROWS - 1.001, along * (ROWS - 1));
      const [iu, iv] = [Math.floor(u), Math.floor(v)];
      const [m, h] = [u - iu, v - iv];
      const a = (iv * WIDE + iu) * 3;
      const [b, c, d] = [a + 3, a + WIDE * 3, a + WIDE * 3 + 3];
      const of = (e: Float32Array, l: number): number => e[a + l]! * (1 - m) * (1 - h) + e[b + l]! * m * (1 - h) + e[c + l]! * (1 - m) * h + e[d + l]! * m * h;
      out[o++] = of(p, 0) + of(normal, 0) * high - x;
      out[o++] = of(p, 1) + Math.max(of(normal, 1) * high, high > 0 ? 0.004 : -0.02) - y;
      out[o++] = of(p, 2) + of(normal, 2) * high - z;
    };
    for (const l of TOP) for (let i = 0; i < ACROSS; i++) put(i, l, (thick(l) + 0.09 * bulge(i)) * air + 0.012);
    for (const l of UNDER) for (let i = 0; i < ACROSS; i++) put(i, l, -0.05 * bulge(i) * air * (1 - l));
    for (let i = 0; i < ACROSS; i++) put(i, 0, thick(0) * air + 0.012);
    for (let i = 0; i < ACROSS; i++) put(i, UNDER[0]!, -0.05 * bulge(i) * air);
    for (const i of [0, ACROSS - 1]) for (let n = 0; n < 2; n++) for (const l of TOP) put(i, l, n ? -0.4 * air : thick(l) * air + 0.012);
  }
}
