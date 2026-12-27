// Fits a carport to its plot: which parts stand where, for any width and depth. Pure. A bigger carport gets more posts,
// boards, tiles and waves, or a longer beam; no part is ever stretched (`size` moves its two halves apart, see build.ts).
// Forms after generated pictures of the usual German kinds; the measures are those of carpenters: posts of 12 to 14 cm,
// rafters every 70 cm, 2.3 m clear height.
import { hash } from '../dressing/geometry';
import type { Carport } from './choose';

type Vec = [number, number, number];
export interface Placement {
  part: string;
  at: Vec;
  /** Turns about y, then x, then z, radians. */
  turn?: Vec;
  /** Finished size in metres; 0 or none = as modelled. */
  size?: Vec;
  /** Only for what may be drawn out: a sheet over its span, grass; tiles by a hair, so that whole ones fit. */
  scale?: Vec;
  /** Linear light, multiplied with the picture. */
  tint: Vec;
}
/** Something solid: middle, half sizes. */
export interface Body {
  at: Vec;
  half: Vec;
}
export interface Layout {
  parts: Placement[];
  bodies: Body[];
  /** Room for a car: middle across, metres across, high, and from the front edge of the roof to the first thing behind. */
  opening: { x: number; width: number; height: number; depth: number };
}
/** Height of the ground at a place in the carport's own axes, over its highest point (so ≤ 0). */
export type Ground = (x: number, z: number) => number;

const Q = Math.PI / 2;
/** Metres between the ground and the lowest beam. */
export const CLEAR = 2.28;

/** The batten of an upright board reaches over the next one. */
const LAP = 0.025;

/** Middles of n equal steps over a length. */
const steps = (length: number, wish: number, least = 1): { n: number; step: number; at: (i: number) => number } => {
  const n = Math.max(least, Math.round(length / wish));
  return { n, step: length / n, at: (i) => ((i + 0.5) / n - 0.5) * length };
};
const times = (c: Vec, k: number): Vec => [c[0] * k, c[1] * k, c[2] * k];

/** Stains and paints, linear, over the grain of the picture. */
const WOODS = { honey: [0.80, 0.46, 0.23], brown: [0.48, 0.27, 0.16], dark: [0.23, 0.13, 0.085], silver: [0.72, 0.66, 0.58], black: [0.062, 0.058, 0.056], green: [0.12, 0.17, 0.10] } satisfies Record<string, Vec>;
const PAINTS = { anthracite: [0.052, 0.062, 0.072], white: [0.78, 0.79, 0.78], grey: [0.33, 0.35, 0.36], green: [0.03, 0.09, 0.055] } satisfies Record<string, Vec>;
const ZINC: Vec = [0.85, 0.87, 0.9];
const FELT: Vec = [0.32, 0.31, 0.30];

/** Parts that have a simple form for far away. */
const SIMPLE = new Set(['timber', 'post', 'steel', 'rail', 'pier', 'slab', 'tube', 'arch']);

class Maker {
  readonly parts: Placement[] = [];
  readonly bodies: Body[] = [];
  readonly W: number;
  readonly D: number;
  /** `plain` = the simple form for far away: whole walls and roofs as boxes. */
  constructor(readonly c: Carport, readonly ground: Ground, readonly plain: boolean) {
    this.W = c.width;
    this.D = c.depth;
  }
  chance(k: number): number {
    return hash(this.c.seed * 211 + k * 17.31, k);
  }
  pick<T>(k: number, of: readonly T[]): T {
    return of[Math.min(of.length - 1, Math.floor(this.chance(k) * of.length))]!;
  }
  put(part: string, at: Vec, tint: Vec, size?: Vec, turn?: Vec, scale?: Vec): void {
    this.parts.push({ part: this.plain && SIMPLE.has(part) ? `${part}0` : part, at, tint, ...(size && { size }), ...(turn && { turn }), ...(scale && { scale }) });
  }
  /** A bar between two points of the same x, y or z; `h` upright, `d` across. */
  bar(part: string, a: Vec, b: Vec, h: number, d: number, tint: Vec): void {
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(dx, dy, dz);
    this.put(part, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], tint, [l, h, d], [Math.atan2(-dz, dx), 0, Math.asin(dy / l)]);
  }
  /** Small things are left out far away. */
  get close(): boolean {
    return !this.plain;
  }

  /** A post from the ground up to `top`; timber on a steel shoe. Returns nothing; it is solid. */
  post(part: 'post' | 'steel' | 'tube' | 'pier', x: number, z: number, top: number, w: number, tint: Vec): void {
    const g = Math.max(-1.2, this.ground(x, z));
    const foot = part === 'post' ? g + 0.05 : g;
    if (part === 'tube') this.put('tube', [x, (foot + top) / 2, z], tint, [0, top - foot, 0]);
    else this.put(part, [x, (foot + top) / 2, z], tint, [w, top - foot, w]);
    if (this.close && part === 'post') this.put('shoe', [x, g, z], [1, 1, 1], [w > 0.13 ? 0.15 : 0, 0, 0]);
    if (this.close && part === 'steel') this.put('foot', [x, g, z], tint);
    this.bodies.push({ at: [x, (g + top) / 2, z], half: [w / 2, (top - g) / 2, w / 2] });
  }

  /** A wall from a to b on the ground plan, seen from both sides: weatherboards, upright boards or ribs. */
  wall(sort: 'board' | 'upright' | 'rib', a: [number, number], b: [number, number], low: number, high: number, tint: Vec, sides: 1 | 2 = 2, thick = 0.024): void {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz);
    if (l < 0.25) return;
    // +x of the part runs from a to b, its face −z looks to the left hand of that way
    const yaw = Math.atan2(-dz, dx);
    const [ux, uz] = [dx / l, dz / l];
    const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const g = Math.max(-1.2, Math.min(this.ground(...a), this.ground(...b)));
    const foot = low + g;
    const h = high - foot;
    this.bodies.push({ at: [mx, foot + h / 2, mz], half: Math.abs(dx) > Math.abs(dz) ? [l / 2, h / 2, Math.max(0.05, thick / 2)] : [Math.max(0.05, thick / 2), h / 2, l / 2] });
    if (this.plain) {
      this.put(sort === 'rib' ? 'slab' : 'timber', [mx, foot + h / 2, mz], times(tint, sort === 'rib' ? 0.88 : 0.9), [l, h, Math.max(0.04, thick)], [yaw, 0, 0]);
      return;
    }
    if (sort === 'board') {
      const s = steps(h, 0.135);
      for (let i = 0; i < s.n; i++) this.put('board', [mx, foot + (i + 0.5) * s.step, mz], times(tint, 0.86 + 0.28 * hash(i, this.c.seed * 40)), [l, 0, 0], [yaw, 0, 0]);
      return;
    }
    const s = steps(l, sort === 'rib' ? 0.1 : 0.14);
    for (let i = 0; i < s.n; i++) {
      const t = s.at(i);
      const shade = sort === 'rib' ? 0.95 + 0.1 * hash(i, 7) : 0.84 + 0.32 * hash(i + a[0] * 3, this.c.seed * 60);
      for (let k = 0; k < (sort === 'rib' ? sides : 1); k++) {
        const out = sort === 'rib' ? (thick / 2) * (k ? 1 : -1) : 0;
        this.put(sort, [mx + ux * t - uz * out, foot + h / 2, mz + uz * t + ux * out], times(tint, shade), [s.step + (sort === 'rib' ? 0 : LAP), h, 0], [yaw + (k ? Math.PI : 0), 0, 0]);
      }
    }
  }

  /** A brace in the corner between a post at (x, z) and the beam over it, reaching `reach` along (dx, dz). */
  brace(x: number, z: number, under: number, dx: number, dz: number, reach: number, tint: Vec): void {
    if (this.plain) return;
    const l = reach * Math.SQRT2;
    // it lies along x, long side down; turned so that it climbs away from the post
    this.put('brace', [x + (dx * reach) / 2, under - reach / 2, z + (dz * reach) / 2], tint, [l, 0, 0], [Math.atan2(-dz, dx), 0, Math.PI / 4]);
  }

  /** Lanes of felt on a roof plane that falls by `fall` towards +x. */
  felt(y: number, fall: number, tint: Vec): void {
    const s = steps(this.D, 1);
    const l = Math.hypot(this.W, fall);
    for (let i = 0; i < s.n; i++) this.put('felt', [0, y, s.at(i)], times(tint, 0.92 + 0.16 * hash(i, this.c.seed)), [l, 0, s.step], [0, 0, -Math.atan2(fall, this.W)]);
  }

  /** Gutter along the +x (`side` 1) or −x edge, and its pipe down the rearmost post. */
  gutter(side: 1 | -1, y: number, postX: number, postZ: number, tint: Vec): void {
    if (this.plain) return;
    const x = side * (this.W / 2 + 0.05);
    const yaw = side > 0 ? -Q : Q; // its open side, −z, looks outwards
    this.put('gutter', [x, y, 0], tint, [this.D - 0.02, 0, 0], [yaw, 0, 0]);
    for (const k of [-1, 1]) this.put('gutter_end', [x, y, k * (this.D / 2 - 0.01)], tint, undefined, [yaw, 0, 0]);
    const s = steps(this.D - 0.3, 0.7);
    for (let i = 0; i <= s.n; i++) this.put('hook', [x, y, (i / s.n - 0.5) * (this.D - 0.3)], tint, undefined, [yaw, 0, 0]);
    const down = x - side * 0.2;
    this.put('neck', [down, y - 0.05, postZ - 0.12], tint, undefined, [yaw, 0, 0]);
    const g = Math.max(-1.2, this.ground(postX, postZ));
    const top = y - 0.44;
    this.put('downpipe', [down, (g + top) / 2, postZ - 0.12], tint, [0, top - g, 0]);
    for (const f of [0.2, 0.8]) this.put('bracket', [down, g + (top - g) * f, postZ - 0.12], tint);
  }

  /** Places of the posts along one side, front to back, `most` metres apart. */
  row(front: number, back: number, most: number): number[] {
    const [a, b] = [-this.D / 2 + front, this.D / 2 - back];
    const n = Math.max(1, Math.ceil((b - a) / most));
    return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  }
}

/** Metres from the edge of the roof to the middle of the posts: further in where the roof may hang over. */
const inset = (shut: boolean, free: number): number => (shut ? 0.09 : free);

/** Everything a carport is made of. `ground` in the carport's own axes. */
export function fitCarport(c: Carport, ground: Ground, plain = false): Layout {
  // every kind is laid out with its walls and gutter to +x; half of them, and all with a house on that side, the other way
  const mirror = c.terrace ? false : c.left === c.right ? hash(c.seed * 61, 6) < 0.5 : c.right;
  const m = mirror ? new Maker({ ...c, left: c.right, right: c.left }, (x, z) => ground(-x, z), plain) : new Maker(c, ground, plain);
  const opening = BUILD[c.kind](m);
  if (mirror) {
    for (const p of m.parts) {
      p.at[0] = -p.at[0];
      if (p.turn) p.turn = [-p.turn[0], p.turn[1], -p.turn[2]];
    }
    for (const b of m.bodies) b.at[0] = -b.at[0];
    opening.x = -opening.x;
  }
  return { parts: m.parts, bodies: m.bodies, opening };
}

/** The way between two rows of posts `thick` metres thick. */
const between = (xs: readonly [number, number], thick: number): { x: number; width: number } => ({ x: (xs[0] + xs[1]) / 2, width: xs[1] - xs[0] - thick });

type Build = (m: Maker) => Layout['opening'];

/** The body two timber kinds share: posts, beams, rafters, braces. Returns heights and places. */
function frame(m: Maker, tint: Vec, w: number, fall: number, over: number): { xs: [number, number]; zs: number[]; beam: number; roof: number } {
  const { W, D, c } = m;
  const xs: [number, number] = [-W / 2 + inset(c.left, over), W / 2 - inset(c.right, over)];
  const zs = m.row(Math.min(0.35, over * 1.6), inset(c.back, 0.14), W > 5 ? 2.4 : 2.9);
  const beam = W > 4.6 ? 0.24 : 0.18;
  const slope = fall / W;
  for (const x of xs) {
    // the beam lies level; the side towards the fall is lower
    const top = CLEAR + beam - slope * (x - xs[1]);
    for (const z of zs) m.post('post', x, z, top - beam, w, times(tint, 0.94 + 0.12 * hash(z, x)));
    m.bar('timber', [x, top - beam / 2, -D / 2 + 0.04], [x, top - beam / 2, D / 2 - 0.04], beam, 0.1, tint);
    for (const [i, z] of zs.entries()) {
      if (i === 0) m.brace(x, z, top - beam, 0, 1, 0.55, tint);
      if (i === zs.length - 1 && zs.length > 1) m.brace(x, z, top - beam, 0, -1, 0.55, tint);
      if (i === 0 || i === zs.length - 1) m.brace(x, z, top - beam, x < 0 ? 1 : -1, 0, 0.5, tint);
    }
  }
  const mid = CLEAR + beam - slope * (0 - xs[1]);
  const deep = W > 4.6 ? 0.2 : 0.14;
  const s = steps(D - 0.12, 0.72);
  if (!m.plain) for (let i = 0; i <= s.n; i++) m.bar('timber', [-W / 2 + 0.04, mid + deep / 2 + fall / 2, (i / s.n - 0.5) * (D - 0.12)], [W / 2 - 0.04, mid + deep / 2 - fall / 2, (i / s.n - 0.5) * (D - 0.12)], deep, 0.07, times(tint, 0.8));
  return { xs, zs, beam, roof: mid + deep };
}

/** Boarding under a roof that falls towards +x, and the simple roof far away. */
function lining(m: Maker, y: number, fall: number, tint: Vec): void {
  const { W, D } = m;
  const s = steps(D, 0.45);
  const lean = -Math.atan2(fall, W);
  if (!m.plain) for (let i = 0; i < s.n; i++) m.put('ceiling', [0, y + 0.002, s.at(i)], times(tint, 0.5 + 0.1 * hash(i, 3)), [W, 0, s.step], [0, 0, lean]);
}

/** Boards round the edge of a roof, from `low` to `high` over the roof plane; `steps` boards, each standing out a little further. */
function fascia(m: Maker, y: number, fall: number, low: number, high: number, tint: Vec, boards: number, out = 0): void {
  const { W, D, c } = m;
  const h = (high - low) / boards;
  for (let i = 0; i < boards; i++) {
    const [mid, o] = [y + low + (i + 0.5) * h, out + 0.013 + i * 0.012];
    const colour = times(tint, 0.92 + 0.14 * hash(i, 5));
    const [x0, x1] = [-W / 2 - (c.left ? 0 : o), W / 2 + (c.right ? 0 : o)];
    for (const k of [-1, 1]) if (k < 0 || !c.back) m.bar('timber', [x0, mid + fall / 2, k * (D / 2 + o)], [x1, mid - fall / 2, k * (D / 2 + o)], h + 0.012, 0.025, colour);
    if (!c.left) m.bar('timber', [-W / 2 - o, mid + fall / 2, -D / 2], [-W / 2 - o, mid + fall / 2, D / 2], h + 0.012, 0.025, colour);
    if (!c.right) m.bar('timber', [W / 2 + o, mid - fall / 2, -D / 2], [W / 2 + o, mid - fall / 2, D / 2], h + 0.012, 0.025, colour);
  }
}

/** Metal strip that closes the edge of a flat roof. */
function rim(m: Maker, y: number, fall: number, out: number, tint: Vec): void {
  const { W, D, c } = m;
  const [x0, x1] = [-W / 2 - (c.left ? 0 : out), W / 2 + (c.right ? 0 : out)];
  for (const k of [-1, 1]) m.bar('rail', [x0, y + fall / 2, k * (D / 2 + (k > 0 && c.back ? 0 : out) - 0.02)], [x1, y - fall / 2, k * (D / 2 + (k > 0 && c.back ? 0 : out) - 0.02)], 0.03, 0.07, tint);
  m.bar('rail', [x0 + 0.02, y + fall / 2, -D / 2], [x0 + 0.02, y + fall / 2, D / 2], 0.03, 0.07, tint);
  m.bar('rail', [x1 - 0.02, y - fall / 2, -D / 2], [x1 - 0.02, y - fall / 2, D / 2], 0.03, 0.07, tint);
}

/** Boards along a side between the two rearmost posts, or all along it. */
function sideWall(m: Maker, sort: 'board' | 'upright', side: -1 | 1, x: number, from: number, to: number, high: number, tint: Vec): void {
  // the face looks outwards: to the right of the carport when walked front to back on its right side
  if (side > 0) m.wall(sort, [x + 0.075, to], [x + 0.075, from], 0.06, high, tint);
  else m.wall(sort, [x - 0.075, from], [x - 0.075, to], 0.06, high, tint);
}

const BUILD: Record<Carport['kind'], Build> = {
  /** Flat roof on timber posts with braces, boarded towards the back. */
  timber(m) {
    const { W, D, c } = m;
    const tint = WOODS[m.pick(1, ['honey', 'brown', 'brown', 'dark', 'silver'] as const)];
    // away from the house; between two walls the roof is level and drains to the front
    const flipFall = c.left && c.right ? 0 : 0.03 * W;
    const f = frame(m, tint, 0.12, flipFall, 0.17);
    const y = f.roof;
    lining(m, y, flipFall, tint);
    fascia(m, y, flipFall, -0.13, 0.09, tint, 2);
    if (m.plain) m.put('slab', [0, y + 0.01, 0], times(FELT, 0.7), [W, 0.12, D], [0, 0, -Math.atan2(flipFall, W)]);
    else m.felt(y + 0.06, flipFall, FELT);
    rim(m, y + 0.1, flipFall, 0.04, [0.10, 0.09, 0.085]);
    const last = f.zs.length - 1;
    const high = y - flipFall / 2 - 0.13; // up to the rafters
    // a boarded bay at the back on the free sides
    const from = f.zs.length > 2 ? f.zs[last - 1]! : Math.max(f.zs[0]! + 0.8, D / 2 - 1.9);
    const sort = m.chance(2) < 0.7 ? 'board' : 'upright';
    if (!c.right && !c.terrace && m.chance(3) < 0.75) sideWall(m, sort, 1, f.xs[1], from, f.zs[last]!, high, tint);
    if (!c.left && m.chance(4) < 0.35) sideWall(m, sort, -1, f.xs[0], from, f.zs[last]!, high, tint);
    if (!c.back && m.chance(5) < (c.terrace ? 0.4 : 0.8)) m.wall(sort, [f.xs[1], f.zs[last]! + 0.075], [f.xs[0], f.zs[last]! + 0.075], 0.06, high, tint);
    if (!c.right) m.gutter(1, y - 0.0 - flipFall / 2 + 0.03, f.xs[1], f.zs[last]!, ZINC);
    return { ...between(f.xs, 0.12), height: CLEAR - 0.05, depth: D - 0.35 };
  },

  /** Black timber under a tiled saddle roof, a shed across the back where there is room. */
  gable(m) {
    const { W, D, c } = m;
    const tint = m.chance(1) < 0.7 ? WOODS.black : WOODS[m.pick(2, ['dark', 'brown', 'green'] as const)];
    const f = frame(m, tint, 0.14, 0, 0.24);
    const eaves = f.roof - 0.02;
    const pitch = 0.42; // 24 degrees
    const run = W / 2;
    const rise = run * Math.tan(pitch);
    const slope = run / Math.cos(pitch);
    const tile: Vec = m.pick(3, [[0.10, 0.10, 0.105], [0.10, 0.10, 0.105], [0.30, 0.10, 0.055], [0.20, 0.085, 0.06]] as Vec[]);
    const along = steps(D, 0.3);
    const up = steps(slope, 0.34);
    for (const side of [-1, 1] as const) {
      const yaw = side > 0 ? -Q : Q; // tiles fall to −z of their own
      const mid: Vec = [(side * run) / 2, eaves + rise / 2, 0];
      if (m.plain) m.put('slab', [mid[0], mid[1] + 0.03, 0], times(tile, 1.2), [D, 0.05, slope], [yaw, -pitch, 0]);
      else {
        for (let i = 0; i < up.n; i++) {
          const s = (i + 0.5) * up.step; // from the ridge down
          for (let j = 0; j < along.n; j++) m.put('pantile', [side * s * Math.cos(pitch), eaves + rise - s * Math.sin(pitch) + 0.02, along.at(j)], times(tile, 0.85 + 0.3 * hash(i * 31 + j, side + 2)), undefined, [yaw, -pitch, 0], [along.step / 0.3, 1, up.step / 0.34]);
        }
        // boards seen from below
        const lanes = steps(slope, 0.45);
        for (let i = 0; i < lanes.n; i++) {
          const s = (i + 0.5) * lanes.step;
          m.put('ceiling', [side * s * Math.cos(pitch), eaves + rise - s * Math.sin(pitch) - 0.005, 0], times(tint, 0.8), [D, 0, lanes.step], [yaw, -pitch, 0]);
        }
      }
      // verge boards, front and back
      for (const z of [-D / 2 - 0.02, D / 2 + 0.02]) m.bar('timber', [0, eaves + rise + 0.0, z], [side * run, eaves + 0.0, z], 0.17, 0.03, times(tint, 1.1));
    }
    if (!m.plain) {
      const s = steps(D, 0.36);
      for (let i = 0; i < s.n; i++) m.put('ridge', [0, eaves + rise + 0.045, s.at(i)], tile, [s.step + 0.02, 0, 0], [Q, 0, 0]);
    }
    // the gables: boards cut to the slope
    for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) {
      const s = steps(W - 0.1, m.plain ? 0.5 : 0.14);
      for (let i = 0; i < s.n; i++) {
        const x = s.at(i);
        const h = rise - Math.abs(x) * Math.tan(pitch) - 0.02;
        if (h > 0.03) m.put(m.plain ? 'timber' : 'upright', [x, eaves + h / 2, z], times(tint, 0.85 + 0.3 * hash(i, 9)), m.plain ? [s.step, h, 0.03] : [s.step + LAP, h, 0], [z < 0 ? 0 : Math.PI, 0, 0]);
      }
    }
    const last = f.zs[f.zs.length - 1]!;
    const top = f.roof - 0.13;
    const shed = D > 6.6 ? Math.min(2.4, D - 4.9) : 0;
    if (shed) {
      const z = last - shed;
      const [x0, x1] = f.xs;
      m.wall('upright', [x0, z], [x1, z], 0.05, top, tint);
      if (!c.left) m.wall('upright', [x0 - 0.08, z], [x0 - 0.08, last], 0.05, top, tint); // see sideWall
      if (!c.right) m.wall('upright', [x1 + 0.08, last], [x1 + 0.08, z], 0.05, top, tint);
      if (!c.back) m.wall('upright', [x1, last + 0.08], [x0, last + 0.08], 0.05, top, tint);
      if (!m.plain) {
        m.put('door', [x0 + (x1 - x0) * 0.68, Math.max(-1.2, m.ground(x0, z)) + 0.05, z - 0.04], times(tint, 1.25));
        const mid = (z + last) / 2;
        if (!c.right) m.put('window', [x1 + 0.12, 1.55, mid], times(tint, 1.6), undefined, [-Q, 0, 0]);
        else if (!c.left) m.put('window', [x0 - 0.12, 1.55, mid], times(tint, 1.6), undefined, [Q, 0, 0]);
      }
    } else if (!c.back) m.wall('upright', [f.xs[1], last + 0.08], [f.xs[0], last + 0.08], 0.05, top, tint);
    return { ...between(f.xs, 0.14), height: CLEAR - 0.05, depth: shed ? last - shed + D / 2 - 0.15 : D - 0.35 };
  },

  /** Thin flat roof on square steel tubes, frosted panes on one side. */
  steel(m) {
    const { W, D, c } = m;
    const paint = PAINTS[m.pick(1, ['anthracite', 'anthracite', 'anthracite', 'grey', 'white', 'green'] as const)];
    const xs: [number, number] = [-W / 2 + inset(c.left, 0.07), W / 2 - inset(c.right, 0.07)];
    const zs = m.row(0.07, inset(c.back, 0.07), W > 4.5 ? 3 : 5.2);
    const [low, high] = [CLEAR + 0.02, CLEAR + 0.2];
    for (const x of xs) for (const z of zs) m.post('steel', x, z, low + 0.01, 0.1, paint);
    const mid = (low + high) / 2;
    for (const k of [-1, 1]) {
      m.bar('rail', [-W / 2, mid, k * (D / 2 - 0.05)], [W / 2, mid, k * (D / 2 - 0.05)], high - low, 0.08, paint);
      m.bar('rail', [k * (W / 2 - 0.05), mid, -D / 2 + 0.09], [k * (W / 2 - 0.05), mid, D / 2 - 0.09], high - low, 0.08, paint);
    }
    // sheet with its folds above, light underside, a pale edge standing over the frame
    const s = steps(D - 0.1, m.plain ? 99 : 0.3);
    const top: Vec = [0.40, 0.42, 0.43];
    for (let i = 0; i < s.n; i++) {
      m.put('deck', [0, high - 0.02, s.at(i)], times(top, 0.95 + 0.1 * hash(i, 2)), [W - 0.08, 0, s.step]);
      if (!m.plain && i) m.bar('rail', [-W / 2 + 0.04, high, s.at(i) - s.step / 2], [W / 2 - 0.04, high, s.at(i) - s.step / 2], 0.045, 0.03, top);
      m.put('deck', [0, high - 0.09, s.at(i)], times([0.62, 0.64, 0.64], 0.97 + 0.06 * (i % 2)), [W - 0.12, 0, s.step], [0, 0, Math.PI]);
    }
    rim(m, high + 0.02, 0, 0.015, times(paint, paint[0] < 0.2 ? 5 : 0.9));
    if (m.close && W > 3) for (let i = 1, n = Math.ceil(D / 2.2); i < n; i++) m.bar('rail', [xs[0], low + 0.04, -D / 2 + (D * i) / n], [xs[1], low + 0.04, -D / 2 + (D * i) / n], 0.09, 0.06, paint);
    // panes between slim bars: on a free side, seldom at the back
    const glass: Vec = [0.52, 0.60, 0.57];
    const panes = (a: [number, number], b: [number, number]): void => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(dx, dz);
      const [n, yaw] = [Math.max(1, Math.round(l / 1.25)), Math.atan2(-dz, dx)];
      const [y0, y1] = [Math.max(-1.2, Math.min(m.ground(...a), m.ground(...b))) + 0.1, low - 0.03];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        m.put('pane', [a[0] + dx * t, (y0 + y1) / 2, a[1] + dz * t], glass, [l / n - 0.04, y1 - y0, 0], [yaw, 0, 0]);
        if (i && m.close) m.put('steel', [a[0] + (dx * i) / n, (y0 + y1) / 2, a[1] + (dz * i) / n], paint, [0.05, y1 - y0 + 0.06, 0.05]);
      }
      for (const y of [y0, y1]) if (m.close) m.bar('rail', [a[0], y, a[1]], [b[0], y, b[1]], 0.05, 0.05, paint);
      m.bodies.push({ at: [(a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2], half: Math.abs(dx) > Math.abs(dz) ? [l / 2, (y1 - y0) / 2, 0.04] : [0.04, (y1 - y0) / 2, l / 2] });
    };
    const ends: [number, number] = [zs[0]! + 0.05, zs[zs.length - 1]! - 0.05];
    if (!c.right && !c.terrace && m.chance(3) < 0.6) panes([xs[1], ends[0]], [xs[1], ends[1]]);
    else if (!c.left && !c.terrace && m.chance(4) < 0.5) panes([xs[0], ends[0]], [xs[0], ends[1]]);
    if (!c.back && m.chance(5) < 0.35) panes([xs[0] + 0.05, ends[1] + 0.05], [xs[1] - 0.05, ends[1] + 0.05]);
    if (m.close) {
      const [x, z] = [c.left ? xs[1] : xs[0], zs[0]!];
      const side = x < 0 ? 1 : -1;
      const g = Math.max(-1.2, m.ground(x, z));
      m.put('downpipe', [x + side * 0.1, (g + low) / 2, z + 0.06], ZINC, [0, low - g, 0]);
      for (const f of [0.15, 0.75]) m.put('bracket', [x + side * 0.1, g + (low - g) * f, z + 0.06], ZINC);
    }
    return { ...between(xs, 0.1), height: CLEAR, depth: D - 0.25 };
  },

  /** Corrugated plastic bent over galvanised tubes. */
  arch(m) {
    const { W, D, c } = m;
    const colour: Vec = m.pick(1, [[0.80, 0.70, 0.26], [0.80, 0.70, 0.26], [0.74, 0.76, 0.68], [0.36, 0.56, 0.40]] as Vec[]);
    const xs: [number, number] = [-W / 2 + inset(c.left, 0.1), W / 2 - inset(c.right, 0.1)];
    const zs = m.row(0.12, 0.12, 2.1);
    const eaves = 2.12;
    const rise = Math.min(0.85, W * 0.25);
    const half = (xs[1] - xs[0]) / 2;
    const at = (xs[0] + xs[1]) / 2;
    for (const x of xs) {
      for (const z of zs) m.post('tube', x, z, eaves + 0.02, 0.06, [1, 1, 1]);
      if (m.close) m.bar('rail', [x, eaves, -D / 2 + 0.05], [x, eaves, D / 2 - 0.05], 0.045, 0.045, [0.42, 0.43, 0.44]);
    }
    const s = steps(D, m.plain ? 0.9 : 0.18);
    // the sheet hangs over the tubes at both sides
    for (let i = 0; i < s.n; i++) m.put('arch', [at, eaves - 0.03, s.at(i)], times(colour, 0.93 + 0.14 * hash(Math.floor(i / 5), m.c.seed * 9)), undefined, undefined, [half + 0.09, rise + 0.03, s.step / 0.18]);
    if (m.close) {
      for (const z of zs) m.put('bow', [at, eaves, z], [1, 1, 1], undefined, undefined, [half, rise, 1]);
      for (const k of [-0.55, 0, 0.55]) m.bar('rail', [at + k * half, eaves + rise * (1 - k * k) ** 0.425 * 0.95 - 0.03, -D / 2 + 0.05], [at + k * half, eaves + rise * (1 - k * k) ** 0.425 * 0.95 - 0.03, D / 2 - 0.05], 0.03, 0.03, [0.30, 0.31, 0.32]);
      for (const z of [zs[0]!, zs[zs.length - 1]!]) {
        m.bar('rail', [xs[0], eaves + 0.05, z], [xs[1], eaves + 0.05, z], 0.03, 0.03, [0.42, 0.43, 0.44]);
        m.put('steel', [at, eaves + 0.05 + rise * 0.45, z], [0.42, 0.43, 0.44], [0.025, rise * 0.88, 0.025]);
      }
    }
    return { ...between(xs, 0.06), height: eaves, depth: D };
  },

  /** Precast concrete of the 1970s: three ribbed walls, a slab with a parapet that rain has blackened. */
  concrete(m) {
    const { W, D, c } = m;
    const tint: Vec = m.pick(1, [[0.92, 0.90, 0.85], [0.80, 0.79, 0.76], [1, 0.95, 0.86]] as Vec[]);
    const t = 0.15;
    const [x0, x1, z0, z1] = [-W / 2 + t / 2, W / 2 - t / 2, -D / 2 + 0.1, D / 2 - t / 2];
    const top = CLEAR + 0.04;
    m.wall('rib', [x0, z0 + 0.08], [x0, z1], 0, top, tint, 2, t);
    m.wall('rib', [x1, z1], [x1, z0 + 0.08], 0, top, tint, 2, t);
    m.wall('rib', [x1 - t / 2, z1], [x0 + t / 2, z1], 0, top, tint, 2, t);
    for (const x of [x0, x1]) m.post('pier', x, z0, top, 0.2, tint);
    if (W > 5) m.post('pier', 0, z0, top, 0.2, tint);
    // the slab: soffit in strips as the boards of its mould left it
    const s = steps(W, 0.5);
    const high = top + 0.34;
    if (!m.plain) for (let i = 0; i < s.n; i++) m.put('slab', [s.at(i), top + 0.06, 0], times(tint, 0.72 + 0.14 * hash(i, 4)), [D - 0.1, 0.12, s.step + 0.004], [Q, 0, 0]);
    else m.put('slab', [0, top + 0.12, 0], times(FELT, 0.8), [W - 0.05, 0.2, D - 0.05]);
    m.felt(high - 0.12, 0, FELT);
    for (const [low, h, o] of [[top, 0.13, 0], [top + 0.14, 0.2, 0.02]] as const) {
      for (const k of [-1, 1]) {
        m.bar('slab', [-W / 2 - o, low + h / 2, k * (D / 2 - 0.05 + o)], [W / 2 + o, low + h / 2, k * (D / 2 - 0.05 + o)], h, 0.12, tint);
        m.bar('slab', [k * (W / 2 - 0.05 + o), low + h / 2, -D / 2], [k * (W / 2 - 0.05 + o), low + h / 2, D / 2], h, 0.12, tint);
      }
    }
    if (m.close) {
      // black runs down from the top edge, uneven, more of them with age
      const runs = (a: Vec, b: Vec, yaw: number, k0: number): void => {
        const q = steps(Math.hypot(b[0] - a[0], b[2] - a[2]), 0.42);
        for (let i = 0; i < q.n; i++) {
          if (hash(i + k0, m.c.seed * 31) > 0.3 + 0.65 * m.c.wear) continue;
          const l = (0.05 + 0.2 * hash(i * 3 + k0, 8)) * (0.35 + 0.65 * m.c.wear);
          const f = (i + 0.5) / q.n;
          m.put(`run${Math.floor(hash(i, k0 + 2) * 3)}`, [a[0] + (b[0] - a[0]) * f, high + 0.001, a[2] + (b[2] - a[2]) * f], tint, undefined, [yaw, 0, 0], [q.step / 0.5, l, 1]);
        }
      };
      const o = 0.046; // 6 mm in front of the parapet
      runs([-W / 2, 0, -D / 2 - o + 0.01], [W / 2, 0, -D / 2 - o + 0.01], 0, 1);
      if (!c.left) runs([-W / 2 - o + 0.01, 0, -D / 2], [-W / 2 - o + 0.01, 0, D / 2], Q, 40);
      if (!c.right) runs([W / 2 + o - 0.01, 0, -D / 2], [W / 2 + o - 0.01, 0, D / 2], -Q, 80);
      for (const k of [-1, 1]) m.bar('rail', [-W / 2, high + 0.005, k * (D / 2 - 0.04)], [W / 2, high + 0.005, k * (D / 2 - 0.04)], 0.02, 0.15, [0.06, 0.06, 0.06]);
    }
    return { ...(W > 5 ? between([x0, 0], 0.2) : between([x0, x1], 0.2)), height: top, depth: D - 0.25 };
  },

  /** Timber under a roof of stonecrop and grass, boarded at the back and on one side, a trellis on the other. */
  green(m) {
    const { W, D, c } = m;
    const tint = WOODS[m.pick(1, ['brown', 'honey', 'dark'] as const)];
    const f = frame(m, tint, 0.13, 0, 0.2);
    const y = f.roof;
    lining(m, y, 0, tint);
    fascia(m, y, 0, -0.12, 0.1, times(tint, 1.15), 1, 0.02);
    rim(m, y + 0.115, 0, 0.05, [0.62, 0.64, 0.66]);
    const [nx, nz] = [steps(W - 0.06, 1), steps(D - 0.06, 1)];
    if (m.plain) m.put('slab', [0, y + 0.13, 0], [0.16, 0.2, 0.07], [W, 0.14, D]);
    else {
      for (let i = 0; i < nx.n; i++) {
        for (let j = 0; j < nz.n; j++) {
          const k = hash(i * 7 + j, m.c.seed * 77);
          m.put(`mat${Math.floor(k * 3)}`, [nx.at(i), y + 0.15, nz.at(j)], times([1, 1, 1], 0.85 + 0.3 * k), [nx.step, 0, nz.step], [0, 0, 0]);
        }
      }
      const n = Math.round(W * D * 4);
      for (let i = 0; i < n; i++) {
        const [a, b, k] = [hash(i, m.c.seed * 11), hash(i + 0.5, m.c.seed * 13), hash(i, 77)];
        // taller towards the back
        m.put(`grass${i % 2}`, [(a - 0.5) * (W - 0.4), y + 0.18, (b - 0.5) * (D - 0.4)], times([1, 1, 1], 0.8 + 0.4 * k), undefined, [k * 6, 0, 0], [1.5, 0.6 + 0.8 * k * k, 1.5]);
      }
      // cushions that lean over the front edge
      const e = steps(W - 0.2, 0.17);
      for (let i = 0; i < 2 * e.n; i++) {
        const k = hash(i, m.c.seed * 19);
        if (k < 0.2) continue;
        m.put('cushion', [e.at(i % e.n) + (k - 0.5) * 0.1, y + 0.19, -D / 2 + (i < e.n ? 0.02 - 0.06 * k : 0.2 + 0.25 * k)], m.pick(30 + i, [[0.34, 0.44, 0.10], [0.44, 0.50, 0.13], [0.40, 0.22, 0.12]] as Vec[]), undefined, [k * 9, 0, 0], [0.7 + 0.5 * k, 0.8 + 0.5 * k, 0.7 + 0.5 * k]);
      }
    }
    const last = f.zs[f.zs.length - 1]!;
    if (!c.back) m.wall('upright', [f.xs[1], last + 0.08], [f.xs[0], last + 0.08], 0.05, y - 0.13, tint);
    const boarded = c.left ? null : m.chance(4) < 0.6;
    if (boarded) sideWall(m, 'upright', -1, f.xs[0], f.zs[0]!, last, y - 0.13, tint);
    if (!c.right && m.close) {
      // trellis from post to post
      const [a, b] = [f.zs.length > 2 ? f.zs[f.zs.length - 2]! : f.zs[0]! + (last - f.zs[0]!) * 0.4, last];
      const [ny, nl] = [steps(CLEAR - 0.35, 0.24), steps(b - a, 0.24)];
      const x = f.xs[1];
      for (let i = 0; i <= ny.n; i++) m.bar('timber', [x + 0.012, 0.2 + i * ny.step, a], [x + 0.012, 0.2 + i * ny.step, b], 0.035, 0.018, tint);
      for (let i = 0; i <= nl.n; i++) m.put('post', [x - 0.012, 0.2 + (CLEAR - 0.35) / 2, a + i * nl.step], tint, [0.018, CLEAR - 0.35, 0.035]);
      m.bodies.push({ at: [x, CLEAR / 2, (a + b) / 2], half: [0.04, CLEAR / 2, (b - a) / 2] });
    }
    // room beside a car: a stand for bicycles
    const stand = W > 4.1 && D > 4.5;
    if (m.close && stand) for (let i = 0; i < 4; i++) m.put('hoop', [f.xs[1] - 0.45, Math.max(-1.2, m.ground(f.xs[1] - 0.45, last - 0.5 - i * 0.5)), last - 0.5 - i * 0.5], [1, 1, 1], undefined, [Q, 0, 0]);
    return { ...between([f.xs[0], f.xs[1] - (stand ? 0.85 : 0)], 0.13), height: CLEAR - 0.05, depth: D - 0.4 };
  },
};
