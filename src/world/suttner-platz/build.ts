// Builds the shapes of the square behind the station, in the frame of its passage: x = t, z = u, y above the sea.
import * as THREE from 'three';
import { mix, seen, sheet } from '../main-station/build';
import { geometryOf } from '../meshes';
import { rgb, Shape, type Rect, type Rgb } from '../market/shape';
import { PICTURE } from './look';
import { ARCADES, BAY, clip, floorAt, FOOT, FRAME, GROUND, HALL, HOUSES, inset, LOOK, MAP, mitres, OUT, PAVING, PLINTH, PLINTHS, posts, RIM, SECTION, STOREY, strips, WALLS, YARD, type P2, type Wall, type Way } from './plan';

type P3 = [number, number, number];
const PLAIN: Rgb = [1, 1, 1];
const PAINT = rgb(0xe6e6e0);
const SHADE = rgb(0xb8b7b0);
const ROOFING = rgb(0x8d8880);
const IRON = rgb(0x43484b);
const EARTH = rgb(0x4a3a2a);
const UP: P3 = [0, 1, 0];
const DOWN: P3 = [0, -1, 0];
const dice = (a: number, b: number): number => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
/** A part of a rectangle of the picture, by shares. */
const part = (r: Rect, u0: number, v0: number, u1: number, v1: number): Rect => [r[0] + (r[2] - r[0]) * u0, r[1] + (r[3] - r[1]) * v0, r[0] + (r[2] - r[0]) * u1, r[1] + (r[3] - r[1]) * v1];
/** Metres the picture of the stone covers. */
const STONE = [4.8, 2.4] as const;

/** Flat things on an upright wall from a to b, left to right for who stands before it: metres along it, heights, and how far before (or, below 0, behind) it. */
type Put = (x0: number, x1: number, y0: number, y1: number, colour: Rgb, glow?: number, rect?: Rect, off?: number) => void;
function onWall(s: Shape, a: P2, b: P2): { put: Put; long: number; at: (x: number, y: number, off: number) => P3; n: P2 } {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [dt, du] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const n: P2 = [-du, dt];
  const at = (x: number, y: number, off: number): P3 => [a[0] + dt * x + n[0] * off, y, a[1] + du * x + n[1] * off];
  const put: Put = (x0, x1, y0, y1, colour, glow = 0, rect, off = 0) => {
    if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3) return;
    s.quad(at(x0, y0, off), at(x1, y0, off), at(x1, y1, off), at(x0, y1, off), colour, glow, rect);
  };
  return { put, long, at, n };
}
/** Plates of stone, in pieces no larger than the picture. */
function plates(put: Put, x0: number, x1: number, y0: number, y1: number, colour: Rgb = PLAIN, off = 0): void {
  for (let y = y0; y < y1 - 1e-3; y += STONE[1]) for (let x = x0; x < x1 - 1e-3; x += STONE[0]) {
    const [w, h] = [Math.min(STONE[0], x1 - x), Math.min(STONE[1], y1 - y)];
    put(x, x + w, y, y + h, colour, 0, part(PICTURE.stone, 0, 0, w / STONE[0], h / STONE[1]), off);
  }
}

const SILL = 1.35;
const LINTEL = 0.12;
const PIER = 0.42;
const DEEP = 0.2;
/** How many of the upper floors are white, bay by bay: the steps on the fronts. */
const STEPS = [1, 1, 2, 2, 3, 3, 2, 2] as const;

function wall(s: Shape, w: Wall): void {
  const { put, long, at } = onWall(s, w.a, w.b);
  const top = w.y1;
  // the edge of the roof, seen from both sides
  plates(put, 0, long, top, top + 0.5);
  s.quad(at(long, top, -0.02), at(0, top, -0.02), at(0, top + 0.5, -0.02), at(long, top + 0.5, -0.02), SHADE);
  const low = w.house.part === 'low';
  const base = GROUND;
  const n = Math.max(1, Math.round(long / BAY));
  const wide = long / n;
  if (long < 2.4 && !low) return plates(put, 0, long, w.y0, top);
  // the ground floor
  const hall = Math.min(top, base + HALL);
  if (w.y0 < hall) for (let i = 0; i < n; i++) {
    const [x0, x1] = [i * wide, (i + 1) * wide];
    if (!w.front && !low) {
      plates(put, x0, x1, w.y0, hall);
      continue;
    }
    put(x0, x1, w.y0, base + 0.45, SHADE, 0, part(PICTURE.granite, 0, 0, 1, 0.8));
    put(x0, x1, base + 0.45, base + 3.3, PLAIN, 0.9, PICTURE.shop);
    plates(put, x0, x1, base + 3.3, hall);
  }
  if (low) return;
  const floors = Math.floor((top - Math.max(w.y0, hall) + 0.05) / STOREY);
  const from = Math.max(w.y0, hall);
  for (let j = 0; j < floors; j++) for (let i = 0; i < n; i++) {
    const [x0, x1, y] = [i * wide, (i + 1) * wide, from + j * STOREY];
    const [sill, head] = [y + SILL, y + STOREY - LINTEL];
    const white = floors - j <= STEPS[(i + Math.round(Math.abs(w.a[0]))) % STEPS.length]!;
    const [a, b] = [x0 + PIER, x1 - PIER];
    if (white) {
      put(x0, x1, y, sill, PAINT);
      put(x0, a, sill, y + STOREY, PAINT);
      put(b, x1, sill, y + STOREY, PAINT);
    } else {
      plates(put, x0, x1, y, sill);
      plates(put, x0, a, sill, y + STOREY);
      plates(put, b, x1, sill, y + STOREY);
    }
    put(a, b, head, y + STOREY, white ? PAINT : PLAIN, 0, white ? undefined : part(PICTURE.stone, 0, 0, 0.7, 0.05));
    // somebody works late behind every fifth of them
    const roll = dice(i + w.a[0], j + w.a[1]);
    put(a, b, sill, head, PLAIN, roll < 0.2 ? 0.9 : 0, roll > 0.62 ? PICTURE.blinds : PICTURE.window, -DEEP);
    // the way into the wall: sill and both sides
    s.quad(at(a, sill, 0), at(b, sill, 0), at(b, sill, -DEEP), at(a, sill, -DEEP), PAINT);
    s.quad(at(a, sill, 0), at(a, sill, -DEEP), at(a, head, -DEEP), at(a, head, 0), PAINT);
    s.quad(at(b, sill, -DEEP), at(b, sill, 0), at(b, head, 0), at(b, head, -DEEP), PAINT);
    s.quad(at(a, head, -DEEP), at(b, head, -DEEP), at(b, head, 0), at(a, head, 0), SHADE);
  }
  plates(put, 0, long, from + floors * STOREY, top);
}

/** An outline as level triangles, seen from above (or from below). */
function level(s: Shape, ring: readonly P2[], y: (t: number) => number, colour: Rgb, to: P3 = UP): void {
  for (const f of flatten(ring)) {
    const [a, b, c] = f.map(([t, u]): P3 => [t, y(t), u]) as [P3, P3, P3];
    tri(s, a, b, c, to, colour);
  }
}
const flatten = (ring: readonly P2[]): [P2, P2, P2][] => THREE.ShapeUtils.triangulateShape(ring.map(([t, u]) => new THREE.Vector2(t, u)), []).map((f) => f.map((i) => ring[i]!) as [P2, P2, P2]);
function tri(s: Shape, a: P3, b: P3, c: P3, to: P3, colour: Rgb, uv?: readonly number[]): void {
  const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  if (Math.abs(ny) < 1e-7) return;
  if (ny * to[1] > 0) s.tri(a, b, c, colour, 0, uv);
  else s.tri(a, c, b, colour, 0, uv && [uv[0]!, uv[1]!, uv[4]!, uv[5]!, uv[2]!, uv[3]!]);
}

/** The roofs, for the eye and for who lands on them. */
export const roofs = (): [P3, P3, P3][] => [
  ...HOUSES.flatMap((h) => flatten(h.ring).map((f) => f.map(([t, u]): P3 => [t, GROUND + h.h, u]) as [P3, P3, P3])),
  ...flatten(STATION).map((f) => f.map(([t, u]): P3 => [t, GROUND + LOOK.station.high, u]) as [P3, P3, P3]),
];
const STATION: readonly P2[] = [[LOOK.station.t, LOOK.station.u[0]], [LOOK.station.t, LOOK.station.u[1]], [LOOK.station.back, LOOK.station.u[1]], [LOOK.station.back, LOOK.station.u[0]]];

/** The paving in triangles, each with its place in the picture. */
export function paving(): { p: [P3, P3, P3]; uv: number[] }[] {
  const out: { p: [P3, P3, P3]; uv: number[] }[] = [];
  const r = PICTURE.paving;
  for (const f of flatten(YARD)) {
    const [t, u] = [f.map((p) => p[0]), f.map((p) => p[1])];
    // where the height bends there is an edge too
    const cuts = [...new Set([-103, -108, ...Array.from({ length: 30 }, (_, i) => -96 - i * PAVING)])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [t0, t1] = [cuts[i]!, cuts[i + 1]!];
      if (t1 < Math.min(...t) || t0 > Math.max(...t)) continue;
      const strip = clip(clip(f, 0, t0, 1), 0, t1, -1);
      const cell = Math.floor((t0 + 1e-6) / PAVING);
      for (let j = Math.floor(Math.min(...u) / PAVING); j * PAVING < Math.max(...u); j++) {
        const piece = clip(clip(strip, 1, j * PAVING, 1), 1, (j + 1) * PAVING, -1);
        for (let k = 1; k + 1 < piece.length; k++) {
          const three = [piece[0]!, piece[k]!, piece[k + 1]!];
          const share = (v: number, c: number): number => Math.min(1, Math.max(0, v / PAVING - c));
          out.push({
            p: three.map(([a, b]): P3 => [a, floorAt(a), b]) as [P3, P3, P3],
            uv: three.flatMap(([a, b]) => [r[0] + (r[2] - r[0]) * share(b, j), r[1] + (r[3] - r[1]) * share(a, cell)]),
          });
        }
      }
    }
  }
  return out;
}

/** Everything seen from afar: houses, gates, the back of the station, roofs, paving. */
export function buildHouses(): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  for (const w of WALLS) wall(s, w);
  for (const [a, b, c] of roofs()) tri(s, a, b, c, UP, ROOFING);
  for (const { p, uv } of paving()) tri(s, ...p, UP, PLAIN, uv);
  for (const q of strips()) {
    const [a, b, c, d] = q;
    const n = 4;
    const at = (f: number): [P3, P3] => [[0, 1, 2].map((k) => a[k]! + (d[k]! - a[k]!) * f) as P3, [0, 1, 2].map((k) => b[k]! + (c[k]! - b[k]!) * f) as P3];
    for (let i = 0; i < n; i++) {
      const [[e, f], [g, h]] = [at(i / n), at((i + 1) / n)];
      seen(s, [e, f, h, g], UP, PLAIN, 0, part(PICTURE.paving, 0.05, 0.05, 1, 0.75));
    }
  }
  for (const w of LOOK.ways) if (w.kind === 'arch') arch(s, w);
  else passage(s, w);
  station(s);
  return s.geometry();
}

/** A low way out under a house: two walls and a ceiling with lamps. */
function passage(s: Shape, w: Way): void {
  const [[a, b], [c, d]] = [w.front, w.back];
  const y = floorAt((a[0] + b[0]) / 2);
  const mid: P2 = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
  for (const [p, q] of [[a, c], [b, d]] as const) {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const [e, f] = [mix(p, q, i / n), mix(p, q, (i + 1) / n)];
      for (const [h0, h1] of [[FOOT, y + 2], [y + 2, y + w.high]] as const) seen(s, [[e[0], h0, e[1]], [f[0], h0, f[1]], [f[0], h1, f[1]], [e[0], h1, e[1]]], [mid[0] - p[0], 0, mid[1] - p[1]], PLAIN, 0.12, PICTURE.stone);
    }
  }
  const top = (p: P2, h = 0): P3 => [p[0], y + w.high - h, p[1]];
  seen(s, [top(a), top(b), top(d), top(c)], DOWN, PAINT, 0.35);
  for (let i = 0; i < 4; i++) {
    const f = (i + 0.5) / 4;
    const [e, g] = [mix(a, c, f), mix(b, d, f)];
    const [p, q] = [mix(e, g, 0.3), mix(e, g, 0.7)];
    const [x, z] = [(c[0] - a[0]) / 60, (c[1] - a[1]) / 60];
    seen(s, [[p[0] - x, y + w.high - 0.03, p[1] - z], [q[0] - x, y + w.high - 0.03, q[1] - z], [q[0] + x, y + w.high - 0.03, q[1] + z], [p[0] + x, y + w.high - 0.03, p[1] + z]], DOWN, PLAIN, 4);
  }
}

/** Pieces of the round of an arch. */
const ROUND = 14;
/** A great gate: the face with its white frame on both sides, the way through with strips of windows, the vault. */
function arch(s: Shape, w: Way): void {
  const house = HOUSES.find((h) => h.h > 40 && w.front.every((p) => h.ring.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2)))!;
  const top = GROUND + house.h;
  const base = floorAt(w.front[0][0]);
  for (const [i, [p, q]] of [w.front, w.back].entries()) {
    // left to right for who looks at this face
    const other = i ? w.front : w.back;
    const out: P2 = [p[0] - other[0][0], p[1] - other[0][1]];
    const left = -(q[1] - p[1]) * out[0] + (q[0] - p[0]) * out[1] > 0;
    const [a, b] = left ? [p, q] : [q, p];
    const { put, long, at } = onWall(s, a, b);
    const r = long / 2 - 0.5;
    const spring = base + w.high - r;
    for (const [x0, x1] of [[0, 0.5], [long - 0.5, long]] as const) for (let y = FOOT; y < spring; y += STOREY) put(x0, x1, y, Math.min(spring, y + STOREY), PLAIN, 0, part(PICTURE.panel, 0, 0, 0.3, 1));
    const frame = base + w.high + 2.6;
    const rim = (k: number): [number, number] => { const g = Math.PI - (k / ROUND) * Math.PI; return [long / 2 + Math.cos(g) * r, spring + Math.sin(g) * r]; };
    for (const [x0, x1] of [[0, 0.5], [long - 0.5, long]] as const) put(x0, x1, spring, frame, PLAIN, 0, part(PICTURE.panel, 0, 0, 0.3, 1));
    for (let k = 0; k < ROUND; k++) {
      const [[x0, y0], [x1, y1]] = [rim(k), rim(k + 1)];
      s.quad(at(x0, y0, 0), at(x1, y1, 0), at(x1, frame, 0), at(x0, frame, 0), PLAIN, 0, part(PICTURE.panel, 0.05, 0.05, 0.95, 0.45));
    }
    // over the frame stone, with a slit of glass from the crown to the roof
    for (const [x0, x1] of [[0, long / 2 - 0.6], [long / 2 + 0.6, long]] as const) plates(put, x0, x1, frame, top);
    put(long / 2 - 0.6, long / 2 + 0.6, frame, top, PLAIN, 0.3, part(PICTURE.window, 0.04, 0, 0.32, 1), -0.25);
    plates(put, 0, long, top, top + 0.5);
    s.quad(at(long, top, -0.02), at(0, top, -0.02), at(0, top + 0.5, -0.02), at(long, top + 0.5, -0.02), SHADE);
    if (i) continue;
    // the way through, seen from below and from the sides
    const deep = Math.hypot(out[0], out[1]);
    const inner = (x: number, y: number, f: number): P3 => at(x, y, -deep * f);
    for (const [x, k] of [[0.5, 1], [long - 0.5, -1]] as const) {
      const to: P3 = [(b[0] - a[0]) * k, 0, (b[1] - a[1]) * k];
      for (let y = FOOT; y < spring - 0.01; y += STOREY) for (let c = 0; c < 5; c++) {
        const y1 = Math.min(spring, y + STOREY);
        const glass = c === 1 || c === 3;
        seen(s, [inner(x, y, c / 5), inner(x, y, (c + 1) / 5), inner(x, y1, (c + 1) / 5), inner(x, y1, c / 5)], to, PLAIN, glass && dice(c, y) < 0.3 ? 0.8 : 0.04, glass && y > base + 3 ? PICTURE.window : PICTURE.panel);
      }
    }
    for (let k = 0; k < ROUND; k++) for (let c = 0; c < 5; c++) {
      const [[x0, y0], [x1, y1]] = [rim(k), rim(k + 1)];
      const m = inner(long / 2, spring, (c + 0.5) / 5);
      const e = inner((x0 + x1) / 2, (y0 + y1) / 2, (c + 0.5) / 5);
      seen(s, [inner(x0, y0, c / 5), inner(x1, y1, c / 5), inner(x1, y1, (c + 1) / 5), inner(x0, y0, (c + 1) / 5)], [m[0] - e[0], m[1] - e[1], m[2] - e[2]], PLAIN, 0.05, c === 2 ? part(PICTURE.mirror, 0, 0, 0.3, 0.3) : PICTURE.panel);
    }
  }
}

/** The back of the station: a wall of mirrored glass over the way in. */
function station(s: Shape): void {
  const { t, back, u: [u0, u1], high, door } = LOOK.station;
  const [floor, lid, top] = [FRAME.floor, FRAME.lid, GROUND + high];
  // seen from the square the greater u is at the left
  const { put, long, at } = onWall(s, [t, u0], [t, u1]);
  const x = (u: number): number => u - u0;
  const over = floor + 4.4;
  for (const [k, n] of [[0, 2], [1, 2]] as const) put((k * long) / n, ((k + 1) * long) / n, over, top, PLAIN, 0.05, k ? part(PICTURE.mirror, 0.5, 0, 1, 1) : part(PICTURE.mirror, 0, 0, 0.5, 1));
  put(0, long, lid, over, PAINT);
  for (const [a, b] of [[0, x(-door)], [x(door), long]] as const) {
    const n = Math.max(1, Math.round((b - a) / 3.6));
    for (let i = 0; i < n; i++) put(a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n, FOOT, lid, PLAIN, 1, PICTURE.shop);
  }
  put(0, long, top, top + 0.4, SHADE);
  s.quad(at(long, top, -0.02), at(0, top, -0.02), at(0, top + 0.4, -0.02), at(long, top + 0.4, -0.02), SHADE);
  for (const [a, b] of [[[back, u0], [t, u0]], [[t, u1], [back, u1]], [[back, u1], [back, u0]]] as const) {
    const w = onWall(s, a, b);
    plates(w.put, 0, w.long, a[0] === b[0] ? lid + 0.1 : FOOT, top);
    plates(w.put, 0, w.long, top, top + 0.4);
  }
  // the few metres from the doors to the passage
  const end = FRAME.foyers[0]![0]!;
  for (const k of [-1, 1]) seen(s, [[t, FOOT, k * door], [end, FOOT, k * door], [end, lid, k * door], [t, lid, k * door]], [0, 0, -k], PLAIN, 0.35, PICTURE.stone);
  seen(s, [[t, lid, -door], [end, lid, -door], [end, lid, door], [t, lid, door]], DOWN, PAINT, 0.5);
  seen(s, [[t + 0.8, lid - 0.03, -door + 1], [t + 1.1, lid - 0.03, -door + 1], [t + 1.1, lid - 0.03, door - 1], [t + 0.8, lid - 0.03, door - 1]], DOWN, PLAIN, 5);
}

/** A bar with four sides between two places; `w` across (level), `h` upright or square to it. */
function bar(s: Shape, a: P3, b: P3, w: number, h: number, colour: Rgb, glow = 0): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (d.lengthSq() < 1e-6) return;
  d.normalize();
  const x = new THREE.Vector3(-d.z, 0, d.x);
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  const y = new THREE.Vector3().crossVectors(d, x).normalize();
  const at = (p: P3, [i, j]: P2): P3 => [p[0] + x.x * i * w + y.x * j * h, p[1] + x.y * i * w + y.y * j * h, p[2] + x.z * i * w + y.z * j * h];
  const ring = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % 4]!;
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const;
    seen(s, [at(a, p), at(b, p), at(b, q), at(a, q)], [x.x * m[0] + y.x * m[1], x.y * m[0] + y.y * m[1], x.z * m[0] + y.z * m[1]], colour, glow);
  });
}

/** Metres from one rib of the arcade to the next. */
const RIBS = 2.2;
/** Frame, posts, lamps and signs of the arcade, basins, plinths and what stands on them, tubs, masts: what is seen from near by. */
export function buildNear(): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  for (const { path, side } of ARCADES) {
    const m = mitres(path, side);
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i]!, path[i + 1]!];
      const at = (f: number, k: number, up = 0): P3 => {
        const [off, y] = SECTION[k]!;
        const [t, u] = mix([a[0] + m[i]![0] * off, a[1] + m[i]![1] * off], [b[0] + m[i + 1]![0] * off, b[1] + m[i + 1]![1] * off], f);
        return [t, floorAt(t) + y + up, u];
      };
      const last = SECTION.length - 1;
      bar(s, at(0, last, -0.12), at(1, last, -0.12), 0.24, 0.42, PAINT);
      bar(s, at(0, 0, -0.12), at(1, 0, -0.12), 0.16, 0.3, PAINT);
      for (const k of [1, 2, 4, 6, 7]) bar(s, at(0, k), at(1, k), 0.06, 0.06, PAINT);
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / RIBS));
      for (let j = i ? 1 : 0; j <= n; j++) for (let k = 0; k < last; k++) bar(s, at(j / n, k), at(j / n, k + 1), 0.09, 0.09, PAINT);
    }
  }
  posts.forEach((p, i) => post(s, p, i));
  for (const [t, u, dt, du] of LOOK.arches) vault(s, t, u, [dt, du]);
  for (const r of MAP.basins) basin(s, r);
  for (const p of PLINTHS) {
    const y = floorAt(p.t);
    block(s, p.ring, y - 0.3, y + PLINTH);
    if (p.kind === 'rods') rods(s, p.ring, y + PLINTH);
    else if (p.kind === 'standing') standing(s, p.t, p.u, y + PLINTH);
    else lying(s, p.t, p.u, y + PLINTH);
    if (p.kind === 'standing') rail(s, inset(p.ring, 0.12), y + PLINTH);
  }
  for (const [t, u, turn, long] of LOOK.planters) planter(s, t, u, turn * (Math.PI / 4), long);
  for (const [t, u] of LOOK.poles) {
    const y = t > -110 ? GROUND + LOOK.station.high : floorAt(t);
    s.turned(t, u, [[0.07, y], [0.06, y + 5], [0.035, y + 9.5], [0, y + 9.6]], 6, PAINT);
  }
  for (const { word, t, u } of LOOK.signs) sign(s, word, t, u);
  clock(s);
  s.place(0, 0, 0);
  return s.geometry();
}

function post(s: Shape, p: (typeof posts)[number], i: number): void {
  const y = floorAt(p.t);
  const [dt, du] = p.along;
  s.place(p.t, y, p.u, -Math.atan2(du, dt));
  for (const x of [-0.34, 0.34]) s.box(x, 1.8, 0, 0.13, 3.3, 0.16, PAINT);
  for (const h of [0.75, 1.6, 2.45, 3.2]) s.box(0, h, 0, 0.56, 0.1, 0.1, PAINT);
  s.box(0, 0.1, 0, 0.95, 0.24, 0.42, SHADE, 0, PICTURE.granite);
  // a round lamp on a short arm at every other one
  if (i % 2) return;
  s.box(0, 3.1, 0.35, 0.06, 0.06, 0.6, PAINT);
  s.turned(0, 0.66, [[0.05, 3.12], [0.27, 3.02], [0.27, 2.96], [0, 2.94]], 10, (k) => (k < 2 ? PAINT : PLAIN), 1.6);
  s.place(0, 0, 0);
}
/** Lamps on the posts: places of their light on the paving. */
export function buildLight(): THREE.BufferGeometry {
  const [p, fall, index]: [number[], number[], number[]] = [[], [], []];
  posts.forEach((q, i) => {
    if (i % 2) return;
    const [t, u] = [q.t, q.u];
    const base = fall.length;
    p.push(t, floorAt(t) + 0.03, u);
    fall.push(1);
    for (let k = 0; k < 14; k++) {
      const [a, b] = [t + Math.cos((k / 14) * 2 * Math.PI) * 3.6, u + Math.sin((k / 14) * 2 * Math.PI) * 3.6];
      p.push(a, floorAt(a) + 0.03, b);
      fall.push(0);
      index.push(base, base + 1 + ((k + 1) % 14), base + 1 + k);
    }
  });
  const g = geometryOf({ position: [p, 3], aFall: [fall, 1] }, index);
  g.setAttribute('aSeed', new THREE.Uint8BufferAttribute(fall.map(() => 110), 1, true));
  g.computeBoundingSphere();
  return g;
}

/** A higher vault across the arcade, before a way out: radius, height of its springing, and how far it reaches from the wall. */
const VAULT = { r: 2.7, y: 3.7, deep: 5.2 } as const;
const bow = (k: number, r: number): P2 => [Math.cos((k / 12) * Math.PI) * r, Math.sin((k / 12) * Math.PI) * r];
/** Its frame: from the wall at (t, u), looking along (dt, du) — away from the square — of this frame. */
function vault(s: Shape, t: number, u: number, [dt, du]: P2): void {
  const l = Math.hypot(dt, du);
  const [x, z] = [-dt / l, -du / l];
  const y = floorAt(t) + VAULT.y;
  const at = (k: number, r: number, off: number): P3 => { const [a, h] = bow(k, r); return [t + x * off - z * a, y + h, u + z * off + x * a]; };
  for (let k = 0; k < 12; k++) {
    for (let off = 0.1; off < VAULT.deep - 0.2; off += 1.25) bar(s, at(k, VAULT.r, off), at(k + 1, VAULT.r, off), 0.09, 0.09, PAINT);
    // the thick bow in front
    bar(s, at(k, VAULT.r + 0.1, VAULT.deep), at(k + 1, VAULT.r + 0.1, VAULT.deep), 0.3, 0.42, PAINT);
    if (k % 2 === 0) bar(s, at(k, VAULT.r, 0.1), at(k, VAULT.r, VAULT.deep), 0.06, 0.06, PAINT);
  }
  // spokes in the round of the front
  for (const k of [3, 6, 9]) bar(s, [t + x * VAULT.deep, y + 0.9, u + z * VAULT.deep], at(k, VAULT.r, VAULT.deep), 0.05, 0.05, PAINT);
  for (const k of [1, -1]) {
    const foot: P3 = [t + x * VAULT.deep - z * k * (VAULT.r + 0.1), 0, u + z * VAULT.deep + x * k * (VAULT.r + 0.1)];
    bar(s, [foot[0], floorAt(t) - 0.2, foot[2]], [foot[0], y, foot[2]], 0.26, 0.26, PAINT);
  }
}

/** All glass over the arcades and vaults. */
export function buildGlass(): THREE.BufferGeometry {
  const [p, index]: [number[], number[]] = [[], []];
  const quad = (a: P3, b: P3, c: P3, d: P3): void => {
    const at = p.length / 3;
    p.push(...a, ...b, ...c, ...d);
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  for (const { path, side } of ARCADES) {
    const m = mitres(path, side);
    for (let i = 0; i + 1 < path.length; i++) for (let k = 0; k + 1 < SECTION.length; k++) {
      const at = (j: number, q: number): P3 => {
        const [off, y] = SECTION[q]!;
        const t = path[j]![0] + m[j]![0] * off;
        return [t, floorAt(t) + y, path[j]![1] + m[j]![1] * off];
      };
      quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1));
    }
  }
  for (const [t, u, dt, du] of LOOK.arches) {
    const l = Math.hypot(dt, du);
    const [x, z] = [-dt / l, -du / l];
    const at = (k: number, off: number): P3 => { const [a, h] = bow(k, VAULT.r); return [t + x * off - z * a, floorAt(t) + VAULT.y + h, u + z * off + x * a]; };
    for (let k = 0; k < 12; k++) quad(at(k, 0.1), at(k + 1, 0.1), at(k + 1, VAULT.deep), at(k, VAULT.deep));
  }
  return finish(p, index);
}
/** The water of the basins. */
export function buildWater(): THREE.BufferGeometry {
  const [p, index]: [number[], number[]] = [[], []];
  for (const r of MAP.basins) {
    const y = Math.min(...r.map((q) => floorAt(q[0]))) + RIM.water;
    for (const f of flatten(inset(r, RIM.wide - 0.02))) {
      const at = p.length / 3;
      for (const [t, u] of f) p.push(t, y, u);
      const up = (f[1][1] - f[0][1]) * (f[2][0] - f[0][0]) - (f[1][0] - f[0][0]) * (f[2][1] - f[0][1]) > 0;
      index.push(at, up ? at + 1 : at + 2, up ? at + 2 : at + 1);
    }
  }
  return finish(p, index);
}
function finish(p: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** An upright block of granite over an outline. */
function block(s: Shape, ring: readonly P2[], y0: number, y1: number): void {
  const c = [0, 1].map((k) => ring.reduce((n, p) => n + p[k]! / ring.length, 0)) as [number, number];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const n: P3 = [b[1] - a[1], 0, a[0] - b[0]];
    const k = n[0] * (a[0] - c[0]) + n[2] * (a[1] - c[1]) > 0 ? 1 : -1;
    seen(s, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [n[0] * k, 0, n[2] * k], PLAIN, 0, PICTURE.granite);
  });
  level(s, ring, () => y1, SHADE);
}
function basin(s: Shape, r: readonly P2[]): void {
  const [mid, inner] = [inset(r, -0.05), inset(r, RIM.wide)];
  const y = Math.min(...r.map((p) => floorAt(p[0])));
  const top = y + RIM.high;
  r.forEach((a, i) => {
    const j = (i + 1) % r.length;
    const n = Math.max(1, Math.round(Math.hypot(r[j]![0] - a[0], r[j]![1] - a[1]) / 1.8));
    for (let k = 0; k < n; k++) {
      const on = (q: readonly P2[], f: number, h: number): P3 => { const [t, u] = mix(q[i]!, q[j]!, f); return [t, h, u]; };
      const [f, g] = [k / n, (k + 1) / n];
      const out: P3 = [r[i]![0] - inner[i]![0] + r[j]![0] - inner[j]![0], 0, r[i]![1] - inner[i]![1] + r[j]![1] - inner[j]![1]];
      const into: P3 = [-out[0], 0, -out[2]];
      seen(s, [on(r, f, y - 0.4), on(r, g, y - 0.4), on(r, g, top - 0.12), on(r, f, top - 0.12)], out, SHADE, 0, PICTURE.granite);
      seen(s, [on(mid, f, top - 0.12), on(mid, g, top - 0.12), on(mid, g, top), on(mid, f, top)], out, PLAIN, 0, part(PICTURE.granite, 0, 0, 1, 0.2));
      seen(s, [on(mid, f, top), on(mid, g, top), on(inner, g, top), on(inner, f, top)], UP, PLAIN, 0, part(PICTURE.granite, 0, 0, 1, 0.5));
      seen(s, [on(inner, f, y), on(inner, g, y), on(inner, g, top), on(inner, f, top)], into, SHADE, 0, PICTURE.granite);
    }
  });
  level(s, inner, (t) => floorAt(t) + 0.04, rgb(0x5a6248));
}

/** A bundle of thin rods, bent over like grass in the wind. */
function rods(s: Shape, ring: readonly P2[], y: number): void {
  const [t0, t1] = [Math.min(...ring.map((p) => p[0])) + 0.5, Math.max(...ring.map((p) => p[0])) - 0.5];
  const u = ring.reduce((n, p) => n + p[1] / ring.length, 0);
  const n = 64;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const [t, v] = [t0 + (t1 - t0 - 1.4) * f, u - 0.5 + dice(i, 1) * 1.6];
    const [high, over] = [1.5 + 0.55 * Math.sin(f * 7) + dice(i, 2) * 0.25, 1.1 + dice(i, 3) * 0.5];
    const at = (k: number): P3 => { const q = k / 5; return [t + over * q * q * q, y + high * Math.sin(q * 1.9) / Math.sin(1.9 * 0.83), v + (dice(i, 4) - 0.5) * 0.3 * q]; };
    for (let k = 0; k < 5; k++) bar(s, at(k), at(k + 1), 0.035, 0.035, rgb(0xbfc2c2));
  }
}

/** A flat shape cut out of sheet steel, standing: its outline in metres (along, up). */
function cutOut(s: Shape, t: number, y: number, u: number, turn: number, outline: readonly P2[], thick = 0.07): void {
  s.place(t, y, u, turn);
  const box = [Math.min(...outline.map((p) => p[0])), Math.min(...outline.map((p) => p[1])), Math.max(...outline.map((p) => p[0])), Math.max(...outline.map((p) => p[1]))] as const;
  const r = PICTURE.steel;
  const uv = (p: P2): [number, number] => [r[0] + ((r[2] - r[0]) * (p[0] - box[0])) / (box[2] - box[0] || 1), r[1] + ((r[3] - r[1]) * (p[1] - box[1])) / (box[3] - box[1] || 1)];
  for (const [a, b, c] of flatten(outline)) {
    const left = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
    const [p, q] = left ? [b, c] : [c, b];
    s.tri([a[0], a[1], thick / 2], [p[0], p[1], thick / 2], [q[0], q[1], thick / 2], PLAIN, 0, [...uv(a), ...uv(p), ...uv(q)]);
    s.tri([a[0], a[1], -thick / 2], [q[0], q[1], -thick / 2], [p[0], p[1], -thick / 2], PLAIN, 0, [...uv(a), ...uv(q), ...uv(p)]);
  }
  const way = Math.sign(outline.reduce((n, [a, b], i) => n + a * outline[(i + 1) % outline.length]![1] - outline[(i + 1) % outline.length]![0] * b, 0));
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    seen(s, [[a[0], a[1], -thick / 2], [b[0], b[1], -thick / 2], [b[0], b[1], thick / 2], [a[0], a[1], thick / 2]], [(b[1] - a[1]) * way, (a[0] - b[0]) * way, 0], SHADE);
  });
  s.place(0, 0, 0);
}
/** People of sheet steel: shapes of our own, not those of the artist whose work stands there. */
function person(high: number, wide: number, lean: number): P2[] {
  const [w, h] = [wide / 2, high];
  const head = Array.from({ length: 9 }, (_, i): P2 => { const g = -0.9 + (i / 8) * (Math.PI + 1.8); return [lean + Math.cos(g) * 0.19 * (i === 1 ? 1.5 : 1), h - 0.24 + Math.sin(g) * 0.25]; });
  return [[-w * 0.8, 0], [w, 0], [w * 0.7, h * 0.3], [w * 1.05, h * 0.55], [w * 0.9 + lean / 2, h * 0.78], [lean + 0.09, h - 0.52], ...head, [lean - 0.1, h - 0.52], [-w + lean / 2, h * 0.76], [-w * 0.75, h * 0.5], [-w * 1.1, h * 0.25]];
}
function standing(s: Shape, t: number, u: number, y: number): void {
  for (const [dt, du, turn, high, wide, lean] of [[-1.5, -1.7, 0.2, 3.1, 0.62, 0.06], [-0.3, -1.9, -0.5, 2.8, 0.5, 0], [1.2, -1.4, 0.9, 3.2, 0.7, -0.08], [-1.6, 0.1, 1.3, 2.9, 0.56, 0.1], [0.1, -0.3, 0.3, 3.4, 0.74, 0], [1.6, 0.4, -0.7, 2.7, 0.52, 0.05], [-0.8, 1.7, -0.2, 3, 0.66, -0.06], [0.9, 1.9, 0.6, 3.2, 0.58, 0.08]] as const) cutOut(s, t + dt, y, u + du, turn, person(high, wide, lean));
  // a ribbon that climbs over their heads
  cutOut(s, t + 0.2, y + 2.4, u - 0.2, 0.3, [[0, 0], [0.24, 0], [0.7, 0.62], [0.52, 0.8], [1.15, 1.5], [1.0, 1.62], [0.3, 0.84], [0.46, 0.66]]);
}
/** Four long low shapes, like people who lie in the sun. */
function lying(s: Shape, t: number, u: number, y: number): void {
  const wave: P2[] = [[-1.9, 0], [-1.7, 0], [-1.6, 0.28], [-0.6, 0.22], [-0.5, 0], [-0.3, 0], [-0.2, 0.24], [0.9, 0.26], [1.0, 0], [1.2, 0], [1.35, 0.42], [1.75, 0.66], [1.8, 0.9], [1.55, 0.98], [1.4, 0.76], [1.0, 0.58], [0.2, 0.5], [-0.5, 0.72], [-0.9, 0.5], [-1.9, 0.4]];
  for (const [dt, du, turn] of [[-2.1, -1, 0.12], [-1.8, 0.7, Math.PI - 0.1], [2.1, -0.9, -0.08], [2.2, 0.8, Math.PI + 0.14]] as const) cutOut(s, t + dt, y, u + du, turn, wave, 0.1);
}
function rail(s: Shape, ring: readonly P2[], y: number): void {
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    bar(s, [a[0], y + 0.95, a[1]], [b[0], y + 0.95, b[1]], 0.045, 0.045, SHADE);
    for (const f of [0, 0.5]) { const [t, u] = mix(a, b, f); bar(s, [t, y, u], [t, y + 0.95, u], 0.04, 0.04, SHADE); }
  });
}

function planter(s: Shape, t: number, u: number, turn: number, long: number): void {
  s.place(t, floorAt(t), u, -turn);
  s.box(0, 0.3, 0, long, 0.8, 1.4, PLAIN, 0, PICTURE.granite);
  s.box(0, 0.71, 0, long - 0.3, 0.04, 1.1, EARTH);
  // bamboo: sheets of leaves that lean every way
  for (let i = 0; i < long * 26; i++) {
    const [x, z, g, h] = [(dice(i, 1) - 0.5) * (long - 0.5), (dice(i, 2) - 0.5) * 0.9, dice(i, 3) * 6.3, 0.45 + dice(i, 4) * 0.8];
    const [dx, dz] = [Math.cos(g) * 0.06, Math.sin(g) * 0.06];
    const [lx, lz] = [(dice(i, 5) - 0.5) * 1.1, (dice(i, 6) - 0.5) * 1];
    const c: Rgb = [0.75 + dice(i, 7) * 0.25, 0.8 + dice(i, 8) * 0.2, 0.7];
    const f = dice(i, 9) * 0.6;
    const r = part(PICTURE.leaves, f, 0, f + 0.4, 1);
    const uv = [r[0], r[1], r[2], r[1], (r[0] + r[2]) / 2, r[3]];
    const [a, b, e]: P3[] = [[x - dx, 0.72, z - dz], [x + dx, 0.72, z + dz], [x + lx, 0.72 + h, z + lz]];
    s.tri(a!, b!, e!, c, 0, uv);
    s.tri(b!, a!, e!, c, 0, uv);
  }
  s.place(0, 0, 0);
}

/** A white board on the beam of the arcade. */
function sign(s: Shape, word: string, t: number, u: number): void {
  // the wall it belongs to: the nearest piece of an arcade
  let best = { d: Infinity, t, u, dt: 0, du: 1 };
  for (const { path, side } of ARCADES) for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i]!, path[i + 1]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [x, y] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const f = Math.min(l - 1, Math.max(1, (t - a[0]) * x + (u - a[1]) * y));
    const [pt, pu] = [a[0] + x * f, a[1] + y * f];
    const d = Math.hypot(pt - t, pu - u);
    if (d < best.d) best = { d, t: pt - y * side * (OUT + 0.2), u: pu + x * side * (OUT + 0.2), dt: -y * side, du: x * side };
  }
  const wide = Math.min(6, 1.2 + word.length * 0.3);
  const over = t === LOOK.station.t; // before the vault of the station it hangs higher
  s.place(best.t + (over ? best.dt * 1.2 : 0), floorAt(best.t) + (over ? 4.1 : 3.5), best.u + (over ? best.du * 1.2 : 0), Math.atan2(best.dt, best.du));
  s.box(0, 0, 0, wide, 0.56, 0.1, PAINT, 0.5);
  sheet(s, 0, 0, 0.056, wide - 0.1, 0.5, part(PICTURE.word(word), 0.5 - wide / 12, 0, 0.5 + wide / 12, 1), 0.9, [1]);
  s.place(0, 0, 0);
}

/** The round clock on the edge of the station's roof: middle and radius. */
export const CLOCK = { y: GROUND + LOOK.station.high - 1.2, u: -2, r: 2.1 } as const;
function clock(s: Shape): void {
  const { y, u, r } = CLOCK;
  s.place(LOOK.station.t - 0.3, y, u, -Math.PI / 2);
  for (const k of [1, -1]) sheet(s, 0, 0, 0.05, 2 * r * 0.72, 2 * r * 0.72, part(PICTURE.face, 0.14, 0.14, 0.86, 0.86), 0.5, [k]);
  const n = 28;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => (k / n) * 2 * Math.PI) as [number, number];
    // the round face past its square middle, and the ring
    bar(s, [Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], 0.2, 0.2, PAINT, 0.25);
  }
  for (let i = 0; i < 12; i++) {
    const g = (i / 12) * 2 * Math.PI;
    bar(s, [Math.cos(g) * r * 0.76, Math.sin(g) * r * 0.76, 0.06], [Math.cos(g) * r * 0.95, Math.sin(g) * r * 0.95, 0.06], i % 3 ? 0.12 : 0.2, 0.05, PAINT, 0.6);
  }
  s.box(0, -r + 0.6, -0.12, 0.2, 1, 0.14, IRON);
  s.place(0, 0, 0);
}
/** The two hands at a minute of the day. */
export function buildHands(minute: number): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  s.place(LOOK.station.t - 0.42, CLOCK.y, CLOCK.u, -Math.PI / 2);
  for (const [turn, long, wide] of [[minute / 720, 1.15, 0.2], [minute / 60, 1.7, 0.13]] as const) {
    const g = Math.PI / 2 - turn * 2 * Math.PI;
    bar(s, [-Math.cos(g) * 0.3, -Math.sin(g) * 0.3, 0.05], [Math.cos(g) * long, Math.sin(g) * long, 0.05], wide, 0.05, PLAIN, 0.7);
  }
  return s.geometry();
}
