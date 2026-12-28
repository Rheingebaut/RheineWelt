// Builds what stands at the ski race out of triangles: the snow, barriers with banners, arches, stands, flags, the range, the penalty
// loop. In pieces, so that no picture has to wait for all of it.
import * as THREE from 'three';
import { Shape, rgb, type Rgb } from '../../../world/market/shape';
import { gear } from './gear';
import { PICTURE } from './look';
import { fans, shotOver, snowLine, standRows, type Fan, type Loop, type SkiPlan } from './plan';

type V = [number, number, number];
export interface Site {
  plan: SkiPlan;
  /** Everything is drawn round this. */
  origin: { x: number; y: number; z: number };
  ground(x: number, z: number): number | null;
  /** Nothing solid stands here. */
  free(x: number, z: number): boolean;
  /** Which banner has this text. */
  banner(text: string): number;
}

const WHITE: Rgb = [0.86, 0.89, 0.94];
const GROOVE: Rgb = [0.27, 0.35, 0.54];
const RIM: Rgb = [0.74, 0.76, 0.79];
const DIRTY: Rgb = [0.62, 0.64, 0.66];
const STEEL = rgb(0x8f959c);
const DARK = rgb(0x24272d);

/** A round bar between two points. */
export function bar(o: Shape, a: V, b: V, r0: number, r1: number, colour: Rgb, sides = 5, glow = 0): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize();
  const v = d.clone().cross(u);
  const at = (c: V, r: number, k: number): V => {
    const [s, t] = [Math.sin((k / sides) * 2 * Math.PI) * r, Math.cos((k / sides) * 2 * Math.PI) * r];
    return [c[0] + u.x * t + v.x * s, c[1] + u.y * t + v.y * s, c[2] + u.z * t + v.z * s];
  };
  for (let k = 0; k < sides; k++) {
    o.quad(at(a, r0, k), at(a, r0, k + 1), at(b, r1, k + 1), at(b, r1, k), colour, glow);
    o.tri(b, at(b, r1, k), at(b, r1, k + 1), colour, glow);
    o.tri(a, at(a, r0, k + 1), at(a, r0, k), colour, glow);
  }
}

/** A lump of snow is never twice the same: about 0 to 1, by the metre along the track. */
const lump = (s: number, side: number): number => 0.5 + 0.27 * Math.sin(s * 0.43 + side * 2) + 0.16 * Math.sin(s * 1.31 + side) + 0.07 * Math.sin(s * 2.7);
/** Metres along the track of one length of the snow's picture. */
const GRAIN = 12;

/** A band of snow along a loop, from s0 to s1, with `bank` metres of cleared snow heaped at its edges, grey towards the street. */
function band(o: Shape, site: Site, loop: Loop, top: Float32Array, s0: number, s1: number, half: number, grooves: readonly number[], bank = 0): void {
  const { origin } = site;
  const cut: [number, number, Rgb][] = [[-half - 0.62, -0.6, DIRTY], [-half - 0.44, -0.12, RIM], [-half - 0.18, 0, WHITE], [-half, 0, WHITE]];
  for (const g of grooves) cut.push([g - 0.085, 0.014, WHITE], [g - 0.055, -0.05, GROOVE], [g + 0.055, -0.05, GROOVE], [g + 0.085, 0.014, WHITE]);
  cut.push([half, 0, WHITE], [half + 0.18, 0, WHITE], [half + 0.44, -0.12, RIM], [half + 0.62, -0.6, DIRTY]);
  const y = (s: number): number => {
    const f = (((s % loop.length) + loop.length) % loop.length) / (loop.length / top.length);
    const i = Math.floor(f) % top.length;
    return top[i]! + (top[(i + 1) % top.length]! - top[i]!) * (f - Math.floor(f));
  };
  const [u0, v0, u1, v1] = PICTURE.snow;
  const n = Math.max(1, Math.round((s1 - s0) / 0.75));
  for (let i = 0; i < n; i++) {
    const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
    for (let k = 0; k + 1 < cut.length; k++) {
      const [l, r] = [cut[k]!, cut[k + 1]!];
      const at = (s: number, c: [number, number, Rgb]): V => {
        const p = loop.at(s, c[0]);
        const out = Math.abs(c[0]) - half;
        const heaped = bank && out > 0.1 && out < 0.5 ? bank * (0.35 + lump(s, Math.sign(c[0]))) * (out < 0.3 ? 1 : 0.8) : 0;
        return [p.x - origin.x, y(s) + c[1] + heaped - origin.y, p.z - origin.z];
      };
      const tex = (s: number, c: [number, number, Rgb]): [number, number] => [u0 + (u1 - u0) * Math.abs(1 - ((s / GRAIN) % 2)), v0 + (v1 - v0) * (0.5 + (c[0] / (half + 1)) * 0.45)];
      const [p, q, w, x] = [at(a, l), at(a, r), at(b, r), at(b, l)];
      const [tp, tq, tw, tx] = [tex(a, l), tex(a, r), tex(b, r), tex(b, l)];
      o.tri(p, q, w, [l[2], r[2], r[2]], 0, [...tp, ...tq, ...tw]);
      o.tri(p, w, x, [l[2], r[2], l[2]], 0, [...tp, ...tw, ...tx]);
    }
  }
}

/** Fences beside a loop: a net or a banner from post to post. `gap` = no fence there. */
function fence(o: Shape, site: Site, loop: Loop, s0: number, s1: number, u: number, gap: (s: number, x: number, z: number) => boolean, banners: readonly number[]): void {
  const { origin, ground } = site;
  const n = Math.max(1, Math.round((s1 - s0) / 2.5));
  const open = (i: number): boolean => {
    const s = s0 + ((s1 - s0) * (i + 0.5)) / n;
    const { x, z } = loop.at(s, u);
    return i < 0 || i >= n || gap(s, x, z);
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
    const [p, q] = [loop.at(a, u), loop.at(b, u)];
    if (open(i)) continue;
    const [yp, yq] = [ground(p.x, p.z) ?? origin.y, ground(q.x, q.z) ?? origin.y];
    const at = (e: typeof p, y: number, h: number): V => [e.x - origin.x, y - origin.y + h, e.z - origin.z];
    // a banner is as long as two fences: its first half, then its second; where only one fence stands there is a net
    const cloth = i % 3 !== 2 && !open(i % 3 ? i - 1 : i + 1);
    const [u0, v0, u1, v1] = cloth ? PICTURE.banner(banners[(Math.floor(i / 3) + Math.round(s0 / 7.5)) % banners.length]!) : PICTURE.net;
    const half = (u0 + u1) / 2;
    const flip = u > 0; // read from the track and from behind the same: each side has its own cloth
    const first = (i % 3 === 0) !== flip;
    const side: [number, number, number, number] = cloth ? (first ? [u0, v0, half, v1] : [half, v0, u1, v1]) : [u0, v0, u1, v1];
    const [l, r] = flip ? [p, q] : [q, p];
    const [yl, yr] = flip ? [yp, yq] : [yq, yp];
    const plain: Rgb = [0.95, 0.95, 0.95];
    // a cloth hangs in front of the posts, or they would stand in its letters
    const out = cloth ? Math.sign(u) * 0.035 : 0;
    const [lf, rf] = [flip ? a : b, flip ? b : a].map((e) => loop.at(e, u - out)) as [typeof p, typeof p];
    o.quad(at(rf, yr, 0.12), at(lf, yl, 0.12), at(lf, yl, 1.02), at(rf, yr, 1.02), plain, 0, side); // seen from the track
    o.quad(at(l, yl, 0.12), at(r, yr, 0.12), at(r, yr, 1.02), at(l, yl, 1.02), [0.75, 0.76, 0.78], 0, PICTURE.net);
    bar(o, at(p, yp, 0), at(p, yp, 1.08), 0.022, 0.022, STEEL, 4);
    bar(o, at(p, yp, 1.05), at(q, yq, 1.05), 0.02, 0.02, STEEL, 4);
    const foot = { x: p.x - p.dz * Math.sign(u) * 0.5, z: p.z + p.dx * Math.sign(u) * 0.5 };
    bar(o, at(p, yp, 0.02), [foot.x - origin.x, yp + 0.02 - origin.y, foot.z - origin.z], 0.02, 0.02, STEEL, 3);
  }
}

/** Snow that was spilled over the barriers: small flat heaps at their feet, `u` from the middle of the track. */
function spill(o: Shape, site: Site, loop: Loop, s0: number, s1: number, u: number, gap: (s: number) => boolean): void {
  const { origin, ground } = site;
  const [u0, v0, u1, v1] = PICTURE.snow;
  const side = Math.sign(u);
  for (let s = s0 + 0.3; s < s1; s += 0.55) {
    const k = lump(s * 5.3, side * 3);
    if (k < 0.38 || gap(s)) continue;
    const c = loop.at(s, u + side * (0.02 + 0.4 * lump(s * 3.1, side)));
    const y = ground(c.x, c.z);
    if (y === null) continue;
    const [long, wide] = [0.22 + 0.5 * k, 0.1 + 0.24 * k];
    const top: V = [c.x - origin.x, y + 0.022 + 0.016 * k - origin.y, c.z - origin.z];
    const N = 16;
    const rim = Array.from({ length: N }, (_, i): V => {
      const a = (i / N) * 2 * Math.PI;
      const r = 0.8 + 0.13 * Math.sin(a * 2 + s * 7) + 0.09 * Math.sin(a * 5 + s * 3);
      const [d, w] = [Math.cos(a) * long * r, Math.sin(a) * wide * r];
      return [top[0] + c.dx * d - c.dz * w, y + 0.004 - origin.y, top[2] + c.dz * d + c.dx * w];
    });
    const tex = (a: number): [number, number] => [u0 + (u1 - u0) * (0.5 + 0.06 * Math.cos(a)), v0 + (v1 - v0) * (0.5 + 0.1 * Math.sin(a))];
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N) * 2 * Math.PI, ((i + 1) / N) * 2 * Math.PI];
      o.tri(top, rim[(i + 1) % N]!, rim[i]!, [WHITE, WHITE, WHITE], 0, [...tex(0), ...tex(b), ...tex(a)]);
    }
  }
}

/** Bars of a clock's digit: a b c d e f g. */
const SEVEN = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f] as const;
const AMBER = rgb(0xffb21e);
/** Digits of light, `h` high, their middle at x, y on the plane z; `f` = 1 seen from +z, −1 from behind. */
function digits(o: Shape, text: string, x: number, y: number, z: number, h: number, f: 1 | -1): void {
  const w = h * 0.52;
  let at = x - f * ((text.length * h * 0.78) / 2 - w / 2);
  const line = (cx: number, cy: number, lw: number, lh: number): void => o.box(cx, cy, z, lw, lh, 0.012, AMBER, 3);
  for (const c of text) {
    const n = SEVEN[Number(c)];
    if (n === undefined) {
      line(at, y - h * 0.24, h * 0.1, h * 0.1);
      if (c === ':') line(at, y + h * 0.24, h * 0.1, h * 0.1);
    } else [[0, 0.5], [0.5, 0.25], [0.5, -0.25], [0, -0.5], [-0.5, -0.25], [-0.5, 0.25], [0, 0]].forEach(([dx, dy], i) => {
      if (n & (1 << i)) line(at + dx! * w * f, y + dy! * h * 0.96, dx ? h * 0.1 : w * 0.8, dx ? h * 0.4 : h * 0.1);
    });
    at += f * h * 0.78;
  }
}

/** The first arch is start and finish: it carries the clock, and lines are drawn under it. */
function arch(o: Shape, site: Site, a: { at: [number, number]; text: string; colour: string }, top: Float32Array, first: boolean): void {
  const { plan, origin, ground } = site;
  const { loop } = plan;
  const { s } = loop.near(a.at[0], a.at[1]);
  const m = loop.at(s);
  const foot = plan.place.width / 2 + 1.15; // clear of the fence
  const y = Math.min(...[-foot, foot].map((u) => ground(loop.at(s, u).x, loop.at(s, u).z) ?? origin.y));
  o.place(m.x - origin.x, y - origin.y, m.z - origin.z, Math.atan2(-m.dx, -m.dz));
  const c = rgb(parseInt(a.colour.slice(1), 16));
  const snow = top[Math.floor(s / (loop.length / top.length)) % top.length]! - y;
  const clear = snow + 3.5;
  for (const x of [-foot, foot]) {
    o.box(x, (clear + 1) / 2, 0, 0.7, clear + 1, 0.7, c);
    o.box(x, 0.1, 0, 1.1, 0.2, 1.1, DARK);
    // seams of the inflated cloth, and lines that hold it
    for (let h = 0.9; h < clear; h += 0.9) o.box(x, h, 0, 0.72, 0.025, 0.72, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6]);
    for (const z of [-1.9, 1.9]) bar(o, [x, clear + 0.8, 0], [x + Math.sign(x) * 0.5, 0, z], 0.008, 0.008, DARK, 3);
  }
  o.box(0, clear + 0.5, 0, 2 * foot - 0.7, 1, 0.5, c);
  const wide = Math.min(foot - 0.5, 3.6);
  const t = PICTURE.banner(site.banner(a.text));
  for (const f of [1, -1] as const) {
    const z = f * 0.262;
    o.quad([-wide * f, clear + 0.06, z], [wide * f, clear + 0.06, z], [wide * f, clear + 0.94, z], [-wide * f, clear + 0.94, z], [1, 1, 1], 0.12, t);
    if (first) digits(o, '0:00.0', 0, clear + 1.4, f * 0.135, 0.42, f);
  }
  if (first) {
    o.box(0, clear + 1.4, 0, 2.5, 0.74, 0.24, DARK);
    for (const [z, wideness, colour] of [[0, 0.12, rgb(0xc4171f)], [2.2, 0.05, rgb(0x3b62b4)], [4.4, 0.05, rgb(0x3b62b4)]] as const) o.box(0, snow + 0.012, z, plan.place.width - 0.1, 0.02, wideness, colour);
    // eyes of the timing on both sides
    for (const x of [-foot + 0.75, foot - 0.75]) {
      bar(o, [x, 0, 0.5], [x, snow + 0.6, 0.5], 0.02, 0.02, DARK, 4);
      o.box(x, snow + 0.6, 0.5, 0.1, 0.14, 0.12, rgb(0xe5a417));
    }
  }
  o.at.identity();
}

/** Mats round masts that nobody could take away. */
function posts(o: Shape, site: Site): void {
  for (const [x, z] of site.plan.place.posts ?? []) {
    const y = (site.ground(x, z) ?? site.origin.y) - site.origin.y;
    const [a, b] = [x - site.origin.x, z - site.origin.z];
    for (let k = 0; k < 3; k++) bar(o, [a, y + k * 0.75, b], [a, y + k * 0.75 + 0.73, b], 0.36, 0.36, rgb(k % 2 ? 0xf2f2ee : 0x1c4f96), 10);
  }
}

function stands(o: Shape, site: Site): void {
  const { plan, origin, ground } = site;
  for (const t of plan.place.stands) for (const q of standRows(t, plan)) {
    const mid = { x: q.x + (q.ux * q.len) / 2, z: q.z + (q.uz * q.len) / 2 };
    const y = ground(mid.x, mid.z) ?? origin.y;
    o.place(mid.x - origin.x, y - origin.y, mid.z - origin.z, Math.atan2(-q.uz, q.ux));
    o.box(0, q.up - 0.05, 0, q.len, 0.08, 0.72, rgb(0x9b7a52));
    o.box(0, q.up / 2 - 0.05, 0.3, q.len, q.up, 0.05, DARK);
    for (const x of [-q.len / 2, q.len / 2]) bar(o, [x, 0, 0], [x, q.up + 1, 0], 0.03, 0.03, STEEL, 4);
  }
  o.at.identity();
}

/** No country has these. */
const FLAGS = [[0xc4171f, 0x1c4f96], [0x1c4f96, 0xe5a417], [0x15633f, 0xe5a417], [0xe5a417, 0xc4171f], [0x5b3a86, 0xf4f3ee]] as const;

function flags(o: Shape, site: Site): void {
  const { plan, origin, ground, free } = site;
  const { loop, place } = plan;
  for (let s = 6, i = 0; s < loop.length; s += 13, i++) for (const side of [-1, 1]) {
    const p = loop.at(s, side * (place.width / 2 + 0.95));
    if (shotOver(place, p.x, p.z) || !free(p.x, p.z)) continue;
    const y = (ground(p.x, p.z) ?? origin.y) - origin.y;
    const [x, z] = [p.x - origin.x, p.z - origin.z];
    bar(o, [x, y, z], [x, y + 4.6, z], 0.035, 0.025, STEEL, 5);
    const [a, b] = FLAGS[(i + (side > 0 ? 2 : 0)) % FLAGS.length]!;
    // a long cloth down the pole, a little blown
    const [wx, wz] = [-p.dx * 0.95 - p.dz * 0.15, -p.dz * 0.95 + p.dx * 0.15];
    const at = (k: number, h: number): V => [x + wx * k * 0.8, y + 4.5 - h, z + wz * k * 0.8 + Math.sin(k * 3 + i) * 0.05];
    for (const [h0, h1, colour] of [[0, 1.3, a], [1.3, 1.8, b], [1.8, 2.9, a]] as const) for (const [k0, k1] of [[0.05, 0.5], [0.5, 1]] as const) {
      o.quad(at(k0, h1), at(k1, h1), at(k1, h0), at(k0, h0), rgb(colour));
      o.quad(at(k1, h1), at(k0, h1), at(k0, h0), at(k1, h0), rgb(colour));
    }
  }
}

/** One lane has five discs; they are drawn apart (they turn white), here only the frame. */
export const discsOf = (plan: SkiPlan, lane: number): { x: number; z: number; up: number }[] => [-2, -1, 0, 1, 2].map((k) => ({ x: plan.place.range.targets, z: plan.place.range.lanes[lane]! + k * 0.26, up: 1.05 }));

function range(o: Shape, site: Site, floor: number): void {
  const { origin } = site;
  const { range: r } = site.plan.place;
  const [z0, z1] = [Math.min(...r.lanes) - 1.6, Math.max(...r.lanes) + 1.6];
  const at = (x: number, y: number, z: number): V => [x - origin.x, floor + y - origin.y, z - origin.z];
  const [u0, v0, u1, v1] = PICTURE.snow;
  // the field: snow from the mats to the wall
  const N = 12;
  for (let i = 0; i < N; i++) {
    const [xa, xb] = [r.mats + 2.6 + ((r.wall - r.mats - 2.6) * i) / N, r.mats + 2.6 + ((r.wall - r.mats - 2.6) * (i + 1)) / N];
    o.quad(at(xb, 0, z1), at(xa, 0, z1), at(xa, 0, z0), at(xb, 0, z0), WHITE, 0, [u0, v0, u1, v1]);
  }
  for (const z of [z0, z1]) {
    // the edge falls off to the square like a bank
    const f = z === z1 ? 1 : -1;
    const n = Math.round((r.mats + 2.6 - r.wall) / 1.5);
    for (let i = 0; i < n; i++) {
      const [xa, xb] = [r.wall + ((r.mats + 2.6 - r.wall) * i) / n, r.wall + ((r.mats + 2.6 - r.wall) * (i + 1)) / n];
      const rim = (x: number): V => at(x, 0.12 * lump(x, f), z + f * 0.2);
      const foot = (x: number): V => at(x, -0.5, z + f * (0.6 + 0.15 * lump(x * 1.7, f)));
      const row = (a: V, b: V, c: V, d: V, low: Rgb, high: Rgb): void => {
        const [p, q] = f > 0 ? [a, b] : [b, a];
        const [v, w] = f > 0 ? [c, d] : [d, c];
        o.tri(p, q, v, [low, low, high], 0);
        o.tri(p, v, w, [low, high, high], 0);
      };
      row(foot(xa), foot(xb), rim(xb), rim(xa), DIRTY, WHITE);
      row(rim(xa), rim(xb), at(xb, 0, z), at(xa, 0, z), WHITE, WHITE);
    }
  }
  // the wall that stops every shot: timber, twice a man's height, with wings
  const mid = (z0 + z1) / 2;
  const wood = rgb(0x6e5236);
  for (let k = 0; k < 9; k++) o.box(r.wall - origin.x, floor + 0.2 + k * 0.4 - origin.y, mid - origin.z, 0.5, 0.385, z1 - z0 + 0.8, k % 2 ? wood : rgb(0x7c5e3f));
  for (const z of [z0 - 0.3, z1 + 0.3]) o.box(r.wall + 2.5 - origin.x, floor + 1.3 - origin.y, z - origin.z, 5, 2.6, 0.3, wood);
  r.lanes.forEach((z, i) => {
    // discs in a white frame, the number above; the mat
    o.box(r.targets - 0.06 - origin.x, floor + 1.05 - origin.y, z - origin.z, 0.08, 0.36, 1.5, [0.93, 0.93, 0.9]);
    o.box(r.targets - 0.06 - origin.x, floor + 0.43 - origin.y, z - origin.z, 0.06, 0.86, 0.08, DARK);
    o.box(r.mats - origin.x, floor + 0.025 - origin.y, z - origin.z, 2.2, 0.05, 1.5, i % 2 ? rgb(0x1c4f96) : rgb(0x2a6b45));
    o.box(r.targets - 0.06 - origin.x, floor + 1.5 - origin.y, z - origin.z, 0.05, 0.4, 0.5, i % 2 ? rgb(0x1c4f96) : rgb(0x2a6b45));
    // small flags that show the wind
    bar(o, at(r.mats - 12 - (i % 2) * 14, 0, z + 1.25), at(r.mats - 12 - (i % 2) * 14, 1.1, z + 1.25), 0.012, 0.012, STEEL, 3);
    o.tri(at(r.mats - 12 - (i % 2) * 14, 1.1, z + 1.25), at(r.mats - 12 - (i % 2) * 14, 0.86, z + 1.25), at(r.mats - 12.3 - (i % 2) * 14, 0.95, z + 1.5), rgb(0xd8302a));
    o.tri(at(r.mats - 12 - (i % 2) * 14, 0.86, z + 1.25), at(r.mats - 12 - (i % 2) * 14, 1.1, z + 1.25), at(r.mats - 12.3 - (i % 2) * 14, 0.95, z + 1.5), rgb(0xd8302a));
  });
  // four masts with floodlights
  for (const [x, z] of [[r.mats + 1.6, z0 - 1.2], [r.mats + 1.6, z1 + 1.2], [r.wall + 6, z0 - 1.2], [r.wall + 6, z1 + 1.2]] as const) {
    bar(o, at(x, 0, z), at(x, 9, z), 0.09, 0.06, STEEL, 6);
    for (const k of [-0.5, 0.5]) o.box(x - origin.x, floor + 8.8 - origin.y, z + k - origin.z, 0.25, 0.4, 0.7, [1, 0.97, 0.9], 6);
  }
}

/** Two pairs of grooves on the right, metres from the edge to the middle of each; the rest is for skating. */
const GROOVES = [0.6, 1.8] as const;

/** Pieces of the track are this long, metres: what is behind the player is not drawn. */
const PIECE = 108;

export interface Work {
  /** One step of the building; each gives a mesh. */
  steps: { name: string; make(): THREE.BufferGeometry }[];
  top: Float32Array;
  penaltyTop: Float32Array;
  /** Height of the shooting range. */
  floor: number;
  people: readonly Fan[];
}

/** `photo`: with the small things that only a large picture shows. */
export function work(site: Site, photo = false): Work {
  const { plan, ground, free } = site;
  const { loop, place } = plan;
  const top = snowLine(plan, ground);
  const half = place.width / 2;
  const { range: r } = place;
  let floor = -Infinity;
  for (const z of r.lanes) for (let x = r.wall; x <= r.mats + 2; x += 2) floor = Math.max(floor, ground(x, z) ?? -Infinity);
  floor = (floor === -Infinity ? site.origin.y : floor) + 0.1;
  const n = Math.round(plan.penalty.length);
  let high = -Infinity;
  for (let i = 0; i < n; i++) for (const u of [-1.6, 1.6]) high = Math.max(high, ground(plan.penalty.at(i, u).x, plan.penalty.at(i, u).z) ?? -Infinity);
  const penaltyTop = new Float32Array(n).fill((high === -Infinity ? site.origin.y : high) + 0.1);
  const people = fans(plan, free);
  const shape = (fill: (o: Shape) => void): THREE.BufferGeometry => {
    const o = new Shape(PICTURE.white);
    fill(o);
    return o.geometry();
  };
  const pieces = Math.ceil(loop.length / PIECE);
  const banners = place.banners.map(site.banner);
  const steps: Work['steps'] = [];
  for (let i = 0; i < pieces; i++) {
    const [s0, s1] = [i * PIECE, Math.min(loop.length, (i + 1) * PIECE)];
    steps.push({
      name: `snow ${i}`,
      make: () => shape((o) => {
        band(o, site, loop, top, s0, s1, half, GROOVES.flatMap((g) => [half - g - 0.13, half - g + 0.13]), 0.2);
        const gate = (s: number): boolean => Math.abs(((s - plan.gate + loop.length * 1.5) % loop.length) - loop.length / 2) < 7;
        fence(o, site, loop, s0, s1, half + 0.7, () => false, banners);
        spill(o, site, loop, s0, s1, half + 0.78, () => false);
        spill(o, site, loop, s0, s1, -half - 0.78, (s) => plan.atRange(s) || gate(s));
        fence(o, site, loop, s0, s1, -half - 0.7, (s) => plan.atRange(s) || gate(s), banners);
      }),
    });
  }
  steps.push({
    name: 'range',
    make: () => shape((o) => {
      range(o, site, floor);
      band(o, site, plan.penalty, penaltyTop, 0, plan.penalty.length, 1.6, [-0.15, 0.15]);
      stands(o, site);
      place.arches.forEach((a, i) => arch(o, site, a, top, !i));
      posts(o, site);
      flags(o, site);
    }),
  });
  steps.push({ name: 'gear', make: () => shape((o) => gear(o, site, false)) });
  if (photo) steps.push({ name: 'gear for pictures', make: () => shape((o) => gear(o, site, true)) });
  return { steps, top, penaltyTop, floor, people };
}
