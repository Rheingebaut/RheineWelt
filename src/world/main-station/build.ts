// Builds the shapes of the main station, in the frame of its passage: x = t, z = u, y above the sea.
import * as THREE from 'three';
import { geometryOf } from '../meshes';
import { rgb, Shape, type Rect, type Rgb } from '../market/shape';
import { DARK, dim, half, LAMP, paint, PALE, STEEL, WHITE, YELLOW } from '../underground/paint';
import type { Row } from './boards';
import { PICTURE } from './look';
import { across, apron, CANOPY, COUNTER, DATA, FLIGHTS, floorAt, FRONTS, BACK, hallRoom, LOOSE, LIFTS, LIGHT, middleOf, PASSAGE, PILLAR, PILLARS, PLATFORMS, railAt, ROOF, ROOFS, THINGS, tracksOf, UNDER, type Flight, type Loose, type Thing } from './plan';

type P3 = [number, number, number];
const METAL = rgb(0xa9aba8);
const STONE = rgb(0xb4b1a8);
const EDGE = rgb(0x8f9290);
const IRON = rgb(0x43484b);
const BLUE = rgb(0x17317a);
const PLAIN: Rgb = [1, 1, 1];
const RED = rgb(0xb3261e);
/** As black as the ground of the letters in the picture. */
const BLACK = rgb(0x000000);
/** What the lamps under the roof throw on metal and stone at night, for lack of true light. */
const GLIMMER = 0.32;
const COOL: Rgb = paint(0xf4f4ec);

const minus = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Four corners in a ring, seen from the side `to` points at. */
export function seen(s: Shape, p: readonly [P3, P3, P3, P3], to: P3, colour: Rgb, glow: number | readonly number[] = 0, rect?: Rect): void {
  const [a, b] = [minus(p[1], p[0]), minus(p[2], p[0])];
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  if (Math.hypot(...n) < 1e-6) return;
  if (n[0]! * to[0] + n[1]! * to[1] + n[2]! * to[2] > 0) s.quad(...p, colour, glow, rect);
  else s.quad(p[1], p[0], p[3], p[2], colour, typeof glow === 'number' ? glow : [glow[1]!, glow[0]!, glow[3]!, glow[2]!], rect);
}
export const mix = (a: readonly number[], b: readonly number[], f: number): [number, number] => [a[0]! + (b[0]! - a[0]!) * f, a[1]! + (b[1]! - a[1]!) * f];
const UP: P3 = [0, 1, 0];
const DOWN: P3 = [0, -1, 0];

/** Letters in a row on the face of the frame of `s`, from x to the right of who looks at it. */
function text(s: Shape, what: string, x: number, y: number, z: number, side: number, high: number, colour: Rgb, glow: number, most = Infinity): number {
  const wide = Math.min(high * 0.6, most / Math.max(1, what.length));
  [...what].forEach((c, i) => {
    if (c === ' ') return;
    const [a, b] = [side * (x + i * wide), side * (x + (i + 1) * wide)];
    s.quad([a, y, z * side], [b, y, z * side], [b, y + high, z * side], [a, y + high, z * side], colour, glow, PICTURE.glyph(c));
  });
  return wide * what.length;
}
/** A picture on both faces, or one. */
export function sheet(s: Shape, x: number, y: number, z: number, w: number, h: number, rect: Rect, glow: number, sides: readonly number[] = [1, -1], colour: Rgb = PLAIN): void {
  for (const k of sides) s.quad([k * (x - w / 2), y - h / 2, z * k], [k * (x + w / 2), y - h / 2, z * k], [k * (x + w / 2), y + h / 2, z * k], [k * (x - w / 2), y + h / 2, z * k], colour, glow, rect);
}

/** Pieces of a band along t: metres of each. */
const LONG = 8.8;
/** A roof band between two edges; heights by the share across it, seen from `to`. */
function band(s: Shape, [a, b, c, d]: readonly [number, number][], from: number, till: number, y0: number, y1: number, to: P3, colour: Rgb, rect: Rect, glow = 0): void {
  const long = Math.hypot(a![0] - d![0], a![1] - d![1]);
  const n = Math.max(1, Math.round(long / LONG));
  const m = Math.max(1, Math.round((Math.hypot(b![0] - a![0], b![1] - a![1]) * (till - from)) / 4.4));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const at = (f: number, g: number): P3 => {
      const share = from + (till - from) * g;
      const [t, u] = mix(mix(a!, b!, share), mix(d!, c!, share), f);
      return [t, y0 + (y1 - y0) * g, u];
    };
    seen(s, [at(i / n, j / m), at((i + 1) / n, j / m), at((i + 1) / n, (j + 1) / m), at(i / n, (j + 1) / m)], to, colour, glow, rect);
  }
}

/** What is seen from afar: the roofs over the tracks with their pillars. */
export function buildRoofs(): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  for (const r of ROOFS.flat) {
    band(s, r, 0, 1, ROOF.soffit, ROOF.soffit, DOWN, METAL, PICTURE.slats, GLIMMER);
    band(s, r, 0, 1, ROOF.top, ROOF.top, UP, STONE, PICTURE.gravel);
    r.forEach((a, i) => {
      const b = r[(i + 1) % 4]!;
      const mid = r.reduce<[number, number]>((q, v) => [q[0] + v[0] / 4, q[1] + v[1] / 4], [0, 0]);
      const out: P3 = [(a[0] + b[0]) / 2 - mid[0], 0, (a[1] + b[1]) / 2 - mid[1]];
      // only the part across the longer way is outside: the normal of the side itself
      const n: P3 = [b[1] - a[1], 0, a[0] - b[0]];
      const k = Math.sign(n[0] * out[0] + n[2] * out[2]) || 1;
      seen(s, [[a[0], ROOF.soffit - 0.15, a[1]], [b[0], ROOF.soffit - 0.15, b[1]], [b[0], ROOF.top + 0.12, b[1]], [a[0], ROOF.top + 0.12, a[1]]], [n[0] * k, 0, n[2] * k], EDGE);
    });
  }
  for (const r of ROOFS.raised) {
    const [a, b, c, d] = r as [[number, number], [number, number], [number, number], [number, number]];
    for (const [from, till, y0, y1] of [[0, 0.5, ROOF.edge, ROOF.ridge], [0.5, 1, ROOF.ridge, ROOF.edge]] as const) {
      band(s, r, from, till, y0, y1, DOWN, METAL, PICTURE.slats, GLIMMER * 0.7);
      band(s, r, from, till, y0 + 0.16, y1 + 0.16, UP, METAL, PICTURE.slats);
    }
    // the triangles at both ends
    for (const [p, q, k] of [[a, b, 1], [d, c, -1]] as const) {
      const top = mix(p, q, 0.5);
      for (const side of [1, -1]) {
        const tri: P3[] = [[p[0], ROOF.edge, p[1]], [q[0], ROOF.edge, q[1]], [top[0], ROOF.ridge + 0.16, top[1]]];
        if (side * k > 0) s.tri(tri[1]!, tri[0]!, tri[2]!, METAL);
        else s.tri(tri[0]!, tri[1]!, tri[2]!, METAL);
      }
    }
    // the open strip between the flat top and the raised edge, with its posts
    for (const [p, q] of [[a, d], [b, c]] as const) {
      const long = Math.hypot(p[0] - q[0], p[1] - q[1]);
      const n = Math.max(2, Math.round(long / 3));
      for (let i = 0; i <= n; i++) {
        const [t, u] = mix(p, q, i / n);
        s.box(t, (ROOF.top + ROOF.edge) / 2, u, 0.14, ROOF.edge - ROOF.top + 0.1, 0.14, IRON);
      }
      const to = (y: number): [P3, P3] => [[p[0], y, p[1]], [q[0], y, q[1]]];
      for (const side of [1, -1]) seen(s, [to(ROOF.edge - 0.1)[0], to(ROOF.edge - 0.1)[1], to(ROOF.edge + 0.18)[1], to(ROOF.edge + 0.18)[0]], [0, 0, side], EDGE);
    }
  }
  for (const { p, t, u } of PILLARS) {
    const y = floorAt(p, t, u);
    const cuts = [y - 0.05, y + (ROOF.soffit - y) / 2, ROOF.soffit];
    for (let i = 0; i < 2; i++) s.box(t, (cuts[i]! + cuts[i + 1]!) / 2, u, PILLAR, cuts[i + 1]! - cuts[i]!, PILLAR, STONE, GLIMMER, PICTURE.concrete);
  }
  for (const r of ROOFS.canopies) canopy(s, r);
  return s.geometry();
}

/** A lower roof farther out, on one row of steel posts. */
function canopy(s: Shape, ring: readonly [number, number][]): void {
  const [t, u] = [0, 1].map((k) => ring.reduce((n, q) => n + q[k]! / ring.length, 0)) as [number, number];
  const p = PLATFORMS.find((q) => {
    const e = across(q, u);
    return e && t > e[0] - 3 && t < e[1] + 3;
  });
  if (!p) return;
  const base = floorAt(p, t, u);
  const pts = ring.map(([a, b]) => new THREE.Vector2(a, b));
  for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) {
    const at = (i: number, y: number): P3 => [pts[i]!.x, y, pts[i]!.y];
    const [a, b, c] = f as [number, number, number];
    const turn = (pts[b]!.x - pts[a]!.x) * (pts[c]!.y - pts[a]!.y) - (pts[b]!.y - pts[a]!.y) * (pts[c]!.x - pts[a]!.x) > 0;
    const [low, high] = [base + CANOPY.low, base + CANOPY.high];
    s.tri(...((turn ? [at(a, low), at(b, low), at(c, low)] : [at(a, low), at(c, low), at(b, low)]) as [P3, P3, P3]), METAL, GLIMMER);
    s.tri(...((turn ? [at(a, high), at(c, high), at(b, high)] : [at(a, high), at(b, high), at(c, high)]) as [P3, P3, P3]), STONE);
  }
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const [y0, y1] = [base + CANOPY.low - 0.05, base + CANOPY.high + 0.05];
    for (const k of [1, -1]) seen(s, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [(b[1] - a[1]) * k, 0, (a[0] - b[0]) * k], EDGE);
  });
  const [u0, u1] = [Math.min(...ring.map((q) => q[1])), Math.max(...ring.map((q) => q[1]))];
  for (let v = u0 + 3; v < u1 - 1; v += 9) {
    const e = across(p, v);
    if (!e || Math.abs(v) < 26) continue;
    const m = (e[0] + e[1]) / 2;
    const y = floorAt(p, m, v);
    s.box(m, (y + base + CANOPY.low) / 2, v, 0.24, base + CANOPY.low - y, 0.24, IRON);
    s.box(m, base + CANOPY.low - 0.12, v, Math.min(6, e[1] - e[0]), 0.2, 0.16, IRON);
  }
}

/** Metres of a piece of the lit bands. */
const BAND = 6;
/** Metres from one hanger of the wire to the next. */
const HANGS = 12;
/** What is seen from near by: lights, wires, furniture, lift shafts, the sides of the escalators. */
export function buildPlatforms(): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  for (const p of PLATFORMS) {
    for (let u = UNDER[0]; u < UNDER[1] - 0.1; u += BAND) {
      const v = Math.min(UNDER[1], u + BAND - 0.15);
      const [a, b] = [middleOf(p, u), middleOf(p, v)];
      const y = floorAt(p, a, u) + LIGHT.up;
      for (const k of [-1, 1]) {
        const [t, w] = [a + k * LIGHT.off, b + k * LIGHT.off];
        // a box along the platform, bright below
        const at = (f: number, off: number, up: number): P3 => [t + (w - t) * f + off, y + up, u + (v - u) * f];
        seen(s, [at(0, -0.15, 0), at(0, 0.15, 0), at(1, 0.15, 0), at(1, -0.15, 0)], DOWN, COOL, LAMP);
        for (const q of [-1, 1]) seen(s, [at(0, 0.17 * q, -0.02), at(1, 0.17 * q, -0.02), at(1, 0.17 * q, 0.16), at(0, 0.17 * q, 0.16)], [q, 0, 0], METAL, 0.2);
        seen(s, [at(0, -0.17, 0.16), at(0, 0.17, 0.16), at(1, 0.17, 0.16), at(1, -0.17, 0.16)], UP, EDGE);
        const under = ROOFS.flat.some((r) => u > Math.min(r[0]![1], r[3]![1]) - 1 && u < Math.max(r[1]![1], r[2]![1]));
        s.box(t, (y + 0.1 + (under ? ROOF.soffit : ROOF.edge)) / 2, u + 0.1, 0.035, (under ? ROOF.soffit : ROOF.edge) - y - 0.1, 0.035, IRON);
      }
    }
    for (const { side } of tracksOf(p)) wire(s, p, side);
  }
  for (const o of THINGS) thing(s, o);
  for (const l of LIFTS) lift(s, l.t, l.y, l.u);
  for (const f of FLIGHTS) sides(s, f);
  return s.geometry();
}

function wire(s: Shape, p: (typeof PLATFORMS)[number], side: number): void {
  const at = (u: number, up: number): P3 | null => {
    const t = railAt(p, side, u);
    return t === null ? null : [t, floorAt(p, middleOf(p, u), u) - p.height + up, u];
  };
  const line = (a: P3 | null, b: P3 | null, r: number): void => {
    if (!a || !b) return;
    for (const [dt, dy] of [[r, 0], [0, r]] as const) for (const k of [1, -1]) seen(s, [[a[0] - dt, a[1] - dy, a[2]], [a[0] + dt, a[1] + dy, a[2]], [b[0] + dt, b[1] + dy, b[2]], [b[0] - dt, b[1] - dy, b[2]]], [dy * k, dt * k, 0], IRON);
  };
  for (let u = UNDER[0]; u < UNDER[1]; u += HANGS) {
    const v = Math.min(UNDER[1], u + HANGS);
    line(at(u, 5.05), at(v, 5.05), 0.014);
    line(at(u, 5.75), at((u + v) / 2, 5.45), 0.012);
    line(at((u + v) / 2, 5.45), at(v, 5.75), 0.012);
    const [a, b] = [at((u + v) / 2, 5.05), at((u + v) / 2, 5.45)];
    if (a && b) s.box(a[0], (a[1] + b[1]) / 2, a[2], 0.02, b[1] - a[1], 0.02, IRON);
    const c = at(u, 5.75);
    if (c) s.box(c[0], (c[1] + ROOF.soffit) / 2 + 0.02, u, 0.07, Math.max(0.1, ROOF.soffit - c[1]), 0.07, rgb(0x6a3a26));
  }
}

function thing(s: Shape, o: Thing): void {
  s.place(o.t, o.y, o.u);
  if (o.kind === 'bench') {
    for (const z of [-0.8, 0.8]) s.box(0, 0.22, z, 0.5, 0.44, 0.07, IRON, 0.1);
    for (const k of [1, -1]) for (const z of [-0.75, -0.25, 0.25, 0.75]) {
      s.box(k * 0.24, 0.45, z, 0.4, 0.04, 0.46, METAL, GLIMMER, PICTURE.steel);
      s.box(k * 0.05, 0.72, z, 0.03, 0.42, 0.46, METAL, GLIMMER, PICTURE.steel);
    }
  } else if (o.kind === 'bin') {
    // three in one, for paper, wrapping and the rest
    [rgb(0x2d62a8), rgb(0xd8b62a), rgb(0x55595c)].forEach((c, i) => {
      s.box((i - 1) * 0.32, 0.55, 0, 0.29, 0.9, 0.4, METAL, 0.2, PICTURE.steel);
      s.box((i - 1) * 0.32, 1.03, 0, 0.29, 0.1, 0.4, c, 0.25);
    });
    s.box(0, 0.06, 0, 0.95, 0.12, 0.36, IRON);
  } else if (o.kind === 'name') {
    // hung across the platform and along it
    s.box(0, 3.35, 0, 0.1, 0.5, 4.4, BLUE, 0.1);
    s.place(o.t, o.y + 3.35, o.u, Math.PI / 2);
    sheet(s, 0, 0, 0.056, 4.3, 0.44, PICTURE.board, 1.2);
    s.place(o.t, o.y, o.u);
    for (const z of [-1.8, 1.8]) s.box(0, 3.95, z, 0.04, 0.8, 0.04, IRON);
  } else if (o.kind === 'case') {
    for (const x of [-1.15, 1.15]) s.box(x, 1.1, 0, 0.08, 2.2, 0.1, IRON);
    s.box(0, 1.35, 0, 2.24, 1.5, 0.12, IRON);
    s.box(0, 2.24, 0, 2.38, 0.26, 0.16, BLUE, 0.2);
    sheet(s, -0.72, 1.35, 0.064, 0.66, 1.3, PICTURE.departures, 0.9);
    sheet(s, 0, 1.35, 0.064, 0.66, 1.3, PICTURE.arrivals, 0.9);
    sheet(s, 0.72, 1.35, 0.064, 0.66, 1.3, PICTURE.poster(o.n + Math.round(Math.abs(o.t))), 0.9);
    sheet(s, 0, 2.24, 0.084, 1.0, 0.24, PICTURE.word('Fahrplan'), 1);
  } else if (o.kind === 'cabin') {
    const [w, d, h] = [2.2, 3.8, 2.6];
    for (const [z, k] of [[d / 2, 1], [-d / 2, -1]] as const) for (const i of [0, 1]) for (const j of [0, 1]) {
      const [x0, y0] = [-w / 2 + (i * w) / 2, (j * h) / 2];
      seen(s, [[x0, y0, z], [x0 + w / 2, y0, z], [x0 + w / 2, y0 + h / 2, z], [x0, y0 + h / 2, z]], [0, 0, k], PLAIN, GLIMMER, PICTURE.tiled);
    }
    for (const [x, k] of [[w / 2, 1], [-w / 2, -1]] as const) {
      for (const i of [0, 1, 2]) for (const j of [0, 1]) {
        const [z0, y0] = [-d / 2 + (i * d) / 3, (j * h) / 2];
        seen(s, [[x, y0, z0], [x, y0, z0 + d / 3], [x, y0 + h / 2, z0 + d / 3], [x, y0 + h / 2, z0]], [k, 0, 0], PLAIN, GLIMMER, PICTURE.tiled);
      }
      s.box(x + k * 0.02, 1.02, -1.1, 0.05, 2.04, 0.9, rgb(0x5b6d7a), 0.15);
      s.box(x + k * 0.02, 1.55, 0.7, 0.05, 0.9, 1.5, rgb(0xcfe0e4), 1.4);
    }
    s.box(0, h + 0.06, 0, w + 0.3, 0.12, d + 0.3, EDGE);
    for (const k of [1, -1]) {
      s.place(o.t + k * (w / 2), o.y, o.u, (k * Math.PI) / 2);
      sheet(s, 0, 2.38, 0.05, 1.5, 0.34, PICTURE.word('Service'), 1.6, [1]);
    }
  } else if (o.kind === 'phone') {
    s.box(0, 0.55, 0, 0.09, 1.1, 0.09, IRON);
    s.box(0, 1.5, 0, 0.62, 0.9, 0.5, rgb(0xb7bcbe), 0.2, PICTURE.steel);
    s.box(0, 1.5, 0.26, 0.4, 0.6, 0.04, rgb(0x2a2d30));
    s.box(0, 2.04, 0, 0.7, 0.18, 0.58, rgb(0xb12a72), 0.7);
  } else if (o.kind === 'machine') {
    s.box(0, 0.9, 0, 0.9, 1.8, 0.7, RED, GLIMMER);
    sheet(s, 0, 1.24, 0.356, 0.66, 0.62, PICTURE.front(DATA.shops.findIndex((q) => q.look === 'travel')), 1.6);
    s.box(0, 0.3, 0.355, 0.5, 0.18, 0.01, IRON);
  } else if (o.kind === 'letter') {
    // the section of the platform, on a cube
    // well above the signs with the name, which hang in the same row
    s.box(0, LETTER, 0, 0.62, 0.62, 0.62, BLUE, 0.3);
    s.box(0, LETTER + 0.55, 0, 0.05, 0.5, 0.05, IRON);
    for (let k = 0; k < 4; k++) {
      s.place(o.t, o.y + LETTER, o.u, (k * Math.PI) / 2);
      sheet(s, 0, 0, 0.314, 0.6, 0.6, PICTURE.section(Math.round((o.u + 54) / 34)), 1.2, [1]);
    }
  } else if (o.kind === 'board') {
    tracksOf(o.p).forEach(({ side }) => {
      const x = side * boardAt(o);
      s.box(x, BOARD.y, 0, BOARD.wide, BOARD.high, 0.22, BLUE, 0.2);
      // the flaps are black
      s.box(x, BOARD.y, 0, BOARD.wide - 0.08, BOARD.high - 0.08, 0.226, BLACK);
      for (const q of [-0.8, 0.8]) s.box(x + q, BOARD.y + 0.62, 0, 0.04, 0.5, 0.04, IRON);
    });
    s.box(0, BOARD.y + 0.85, 0, boardAt(o) * 2 + BOARD.wide, 0.1, 0.1, IRON);
  }
  s.place(0, 0, 0);
}
/** Middle of the cubes with the letter of the section, over the platform. */
const LETTER = 4.55;
/** The board over a track side: its middle over the platform, full sizes. */
const BOARD = { y: 3.35, wide: 2.7, high: 0.72 } as const;
const boardAt = (o: Thing): number => {
  const e = across(o.p, o.u)!;
  return Math.min(3.6, (e[1] - e[0]) / 2 - BOARD.wide / 2 - 0.3);
};

function lift(s: Shape, t: number, y: number, u: number): void {
  s.place(t, y, u);
  for (const x of [-0.95, 0.95]) for (const z of [-0.95, 0.95]) s.box(x, 1.35, z, 0.12, 2.7, 0.12, IRON);
  s.box(0, 2.76, 0, 2.1, 0.14, 2.1, EDGE);
  for (const k of [1, -1]) {
    s.box(k * 0.96, 1.3, 0, 0.05, 2.5, 1.8, rgb(0x9fb2b8), 0.35, PICTURE.steel);
    for (const x of [-0.42, 0.42]) s.box(x, 1.1, k * 0.96, 0.82, 2.15, 0.05, METAL, GLIMMER, PICTURE.steel);
    s.box(0, 1.1, k * 0.99, 0.02, 2.15, 0.01, IRON);
  }
  sheet(s, 0, 2.42, 1.0, 1.4, 0.35, PICTURE.word('Aufzug'), 1.4);
  sheet(s, 0, 1.5, 1.0, 0.72, 0.18, PICTURE.word('Außer Betrieb'), 0.8);
  s.place(0, 0, 0);
}

/** The escalator takes the right half of a flight, seen from its foot. */
const ESCALATOR = { wide: 1.0, side: 0.17 } as const;
/** Corner of the moving steps: which side of the flight, and the way up. */
function lane(f: Flight): { t0: number; t1: number } {
  const wide = ESCALATOR.wide + 2 * ESCALATOR.side;
  // going up along +u the right hand is at the smaller t
  return f.way > 0 ? { t0: f.t0, t1: f.t0 + wide } : { t0: f.t1 - wide, t1: f.t1 };
}
const heightAt = (f: Flight, share: number): number => f.low + (f.high - f.low) * share;

/** Both sides of an escalator with their rails, and the plates at its ends. */
function sides(s: Shape, f: Flight): void {
  const { t0, t1 } = lane(f);
  const [a, b] = [f.from - f.way * 0.9, f.to + f.way * 0.7];
  const at = (t: number, u: number, share: number, up: number): P3 => [t, heightAt(f, share) + up, u];
  const run: [number, number][] = [[a, 0], [f.from, 0], [f.to, 1], [b, 1]];
  for (const [x0, x1] of [[t0, t0 + ESCALATOR.side], [t1 - ESCALATOR.side, t1]] as const) for (let i = 0; i < 3; i++) {
    const [[u, g], [v, h]] = [run[i]!, run[i + 1]!];
    for (const [x, k] of [[x0, -1], [x1, 1]] as const) seen(s, [at(x, u, g, -0.2), at(x, v, h, -0.2), at(x, v, h, 0.92), at(x, u, g, 0.92)], [k, 0, 0], METAL, 0.5, PICTURE.steel);
    seen(s, [at(x0 - 0.02, u, g, 0.96), at(x1 + 0.02, u, g, 0.96), at(x1 + 0.02, v, h, 0.96), at(x0 - 0.02, v, h, 0.96)], UP, IRON, 0.05);
    for (const [x, k] of [[x0 - 0.02, -1], [x1 + 0.02, 1]] as const) seen(s, [at(x, u, g, 0.88), at(x, v, h, 0.88), at(x, v, h, 0.96), at(x, u, g, 0.96)], [k, 0, 0], IRON, 0.05);
  }
  for (const [x0, x1] of [[t0, t0 + ESCALATOR.side], [t1 - ESCALATOR.side, t1]] as const) for (const [u, g, k] of [[a, 0, -f.way], [b, 1, f.way]] as const) seen(s, [at(x0, u, g, -0.02), at(x1, u, g, -0.02), at(x1, u, g, 0.96), at(x0, u, g, 0.96)], [0, 0, k], IRON, 0.1);
  for (const [u, v, g] of [[a, f.from, 0], [f.to, b, 1]] as const) seen(s, [at(t0 + 0.1, u, g, 0.03), at(t1 - 0.1, u, g, 0.03), at(t1 - 0.1, v, g, 0.03), at(t0 + 0.1, v, g, 0.03)], UP, METAL, 0.4, PICTURE.steel);
}

/** The steps of all escalators, one deeper than there is room for, and how far every corner goes until the next step is in its place. */
export function buildSteps(): { geometry: THREE.BufferGeometry; moves: Float32Array } {
  const s = new Shape(PICTURE.white);
  const moves: number[] = [];
  for (const f of FLIGHTS) {
    const { t0, t1 } = lane(f);
    const [run, rise] = [(f.to - f.from) / f.n, (f.high - f.low) / f.n];
    const [x0, x1] = [t0 + ESCALATOR.side, t1 - ESCALATOR.side];
    for (let i = 0; i < f.n; i++) {
      const [u, v, y] = [f.from + i * run, f.from + (i + 1) * run, f.low + i * rise + 0.05];
      const before = s.points;
      seen(s, [[x0, y, u], [x1, y, u], [x1, y, v], [x0, y, v]], UP, dim(STEEL, 0.75), 0.5, PICTURE.ribs);
      seen(s, [[x0, y, v], [x1, y, v], [x1, y + rise, v], [x0, y + rise, v]], [0, 0, -f.way], DARK, 0.25, PICTURE.ribs);
      for (const k of [0.02, 0.98]) seen(s, [[x0 + (x1 - x0) * k - 0.02, y + 0.003, u], [x0 + (x1 - x0) * k + 0.02, y + 0.003, u], [x0 + (x1 - x0) * k + 0.02, y + 0.003, v], [x0 + (x1 - x0) * k - 0.02, y + 0.003, v]], UP, YELLOW, 0.5);
      for (let q = before; q < s.points; q++) moves.push(0, rise, run);
    }
  }
  return { geometry: s.geometry(), moves: Float32Array.from(moves) };
}

/** Light of the lamps on the paving, brightest in the middle under each band. */
export function buildLight(): THREE.BufferGeometry {
  const [p, fall, index]: [number[], number[], number[]] = [[], [], []];
  for (const o of PLATFORMS) for (let u = UNDER[0]; u < UNDER[1] - 0.1; u += BAND) {
    const v = Math.min(UNDER[1], u + BAND);
    const [e, g] = [across(o, u), across(o, v)];
    if (!e || !g) continue;
    const base = fall.length;
    [0.02, 0.27, 0.73, 0.98].forEach((share, i) => {
      for (const [q, w] of [[e, u], [g, v]] as const) {
        const t = q[0] + (q[1] - q[0]) * share;
        p.push(t, floorAt(o, t, w) + 0.03, w);
        fall.push(i % 3 ? 0.8 : 0.35);
      }
    });
    // seen from above: t to the right, u towards the eye
    for (let i = 0; i < 3; i++) {
      const [a, b, c, d] = [base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 3];
      index.push(a, b, d, a, d, c);
    }
  }
  const g = geometryOf({ position: [p, 3], aFall: [fall, 1] }, index);
  g.setAttribute('aSeed', new THREE.Uint8BufferAttribute(fall.map(() => 102), 1, true));
  g.computeBoundingSphere();
  return g;
}

/** Hall and passage: shop fronts, lights, signs, windows, the frame of the great board. */
export function buildBelow(): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  const { floor, lid } = PASSAGE;
  for (const f of FRONTS) front(s, floor, f);
  // lights in the ceiling: four long rows, as far as the passage goes
  const main = PASSAGE.foyers[0] as [number, number, number, number];
  for (let t = main[0] + 1.4; t < main[1] - 1; t += 2.4) for (const u of [-3.9, -1.4, 1.4, 3.9]) {
    if (u < main[2] || u > main[3]) continue;
    seen(s, [[t - 0.95, lid - 0.03, u - 0.09], [t + 0.95, lid - 0.03, u - 0.09], [t + 0.95, lid - 0.03, u + 0.09], [t - 0.95, lid - 0.03, u + 0.09]], DOWN, WHITE, LAMP);
  }
  // the numbers of the tracks over the ways up: across the passage and at the foot of the stairs
  for (const f of FLIGHTS) {
    for (const u of Math.abs(f.from) > 7 ? [f.way * 5.3, f.from - f.way * 0.12] : [f.from - f.way * 0.12]) {
      const t = (f.t0 + f.t1) / 2;
      s.place(t, floor + 2.42, u, f.way > 0 ? Math.PI : 0);
      s.box(0, 0, 0, 3.0, 0.42, 0.1, BLUE_BELOW, 0.7);
      sheet(s, -0.72, 0, 0.056, 1.3, 0.36, PICTURE.word('Gleis'), 1.6, [1], WHITE);
      sheet(s, 0.66, 0, 0.056, 1.5, 0.375, PICTURE.tracks(PLATFORMS.indexOf(f.p)), 1.6, [1], WHITE);
    }
  }
  s.place(0, 0, 0);
  // posters between the shops, where a wall is free
  for (const [u, way] of [[main[2], 1], [main[3], -1]] as const) for (let t = main[0] + 2; t < main[1] - 2; t += 1.7) {
    const taken = FRONTS.some((f) => f.u === u && t > f.t0 - 0.9 && t < f.t1 + 0.9) || PASSAGE.foyers.slice(1).some((r) => t > r[0]! - 0.9 && t < r[1]! + 0.9 && r[2]! < u && r[3]! > u) || FLIGHTS.some((f) => f.way === -way && t > f.t0 - 0.9 && t < f.t1 + 0.9);
    if (taken || t > 88) continue;
    s.place(t, floor + 1.45, u, way > 0 ? 0 : Math.PI);
    s.box(0, 0, 0.03, 1.2, 1.7, 0.05, DARK, 0.2);
    sheet(s, 0, 0, 0.06, 1.1, 1.6, PICTURE.poster(Math.round(Math.abs(t * 3) + (way > 0 ? 0 : 3))), 1.3, [1], WHITE);
  }
  s.place(0, 0, 0);
  hall(s);
  for (const o of LOOSE) loose(s, o);
  back(s);
  for (const q of apron()) seen(s, q, UP, half(0x8d8a83), 0.1, PICTURE.concrete);
  return s.geometry();
}
const BLUE_BELOW = paint(0x12479b);

function front(s: Shape, floor: number, f: (typeof FRONTS)[number]): void {
  const i = DATA.shops.indexOf(f.shop);
  const [mid, wide] = [(f.t0 + f.t1) / 2, f.t1 - f.t0];
  const colour = paint(parseInt(f.shop.colour.slice(1), 16));
  s.place(mid, floor, f.u, f.way > 0 ? 0 : Math.PI);
  const n = Math.max(1, Math.round(wide / 3.2));
  const w = (wide - 0.3) / n;
  s.box(0, 1.2, 0.02, wide, 2.4, 0.04, DARK, 0.15);
  for (let k = 0; k < n; k++) {
    const x = -wide / 2 + 0.15 + (k + 0.5) * w;
    // every other pane shows the picture from the other side, so that no two beside each other are the same
    const r = PICTURE.front(i);
    sheet(s, x, 1.24, 0.05, w - 0.08, 2.1, k % 2 ? [r[2], r[1], r[0], r[3]] : r, 1.55, [1], WHITE);
    s.box(x - w / 2, 1.24, 0.09, 0.07, 2.2, 0.1, STEEL, 0.6, PICTURE.steel);
  }
  s.box(wide / 2 - 0.15, 1.24, 0.09, 0.07, 2.2, 0.1, STEEL, 0.6, PICTURE.steel);
  // the counter, with what lies on it
  s.box(0, 0.42, COUNTER / 2, wide - 0.5, 0.84, COUNTER - 0.1, colour, 0.6);
  s.box(0, 0.86, COUNTER / 2, wide - 0.4, 0.05, COUNTER, PALE, 0.9);
  for (let k = 0; k < Math.floor(wide / 0.55); k++) {
    const q = (k * 7 + i * 3) % 11;
    if (q > 7) continue;
    // small things in rows, not one big box
    for (let j = 0; j < 4; j++) {
      const high = 0.05 + ((q + j) % 3) * 0.035;
      s.box(-wide / 2 + 0.5 + k * 0.52 + j * 0.1, 0.885 + high / 2, 0.2 + (q % 3) * 0.07, 0.08, high, 0.13, dim(GOODS[(q + (j >> 1)) % GOODS.length]!, 0.6), 0.45);
    }
  }
  // the name over it, on a box that shines
  s.box(0, 2.5, COUNTER / 2 - 0.03, wide, 0.4, COUNTER - 0.06, colour, 0.9);
  sheet(s, 0, 2.5, COUNTER - 0.05, Math.min(wide - 0.3, 3.9), 0.37, PICTURE.name(i), 2.1, [1], WHITE);
  seen(s, [[-wide / 2, 2.29, 0.06], [wide / 2, 2.29, 0.06], [wide / 2, 2.29, COUNTER - 0.08], [-wide / 2, 2.29, COUNTER - 0.08]], DOWN, WHITE, 3);
  s.place(0, 0, 0);
}
const GOODS: readonly Rgb[] = [0xc8281e, 0xe2c22e, 0x2d62a8, 0x3c8a4c, 0xf1efe8, 0xb06a2c, 0xd98ab0].map(paint);

/** The great board: place on the wall over the way to the trains, sizes. */
const GREAT = { up: 5.6, wide: 13.4, high: 3.5, rows: 9 } as const;
function greatAt(h: readonly number[]): [number, number, number] {
  return [h[0]! + 0.32, PASSAGE.floor + GREAT.up, Math.min(h[3]! - GREAT.wide / 2 - 1, (PASSAGE.foyers[0]![2]! + 20) / 2)];
}
function hall(s: Shape): void {
  const h = hallRoom();
  if (!h) return;
  const [t0, t1, u0, u1, top] = h as [number, number, number, number, number];
  const { floor } = PASSAGE;
  // over the way in: a bright band that says where the trains are
  s.place(t0 + 0.12, floor + 3.05, (u0 + u1) / 2, Math.PI / 2);
  s.box(0, 0, 0, u1 - u0 - 0.6, 0.62, 0.2, WHITE, 1.5);
  for (const x of [-7, 0, 7]) sheet(s, x, 0, 0.106, 2.9, 0.56, PICTURE.word('Zu den Zügen'), 1.7, [1], WHITE);
  const [x, y, z] = greatAt(h);
  s.place(x, y, z, Math.PI / 2);
  s.box(0, 0, -0.08, GREAT.wide + 0.3, GREAT.high + 0.3, 0.4, STEEL, 0.5, PICTURE.steel);
  s.box(0, 0, 0.1, GREAT.wide, GREAT.high, 0.1, BLACK);
  s.box(0, GREAT.high / 2 - 0.27, 0.102, GREAT.wide, 0.54, 0.1, BLUE_BELOW, 0.7);
  sheet(s, -GREAT.wide / 2 + 1.1, GREAT.high / 2 - 0.27, 0.158, 1.9, 0.42, PICTURE.word('Abfahrt'), 1.6, [1], WHITE);
  // tall windows over the board and on the front
  for (const [t, to, y0, y1] of [[t0 + 0.05, 1, floor + 8.2, top - 0.9], [t1 - 0.05, -1, floor + 3.6, top - 0.9]] as const) {
    if (y1 - y0 < 1) continue;
    const n = Math.floor((u1 - u0 - 1.5) / 2.3);
    for (let i = 0; i < n; i++) {
      s.place(t, (y0 + y1) / 2, u0 + (u1 - u0) / 2 + (i - (n - 1) / 2) * 2.3, (to * Math.PI) / 2);
      sheet(s, 0, 0, 0.02, 1.7, y1 - y0, PICTURE.pane, 1.1, [1], WHITE);
    }
  }
  // round lamps on long rods
  for (let t = t0 + 5; t < t1 - 3; t += 5.3) for (let u = u0 + 4; u < u1 - 2; u += 6.7) {
    s.place(t, top - 3.4, u);
    s.box(0, 1.8, 0, 0.04, 3.2, 0.04, DARK, 0.2);
    s.turned(0, 0, [[0.05, -0.1], [0.42, 0], [0.42, 0.12], [0.08, 0.22]], 12, WHITE, 3.2);
  }
  // darker bands of stone run slanting over the floor, as far as the walls
  s.place(0, 0, 0);
  const G = 0.012;
  for (let k = -40; k < 60; k += 5.2) for (const w of [0, 0.62]) {
    const at = (t: number, o: number): number => u0 + k + w + o + (t - t0);
    const p = clip([[t0, at(t0, 0)], [t1, at(t1, 0)], [t1, at(t1, w ? 0.12 : 0.42)], [t0, at(t0, w ? 0.12 : 0.42)]], u0, u1);
    for (let i = 1; i + 1 < p.length; i++) seen(s, [p[0]!, p[i]!, p[i + 1]!, p[i + 1]!].map(([t, u]) => [t, floor + G, u]) as unknown as [P3, P3, P3, P3], UP, half(w ? 0x4a382c : 0x3a2b22), 0.4);
  }
  // a dark skirting round the walls, and a moulding under the ceiling
  for (const [a, b] of [[[t0 + 0.02, u1 - 0.02], [t1, u1 - 0.02]], [[t0, u0 + 0.02], [t1, u0 + 0.02]]] as const) {
    s.box((a[0] + b[0]) / 2, top - 0.3, a[1], t1 - t0, 0.5, 0.24, half(0xf3e8cc), 0.8);
    s.box((a[0] + b[0]) / 2, floor + 3.35, a[1], t1 - t0, 0.14, 0.1, half(0x9a7a50), 0.6);
  }
  // lockers and machines along the front, beside the doors
  const door = PASSAGE.foyers.find((r) => r[0]! >= t1 - 0.01);
  for (let u = u0 + 1.2; u < u1 - 1; u += 1.6) {
    if (door && u > door[2]! - 3.4 && u < door[3]! + 3.4) continue; // the ticket machines are there
    s.place(t1 - 0.02, floor + 0.95, u, -Math.PI / 2);
    s.box(0, 0, 0.25, 1.55, 1.9, 0.5, STEEL, 0.4);
    sheet(s, 0, 0, 0.506, 1.5, 1.85, PICTURE.lockers, 0.9, [1], WHITE);
  }
  s.place(0, 0, 0);
}

/** What of an outline lies between two u: corners t, u. */
function clip(ring: [number, number][], u0: number, u1: number): [number, number][] {
  let p = ring;
  for (const [limit, k] of [[u0, 1], [u1, -1]] as const) {
    const next: [number, number][] = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length]!;
      const [da, db] = [(a[1] - limit) * k, (b[1] - limit) * k];
      if (da >= 0) next.push(a);
      if (da * db < 0) next.push(mix(a, b, da / (da - db)));
    });
    p = next;
  }
  return p;
}

const WOOD = half(0x8a5a30);
const AWNING = half(0x2c2622);
/** What stands about in the hall. In its own frame x runs along it and it looks along +z. */
function loose(s: Shape, o: Loose): void {
  s.place(o.t, PASSAGE.floor, o.u, (o.turn * Math.PI) / 2);
  if (o.kind === 'seats') {
    for (const x of [-1.25, 0, 1.25]) s.box(x, 0.2, 0, 0.07, 0.4, 0.5, IRON, 0.25);
    for (const x of [-1.05, -0.35, 0.35, 1.05]) for (const k of [1, -1]) {
      s.box(x, 0.44, k * 0.28, 0.62, 0.05, 0.44, WOOD, 0.8);
      s.box(x, 0.72, k * 0.05, 0.62, 0.42, 0.04, WOOD, 0.75);
    }
  } else if (o.kind === 'kiosk') {
    const [w, d] = [4.8, 3.2];
    s.box(0, 0.08, 0, w, 0.16, d, IRON, 0.3);
    s.box(0, 0.62, 0, w - 0.1, 0.92, d - 0.1, half(0x7a2f22), 0.75);
    s.box(0, 1.11, 0, w + 0.24, 0.07, d + 0.24, half(0xd8cdb4), 0.95);
    // the goods stand behind glass all round, bright from within
    for (const [k, wide, deep] of [[0, w - 0.5, d / 2 - 0.25], [1, d - 0.5, w / 2 - 0.25], [2, w - 0.5, d / 2 - 0.25], [3, d - 0.5, w / 2 - 0.25]] as const) {
      s.place(o.t, PASSAGE.floor, o.u, ((o.turn + k) * Math.PI) / 2);
      sheet(s, 0, 1.75, deep, wide, 1.2, PICTURE.front(DATA.shops.findIndex((q) => q.look === (k % 2 ? 'coffee' : 'press'))), 1.5, [1], WHITE);
      sheet(s, 0, 2.62, deep + 0.262, Math.min(wide, 3), 0.3, PICTURE.word('Service'), 1.4, [1], WHITE);
      // the slope of the awning
      const [a, b] = [wide / 2 + 0.3, wide / 2 + 0.75];
      seen(s, [[-b, 2.42, deep + 0.7], [b, 2.42, deep + 0.7], [a, 2.85, deep + 0.25], [-a, 2.85, deep + 0.25]], [0, 1, 1], AWNING, 0.5);
      seen(s, [[-b, 2.42, deep + 0.7], [b, 2.42, deep + 0.7], [a, 2.4, deep], [-a, 2.4, deep]], DOWN, WHITE, 1.6);
      for (const x of [-a + 0.1, a - 0.1]) s.box(x, 1.75, deep, 0.09, 1.3, 0.09, STEEL, 0.6);
    }
    s.place(o.t, PASSAGE.floor, o.u, (o.turn * Math.PI) / 2);
    s.box(0, 2.88, 0, w, 0.12, d, AWNING, 0.4);
  } else if (o.kind === 'trolleys') {
    // pushed into one another
    for (let i = 0; i < o.n; i++) {
      const z = (i - (o.n - 1) / 2) * 0.28;
      s.box(0, 0.2, z, 0.5, 0.03, 0.62, METAL, 0.7);
      for (const x of [-0.25, 0.25]) s.box(x, 0.58, z - 0.32, 0.03, 0.8, 0.03, METAL, 0.7);
      s.box(0, 0.98, z - 0.32, 0.56, 0.05, 0.05, half(0xb3261e), 0.7);
      s.box(0, 0.6, z - 0.31, 0.46, 0.02, 0.02, METAL, 0.7);
      for (const [x, q] of [[-0.24, -0.26], [0.24, -0.26], [0, 0.28]] as const) s.box(x, 0.07, z + q, 0.04, 0.14, 0.14, DARK, 0.3);
    }
  } else {
    s.box(0, 0.98, 0, 0.88, 1.95, 0.68, half(0x3c4a58), 0.7);
    s.box(0, 1.84, 0.345, 0.8, 0.2, 0.02, YELLOW, 1.3);
    s.box(0, 1.38, 0.345, 0.46, 0.36, 0.02, paint(0xa8d4ee), 2);
    for (let i = 0; i < 4; i++) s.box(0, 1.27 + i * 0.075, 0.358, 0.36, 0.018, 0.004, DARK, 0.2);
    s.box(0.3, 1.32, 0.345, 0.12, 0.2, 0.02, STEEL, 0.8);
    s.box(-0.3, 1.32, 0.345, 0.1, 0.05, 0.02, DARK, 0.2);
    s.box(0, 0.68, 0.345, 0.52, 0.2, 0.02, DARK, 0.15);
  }
  s.place(0, 0, 0);
}

/** The back entrance: a frame of steel with fixed panes and a way through in the middle, daylight in the pane over it. */
function back(s: Shape): void {
  if (!BACK) return;
  const [t, , u0, u1, floor, lid] = BACK as [number, number, number, number, number, number];
  const way = 1.7;
  const [high, x] = [2.25, t + 0.35];
  for (const u of [u0 + 0.06, -way * 1.02 - 1.7, -way, way, way * 1.02 + 1.7, u1 - 0.06]) s.box(x, (floor + lid) / 2, u, 0.12, lid - floor, 0.12, STEEL, 0.8, PICTURE.steel);
  for (const y of [floor + high, lid - 0.05]) s.box(x, y, 0, 0.12, 0.1, u1 - u0, STEEL, 0.8);
  for (const k of [1, -1]) {
    s.place(x, floor, 0, (k * Math.PI) / 2);
    // the way out, seen from the passage; the name of the station, seen from the square
    s.box(0, high + 0.24, 0.07, u1 - u0 - 0.3, 0.32, 0.05, BLUE_BELOW, 0.8);
    sheet(s, 0, high + 0.24, 0.1, k > 0 ? 1.3 : 4, 0.3, k > 0 ? PICTURE.word('Ausgang') : PICTURE.board, 1.6, [1], WHITE);
    // bars at the height of a hand on the fixed panes
    for (const u of [-1, 1]) s.box(u * (way + (u1 - way) / 2), 1.02, 0, u1 - way, 0.05, 0.05, STEEL, 0.8);
    for (const u of [-1, 1]) s.box(u * (way + 0.12), 1.1, 0.09, 0.04, 0.6, 0.04, DARK, 0.4);
  }
  s.place(0, 0, 0);
}

/** The letters on the great board. */
export function buildGreat(list: readonly Row[]): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  const h = hallRoom();
  if (!h) return s.geometry();
  s.place(...greatAt(h), Math.PI / 2);
  const left = -GREAT.wide / 2 + 0.25;
  const [high, z] = [0.25, 0.158];
  const head = GREAT.high / 2 - 0.42;
  list.slice(0, GREAT.rows).forEach((r, i) => {
    const y = head - 0.44 - i * 0.315;
    for (const [x, w, most] of [[0, r.when, 1.6], [2.3, r.ref, 1.4], [4.0, r.to, 3.2], [7.4, r.via, 4.6], [12.35, r.track, 0.6]] as const) text(s, w, left + x, y, z, 1, high, WHITE, 2.4, most);
    s.quad([left, y - 0.035, z - 0.004], [-left, y - 0.035, z - 0.004], [-left, y - 0.02, z - 0.004], [left, y - 0.02, z - 0.004], PALE, 0.5);
  });
  s.place(0, 0, 0);
  return s.geometry();
}

/** The letters on the boards over the platforms; `rowOf` gives what a track says, null = nobody gets in. */
export function buildBoards(rowOf: (track: string) => Row | null): THREE.BufferGeometry {
  const s = new Shape(PICTURE.white);
  const said = new Map<string, Row | null>();
  for (const o of THINGS) {
    if (o.kind !== 'board') continue;
    for (const { name, side } of tracksOf(o.p)) {
      if (!said.has(name)) said.set(name, rowOf(name));
      const r = said.get(name) ?? null;
      s.place(o.t + side * boardAt(o), o.y + BOARD.y, o.u);
      for (const k of [1, -1]) {
        const left = -BOARD.wide / 2 + 0.08;
        text(s, name, left, -0.24, 0.116, k, 0.5, PLAIN, 1.8, 0.56);
        if (!r) {
          text(s, 'Nicht einsteigen', left + 0.68, -0.09, 0.116, k, 0.2, PLAIN, 1.8);
          continue;
        }
        text(s, r.ref, left + 0.68, 0.06, 0.116, k, 0.2, PLAIN, 1.8);
        text(s, r.when, BOARD.wide / 2 - 0.08 - r.when.length * 0.114, 0.06, 0.116, k, 0.19, PLAIN, 1.8);
        text(s, r.to, left + 0.68, -0.16, 0.116, k, 0.21, PLAIN, 1.8, 1.8);
        text(s, r.via, left + 0.68, -0.31, 0.116, k, 0.11, PLAIN, 1.8, 1.8);
      }
    }
  }
  s.place(0, 0, 0);
  return s.geometry();
}
