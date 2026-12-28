// Draws the tubes between the stations (tubes.ts): lining, track, wire, what hangs on the walls. No lamp lights anything: every
// corner knows how near the lamps are, so that their light lies in pools on wall and floor.
import type * as THREE from 'three';
import { Shape, type Rect, type Rgb } from '../market/shape';
import { PICTURE } from './look';
import { DARK, dim, GREEN, LAMP, paint, PALE, RED, RUST, STEEL, rails, sleepers, STONE, WHITE, YELLOW, lightOf, type Light, type TrackEnd } from './paint';
import type { P3 } from './plan';
import { between, chunks, placeOf, SQUARE, topAt, wallAt, type Chunk, type Panel, type Point, type Run, type Skin, type Spot } from './tubes';

/** What a picture covers, metres along and across; the light is worked out at every so many. */
const COVERS: Record<Skin, { rect: Rect; long: number; wide: number; cell: [number, number]; colour: Rgb }> = {
  cast: { rect: PICTURE.cast, long: 8, wide: 6.4, cell: [2, 1.6], colour: paint(0xb9b6ae) },
  rings: { rect: PICTURE.rings, long: 8, wide: 6.4, cell: [2, 1.6], colour: paint(0xc2c0b8) },
  lid: { rect: PICTURE.lid, long: 4, wide: 3.8, cell: [2, 1.9], colour: paint(0x9a978f) },
  bed: { rect: PICTURE.bed, long: 4, wide: 3.8, cell: [2, 1.9], colour: paint(0xc4bcb0) },
};
/** In a tube: light where no lamp reaches, how strong one is, how far it reaches. */
const LAMPS = { dim: 0.1, strong: 5.5, reach: 11 };
const normal = ([a, b, c]: readonly P3[]): P3 => {
  const [p, q] = [[b![0] - a![0], b![1] - a![1], b![2] - a![2]], [c![0] - a![0], c![1] - a![1], c![2] - a![2]]] as [P3, P3];
  const n: P3 = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

type Corner = [number, number, number, number, number]; // place, along, across
/** What of a flat piece lies between two values of one of its measures. */
function slice(ring: Corner[], k: 3 | 4, from: number, to: number): Corner[] {
  const cut = (list: Corner[], keep: (v: number) => number): Corner[] => list.flatMap((a, i) => {
    const b = list[(i + 1) % list.length]!;
    const [d, e] = [keep(a[k]), keep(b[k])];
    const out: Corner[] = d >= 0 ? [a] : [];
    if (d * e < 0) out.push(a.map((v, j) => v + ((b[j]! - v) * d) / (d - e)) as Corner);
    return out;
  });
  return cut(cut(ring, (v) => v - from), (v) => to - v);
}
const spread = (ring: readonly Corner[], k: 3 | 4): [number, number] => [Math.min(...ring.map((c) => c[k])), Math.max(...ring.map((c) => c[k]))];

function lining(s: Shape, { p, at, skin }: Panel, own: (p: Point) => P3, light: Light): void {
  const { rect, long, wide, cell: [cs, cg], colour } = COVERS[skin];
  const ring = p.map((q, i): Corner => [...own(q), ...at[i]!]);
  const n = normal(ring.map((c): P3 => [c[0], c[1], c[2]]));
  const [s0, s1] = spread(ring, 3);
  for (let i = Math.floor(s0 / cs + 1e-6); i * cs < s1 - 1e-6; i++) {
    const row = slice(ring, 3, i * cs, (i + 1) * cs);
    if (row.length < 3) continue;
    const [g0, g1] = spread(row, 4);
    for (let j = Math.floor(g0 / cg + 1e-6); j * cg < g1 - 1e-6; j++) {
      const piece = slice(row, 4, j * cg, (j + 1) * cg);
      if (piece.length < 3) continue;
      const [ms, mg] = [Math.floor(((i + 0.5) * cs) / long) * long, Math.floor(((j + 0.5) * cg) / wide) * wide];
      const to = (c: Corner): [number, number] => {
        const [u, v] = [(c[3] - ms) / long, (c[4] - mg) / wide].map((q) => Math.min(1, Math.max(0, q))) as [number, number];
        return [rect[0] + (rect[2] - rect[0]) * u, rect[1] + (rect[3] - rect[1]) * v];
      };
      // no two blocks are cast of the same concrete
      const tone = 0.86 + 0.28 * Math.abs(Math.sin(Math.floor(((i + 0.5) * cs) / 8) * 12.9 + Math.round(p[0]![0]) * 0.03));
      const c = dim(colour, skin === 'bed' ? 1 : tone);
      const glow = piece.map((q) => light([q[0], q[1], q[2]], n));
      const uv = piece.map(to);
      for (let k = 1; k + 1 < piece.length; k++) {
        const pick = [0, k, k + 1] as const;
        const [a, b, d] = pick.map((o): P3 => [piece[o]![0], piece[o]![1], piece[o]![2]]) as [P3, P3, P3];
        s.tri(a, b, d, c, pick.map((o) => glow[o]!), pick.flatMap((o) => uv[o]!));
      }
    }
  }
}

/** Metres over the rail. Right wall: cables on their brackets, a duct at the foot; left wall: hand rail, pipe, the way out at its foot. */
const CABLES = [1.5, 1.68, 1.86, 2.04, 2.5, 2.62];
const CABLE = [DARK, DARK, paint(0x4a2b22), DARK, paint(0x2a3440), DARK];
const BRACKETS = 2;
const WAY = 0.55;
const DUCT = 0.34;
/** The wire hangs on a rail under the ceiling, with a holder every so many metres. */
const WIRE = 4.44;
const HOLDERS = 6;
/** Refuges, and plates with the way out and with the kilometres. */
const REFUGE = 40;
const PLATES = 25;

function fittings(s: Shape, { a, b, side }: Run, own: (p: Point) => P3, light: Light, near: boolean): void {
  const long = Math.hypot(b.x - a.x, b.z - a.z);
  if (long < 0.05) return;
  const at = (q: Spot, off: number, up: number): P3 => own(placeOf(q, wallAt(q, side, up) - side * off, up));
  const g = [a, b].map((q) => light(at(q, 0.1, 1.9), [-side * q.rx, 0, -side * q.rz])) as [number, number];
  const low = [a, b].map((q) => light(at(q, 0.4, 0), [0, 1, 0])) as [number, number];
  /** From one line along the wall to another, seen from the tube: `o` = off the wall, `y` = over the rail. */
  const strip = (o0: number, y0: number, o1: number, y1: number, colour: Rgb, f: number, l = g): void => {
    if (side < 0) s.quad(at(a, o0, y0), at(b, o0, y0), at(b, o1, y1), at(a, o1, y1), colour, [l[0] * f, l[1] * f, l[1] * f, l[0] * f]);
    else s.quad(at(b, o0, y0), at(a, o0, y0), at(a, o1, y1), at(b, o1, y1), colour, [l[1] * f, l[0] * f, l[0] * f, l[1] * f]);
  };
  /** Something on the wall at so many metres along, lying flat on it. */
  const every = (step: number, first: number, put: (q: Spot, box: (along: number, y: number, off: number, w: number, h: number, d: number, colour: Rgb, f: number, rect?: Rect) => void, k: number) => void): void => {
    for (let k = Math.ceil((a.s - first) / step); k * step + first < b.s; k++) {
      const q = between(a, b, (k * step + first - a.s) / (b.s - a.s));
      const turn = Math.atan2(-side * q.rx, -side * q.rz);
      put(q, (along, y, off, w, h, d, colour, f, rect) => {
        const [x, py, z] = at(q, off, y);
        s.place(x, py, z, turn);
        const l = light([x, py, z], [-side * q.rx, 0, -side * q.rz]) * f;
        s.box(along, 0, 0, w, h, d, colour, l);
        if (rect) s.quad([along - w / 2, -h / 2, d / 2 + 0.006], [along + w / 2, -h / 2, d / 2 + 0.006], [along + w / 2, h / 2, d / 2 + 0.006], [along - w / 2, h / 2, d / 2 + 0.006], WHITE, l, rect);
        s.place(0, 0, 0);
      }, k);
    }
  };
  if (side === 1 && !near) {
    CABLES.forEach((y, i) => strip(0.22, y - 0.035, 0.22, y + 0.035, CABLE[i]!, 1.8));
    // the duct with its lids
    strip(DUCT, -0.17, DUCT, 0.02, STONE, 0.9, low);
    strip(DUCT, 0.02, 0, 0.02, PALE, 0.75, low);
  } else if (side === 1) {
    every(BRACKETS, 0.4, (_, box) => {
      box(0, 1.77, 0.1, 0.04, 0.66, 0.16, STONE, 0.45);
      box(0, 2.56, 0.1, 0.04, 0.24, 0.16, STONE, 0.45);
    });
    // kilometres, white on black
    every(100, 3, (q, box, k) => {
      box(0, 1.15, 0.05, 0.56, 0.32, 0.03, paint(0x15181a), 1);
      const text = `${Math.floor(k / 10)},${k % 10}`;
      const [x, y, z] = at(q, 0.075, 1.15);
      s.place(x, y, z, Math.atan2(-q.rx, -q.rz));
      [...text].forEach((c, i) => s.quad([-0.21 + i * 0.14, -0.13, 0], [-0.07 + i * 0.14, -0.13, 0], [-0.07 + i * 0.14, 0.13, 0], [-0.21 + i * 0.14, 0.13, 0], WHITE, 0.9, PICTURE.glyph(c)));
      s.place(0, 0, 0);
    });
    // a cabinet now and then
    every(60, 31, (_, box) => {
      box(0, 0.75, 0.17, 0.8, 1.1, 0.3, paint(0x7d8a84), 0.9);
      box(0, 0.75, 0.33, 0.02, 1, 0.01, DARK, 0.6);
    });
  } else if (!near) {
    strip(WAY, -0.17, WAY, 0.03, STONE, 0.9, low);
    strip(WAY, 0.03, 0, 0.03, PALE, 0.8, low);
    // refuges: a dark opening in its frame
    every(REFUGE, 13, (_, box) => {
      box(0, 1.08, 0.04, 1.1, 2.1, 0.08, PALE, 0.8);
      box(0, 1.05, 0.085, 0.86, 1.9, 0.012, DARK, 0.12);
      box(0, 2.24, 0.12, 0.3, 0.07, 0.1, WHITE, 2.4);
    });
    // the way out: it shines by itself
    every(PLATES, 6, (q) => {
      const [x, y, z] = at(q, 0.04, 1.7);
      s.place(x, y, z, Math.atan2(q.rx, q.rz));
      s.quad([-0.28, -0.13, 0], [0.28, -0.13, 0], [0.28, 0.13, 0], [-0.28, 0.13, 0], WHITE, 1.5, PICTURE.escape);
      s.place(0, 0, 0);
    });
  } else {
    strip(WAY, 0.034, WAY - 0.07, 0.034, YELLOW, 1.1, low);
    strip(0.07, 0.98, 0.11, 1.01, STEEL, 1.2);
    strip(0.11, 1.01, 0.07, 1.04, STEEL, 1.5);
    strip(0.03, 0.42, 0.14, 0.48, paint(0x6e2c22), 1);
    strip(0.14, 0.48, 0.03, 0.55, paint(0x9a4030), 1.3);
  }
}

/** The wire on its rail over the middle of the track. */
export function wire(s: Shape, a: TrackEnd, b: TrackEnd, top: (f: number) => number, light: Light): void {
  const at = (e: TrackEnd, off: number, y: number): P3 => [e.p[0] + e.r[0] * off, e.p[1] + y, e.p[2] + e.r[1] * off];
  const [g0, g1] = [a, b].map((e) => light(at(e, 0, 4), [0, -1, 0]) + 0.05) as [number, number];
  const strip = (o0: number, y0: number, o1: number, y1: number, colour: Rgb, f: number): void => s.quad(at(a, o0, y0), at(a, o1, y1), at(b, o1, y1), at(b, o0, y0), colour, [g0 * f, g0 * f, g1 * f, g1 * f]);
  strip(0.045, WIRE, -0.045, WIRE, paint(0x6e4a34), 1);
  strip(-0.045, WIRE, -0.02, WIRE + 0.09, STEEL, 0.5);
  strip(0.02, WIRE + 0.09, 0.045, WIRE, STEEL, 0.5);
  for (let k = Math.ceil((a.s - 2) / HOLDERS); k * HOLDERS + 2 < b.s; k++) {
    const f = (k * HOLDERS + 2 - a.s) / (b.s - a.s);
    const lid = top(f);
    const [x, y, z] = [0, 1, 2].map((i) => a.p[i]! + (b.p[i]! - a.p[i]!) * f) as [number, number, number];
    s.place(x, y, z, Math.atan2(-a.r[1], a.r[0]));
    const g = g0 + (g1 - g0) * f;
    s.box(0, (WIRE + 0.08 + lid) / 2, 0, 0.05, Math.max(0.04, lid - WIRE - 0.08), 0.05, STEEL, g * 0.6);
    s.box(0, WIRE + 0.1, 0, 0.24, 0.05, 0.1, RUST, g * 0.8);
    s.place(0, 0, 0);
  }
}

let lamps: P3[] | null = null;
/** Where they shine from: a hand off the wall. */
const shining = (): P3[] => (lamps ??= [...chunks().values()].flatMap((c) => c.lamps.map(({ at, ux, uz }): P3 => [at[0] + ux * 0.3, at[1] - (ux || uz ? 0 : 0.25), at[2] + uz * 0.3])));

const frameOf = (c: Chunk): { own: (p: Point) => P3; light: Light } => {
  const own = (p: Point): P3 => [p[0] - c.x, p[1], p[2] - c.z];
  const reach = SQUARE / 2 + 34;
  return { own, light: lightOf(shining().filter((l) => Math.abs(l[0] - c.x) < reach && Math.abs(l[2] - c.z) < reach).map(own), LAMPS) };
};
const ends = (own: (p: Point) => P3, a: Spot, b: Spot): [TrackEnd, TrackEnd] => [a, b].map((e) => ({ p: own([e.x, e.y, e.z]), s: e.s, r: [e.rx, e.rz] as const })) as [TrackEnd, TrackEnd];

/** What one sees only from near: sleepers, feet of the rails, what is screwed to the walls. */
export function buildDetail(c: Chunk): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  const { own, light } = frameOf(c);
  for (const r of c.runs) fittings(s, r, own, light, true);
  for (const { a, b } of c.rails) {
    const [p, q] = ends(own, a, b);
    sleepers(s, p, q, light);
    wire(s, p, q, (f) => topAt(between(a, b, f), 0), light);
  }
  return s.geometry();
}

/** What lies in one square, in a frame round its middle. */
export function buildChunk(c: Chunk): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  const { own, light } = frameOf(c);
  for (const p of c.panels) lining(s, p, own, light);
  for (const r of c.runs) fittings(s, r, own, light, false);
  for (const { a, b } of c.rails) rails(s, ...ends(own, a, b), light);
  for (const { at, ux, uz, along } of c.lamps) {
    const wall = ux || uz;
    s.place(at[0] - c.x + ux * 0.09, at[1], at[2] - c.z + uz * 0.09, wall ? Math.atan2(ux, uz) : Math.atan2(-along[1], along[0]));
    s.box(0, 0.06, wall ? -0.02 : 0, 1.3, 0.05, 0.14, STONE, 0.4);
    s.box(0, 0, 0, 1.2, 0.08, 0.09, WHITE, LAMP);
    s.place(0, 0, 0);
  }
  for (const { at, ux, uz, back } of c.signals) {
    s.place(at[0] - c.x + ux * 0.14, at[1], at[2] - c.z + uz * 0.14, Math.atan2(ux, uz));
    s.box(0, 0, 0, 0.34, 0.92, 0.2, DARK, 0.15);
    s.box(0, 0, -0.1 - back / 2, 0.08, 0.08, back + 0.12, STEEL, 0.3);
    // three lamps with their hoods, seen by who comes towards it and by who has passed; the one that is lit: buildLit
    for (const side of [1, -1]) for (const [y, colour] of [[0.29, RED], [0, YELLOW], [-0.29, GREEN]] as const) {
      s.box(side * 0.18, y, 0, 0.03, 0.17, 0.15, colour, 0.12);
      s.box(side * 0.25, y + 0.1, 0, 0.16, 0.02, 0.19, DARK, 0.1);
    }
    s.box(0, -0.62, 0.02, 0.3, 0.2, 0.03, WHITE, 0.7);
    s.place(0, 0, 0);
  }
  return s.geometry();
}

/** The lamps of the signals of a square that are lit, in its frame. */
export function buildLit(c: Chunk, red: ReadonlySet<string> | null): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  for (const { at, ux, uz } of c.signals) {
    s.place(at[0] - c.x + ux * 0.14, at[1], at[2] - c.z + uz * 0.14, Math.atan2(ux, uz));
    const stop = red?.has(`${at[0]} ${at[2]}`) ?? false;
    for (const side of [1, -1]) s.box(side * 0.185, stop ? 0.29 : -0.29, 0, 0.035, 0.18, 0.16, stop ? RED : GREEN, LAMP);
  }
  s.place(0, 0, 0);
  return s.geometry();
}
