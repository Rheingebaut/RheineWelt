// What stands about at a ski race beside the track: the speaker's tower, a camera crane, tents, racks of skis, loudspeakers, a heap of snow
// with shovels, and for large pictures also small things. All of it out of triangles in the race's one material, placed along the loop.
import { rgb, type Shape } from '../../../world/market/shape';
import { bar, type Site } from './build';
import { PICTURE } from './look';
import { shotOver } from './plan';

type V = [number, number, number];
const STEEL = rgb(0x8f959c);
const DARK = rgb(0x24272d);
const WOOD = rgb(0x9b7a52);
const RED = rgb(0xc4171f);
const BLUE = rgb(0x1c4f96);
const WHITE = rgb(0xeeeeea);
const YELLOW = rgb(0xe5a417);
const SNOW = [0.86, 0.89, 0.94] as const;
const GREY = [0.62, 0.64, 0.66] as const;

/** Metres after the start (`s`) and to the right of the track's edge (`u`, negative = to the left of the left edge); `turn` = radians to the left. */
interface Piece {
  s: number;
  u: number;
  /** Free room it needs, metres to each side. */
  room: number;
  turn?: number;
  /** Drawn only for large pictures. */
  photo?: boolean;
  /** In its own frame: +x right, −z in the direction of the race, y from the ground. */
  make(o: Shape, k: number): void;
}

const sign = (o: Shape, site: Site, text: string, x: number, y: number, z: number, w: number, h: number, back = true): void => {
  const t = PICTURE.banner(site.banner(text));
  o.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], [1, 1, 1], 0, t);
  if (back) o.quad([x + w / 2, y, z - 0.03], [x - w / 2, y, z - 0.03], [x - w / 2, y + h, z - 0.03], [x + w / 2, y + h, z - 0.03], [0.8, 0.8, 0.8], 0, PICTURE.net);
};

function tower(o: Shape, site: Site): void {
  for (const x of [-1.1, 1.1]) for (const z of [-0.9, 0.9]) bar(o, [x, 0, z], [x, 5.1, z], 0.035, 0.035, STEEL, 5);
  for (const y of [0.25, 1.4, 2.55]) for (const z of [-0.9, 0.9]) bar(o, [-1.1, y, z], [1.1, y, z], 0.024, 0.024, STEEL, 4);
  for (const x of [-1.1, 1.1]) {
    bar(o, [x, 0.25, -0.9], [x, 2.5, 0.9], 0.02, 0.02, STEEL, 4);
    for (const y of [0.25, 1.4, 2.55, 3.6]) bar(o, [x, y, -0.9], [x, y, 0.9], 0.024, 0.024, STEEL, 4);
  }
  o.box(0, 2.6, 0, 2.3, 0.07, 1.9, WOOD);
  // cloth round the platform, a roof against the snow, two loudspeakers
  for (const z of [0.93, -0.93]) sign(o, site, site.plan.place.banners[0]!, 0, 2.66, z, 2.2, 0.9, false);
  o.quad([1.13, 2.66, 0.9], [1.13, 2.66, -0.9], [1.13, 3.56, -0.9], [1.13, 3.56, 0.9], BLUE);
  o.quad([-1.13, 2.66, -0.9], [-1.13, 2.66, 0.9], [-1.13, 3.56, 0.9], [-1.13, 3.56, -0.9], BLUE);
  o.box(0, 5.15, 0, 2.6, 0.06, 2.2, WHITE);
  for (const x of [-1.2, 1.2]) {
    o.box(x, 4.55, 0.95, 0.42, 0.75, 0.36, DARK);
    o.box(x, 4.4, 1.135, 0.32, 0.32, 0.01, rgb(0x3b3f46));
  }
  bar(o, [-0.5, 0, 1.25], [-0.5, 2.7, 0.95], 0.02, 0.02, STEEL, 4);
  bar(o, [-0.1, 0, 1.25], [-0.1, 2.7, 0.95], 0.02, 0.02, STEEL, 4);
  for (let y = 0.3; y < 2.6; y += 0.3) bar(o, [-0.5, y, 1.25 - y * 0.11], [-0.1, y, 1.25 - y * 0.11], 0.014, 0.014, STEEL, 4);
}

/** A long arm on a tripod with the camera of the television hanging over the track; its tail carries weights. */
function crane(o: Shape): void {
  for (const a of [0.4, 2.5, 4.6]) bar(o, [Math.sin(a) * 0.85, 0.02, Math.cos(a) * 0.85], [0, 1.5, 0], 0.035, 0.05, DARK, 5);
  o.box(0, 1.55, 0, 0.22, 0.25, 0.22, DARK);
  const [tail, tip]: [V, V] = [[1.7, 0.95, 0.6], [-4.4, 4.1, -1.5]];
  const lift: V = [0, 0.16, 0];
  const up = (p: V): V => [p[0], p[1] + lift[1], p[2]];
  bar(o, tail, tip, 0.045, 0.03, rgb(0x33373e), 5);
  bar(o, up(tail), up(tip), 0.02, 0.014, STEEL, 4);
  for (let k = 0; k <= 9; k++) {
    const t = k / 9;
    const p: V = [tail[0] + (tip[0] - tail[0]) * t, tail[1] + (tip[1] - tail[1]) * t, tail[2] + (tip[2] - tail[2]) * t];
    bar(o, p, up(p), 0.01, 0.01, STEEL, 3);
  }
  for (const k of [0, 0.12, 0.24]) o.box(tail[0] - k, tail[1] - 0.12, tail[2] - k * 0.3, 0.09, 0.4, 0.4, rgb(0x1b1d21));
  bar(o, tip, [tip[0], tip[1] - 0.4, tip[2]], 0.02, 0.02, DARK, 4);
  o.box(tip[0], tip[1] - 0.55, tip[2] + 0.05, 0.2, 0.24, 0.5, rgb(0x2b2e34));
  o.box(tip[0], tip[1] - 0.55, tip[2] + 0.36, 0.15, 0.15, 0.16, DARK);
  o.box(tail[0] + 0.15, tail[1] + 0.35, tail[2], 0.04, 0.26, 0.36, DARK); // the operator's little screen
}

/** A white tent with a pointed roof, open to the track. */
function tent(o: Shape, site: Site, text: string, colour: readonly [number, number, number]): void {
  const h = 1.5;
  for (const x of [-h, h]) for (const z of [-h, h]) bar(o, [x, 0, z], [x, 2.25, z], 0.04, 0.04, WHITE, 5);
  const top: V = [0, 3.7, 0];
  const c: V[] = [[-h - 0.1, 2.2, h + 0.1], [h + 0.1, 2.2, h + 0.1], [h + 0.1, 2.2, -h - 0.1], [-h - 0.1, 2.2, -h - 0.1]];
  c.forEach((p, i) => {
    const q = c[(i + 1) % 4]!;
    const mid = (a: V, f: number): V => [a[0] * f, 2.2 + (1 - f) ** 1.7 * 1.5, a[2] * f];
    o.quad(p, q, mid(q, 0.45), mid(p, 0.45), WHITE);
    o.tri(mid(p, 0.45), mid(q, 0.45), top, WHITE);
    o.quad([p[0], 1.95, p[2]], [q[0], 1.95, q[2]], q, p, colour);
    o.quad(p, q, [q[0], 1.95, q[2]], [p[0], 1.95, p[2]], WHITE);
  });
  // back wall, a table and what is on it; the open side is to the left, where the track is
  o.quad([h, 0, h], [h, 0, -h], [h, 2.2, -h], [h, 2.2, h], WHITE);
  o.quad([h - 0.02, 0, -h], [h - 0.02, 0, h], [h - 0.02, 2.2, h], [h - 0.02, 2.2, -h], [0.8, 0.8, 0.79]);
  o.box(-0.9, 0.86, 0, 0.7, 0.05, 2.4, WOOD);
  const t = PICTURE.banner(site.banner(text));
  o.quad([-1.26, 0.1, -1.2], [-1.26, 0.1, 1.2], [-1.26, 0.7, 1.2], [-1.26, 0.7, -1.2], [1, 1, 1], 0, t);
  o.quad([-1.26, 0.7, -1.2], [-1.26, 0.7, 1.2], [-1.26, 0.86, 1.2], [-1.26, 0.86, -1.2], colour);
  for (let k = 0; k < 9; k++) {
    const z = -1 + k * 0.24;
    if (k % 4 === 3) o.box(-0.85, 1.08, z, 0.2, 0.4, 0.2, STEEL);
    else o.box(-0.95 + (k % 2) * 0.12, 0.93, z, 0.07, 0.09, 0.07, k % 3 ? WHITE : RED);
  }
}

const SKIS = [RED, BLUE, YELLOW, WHITE, rgb(0x15633f)];
/** Skis lean in pairs against a rail. */
function rack(o: Shape): void {
  for (const z of [-1.3, 1.3]) {
    bar(o, [-0.3, 0, z], [0, 1.25, z], 0.03, 0.03, WOOD, 4);
    bar(o, [0.3, 0, z], [0, 1.25, z], 0.03, 0.03, WOOD, 4);
  }
  bar(o, [0, 1.25, -1.35], [0, 1.25, 1.35], 0.03, 0.03, WOOD, 4);
  for (let k = 0; k < 16; k++) {
    const z = -1.2 + k * 0.16;
    const c = SKIS[(k * 3) % 5]!;
    for (const d of [0, 0.05]) {
      o.quad([-0.34, 0.02, z + d], [-0.34, 0.02, z + d + 0.044], [0.13, 1.86, z + d + 0.044], [0.13, 1.86, z + d], c);
      o.quad([-0.32, 0.02, z + d + 0.044], [-0.32, 0.02, z + d], [0.15, 1.86, z + d], [0.15, 1.86, z + d + 0.044], DARK);
    }
    if (k % 3 === 0) bar(o, [-0.42, 0, z + 0.02], [-0.06, 1.35, z + 0.02], 0.008, 0.008, STEEL, 3);
  }
}

function speaker(o: Shape): void {
  for (const a of [0.4, 2.5, 4.6]) bar(o, [Math.sin(a) * 0.5, 0.02, Math.cos(a) * 0.5], [0, 0.9, 0], 0.016, 0.016, DARK, 4);
  bar(o, [0, 0.5, 0], [0, 2.3, 0], 0.02, 0.02, DARK, 5);
  o.box(0, 2.6, 0, 0.36, 0.62, 0.32, DARK);
  o.box(0, 2.5, 0.163, 0.28, 0.28, 0.01, rgb(0x3b3f46));
  o.box(0, 2.78, 0.163, 0.2, 0.1, 0.01, rgb(0x3b3f46));
}

/** Leftover snow, grey at its foot, with two shovels in it. */
function heap(o: Shape, k: number): void {
  const at = (ring: number, i: number): V => {
    const a = (i / 11) * 2 * Math.PI;
    const r = [1.7, 1.25, 0.7, 0][ring]! * (0.85 + 0.25 * Math.sin((i % 11) * 2.3 + ring + k));
    return [Math.sin(a) * r, [0, 0.42, 0.85, 1.02][ring]!, Math.cos(a) * r * 1.3];
  };
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 11; i++) {
    const [a, b, c, d] = [at(ring, i), at(ring, i + 1), at(ring + 1, i + 1), at(ring + 1, i)];
    const [low, high] = [ring ? SNOW : GREY, SNOW];
    o.tri(a, b, c, [low, low, high], 0);
    if (ring < 2) o.tri(a, c, d, [low, high, high], 0);
  }
  for (const x of [-0.5, 0.35]) {
    bar(o, [x, 0.7, 0.2], [x * 1.5, 1.9, 0.5], 0.018, 0.018, WOOD, 4);
    bar(o, [x * 1.5 - 0.09, 1.92, 0.5], [x * 1.5 + 0.09, 1.92, 0.5], 0.016, 0.016, DARK, 4);
  }
}

/** Rubber ramp with cables, across the way behind the barrier. */
function ramp(o: Shape): void {
  for (let k = 0; k < 4; k++) {
    const x = 0.6 + k * 0.9;
    o.quad([x, 0.01, 0.3], [x + 0.88, 0.01, 0.3], [x + 0.88, 0.07, 0.1], [x, 0.07, 0.1], DARK);
    o.quad([x, 0.07, 0.1], [x + 0.88, 0.07, 0.1], [x + 0.88, 0.07, -0.1], [x, 0.07, -0.1], YELLOW);
    o.quad([x, 0.07, -0.1], [x + 0.88, 0.07, -0.1], [x + 0.88, 0.01, -0.3], [x, 0.01, -0.3], DARK);
  }
  bar(o, [0.6, 0.02, 0], [-0.1, 0.02, 0.5], 0.018, 0.018, DARK, 4);
}

function generator(o: Shape): void {
  o.box(0, 0.62, 0, 0.95, 0.9, 1.7, rgb(0x2a6b45));
  o.box(0, 0.12, 0, 0.8, 0.12, 1.9, DARK);
  for (let k = 0; k < 6; k++) o.box(-0.48, 0.45 + k * 0.09, 0.35, 0.02, 0.03, 0.7, DARK);
  bar(o, [0.25, 1.05, -0.6], [0.25, 1.4, -0.6], 0.035, 0.035, STEEL, 5);
}

function crates(o: Shape): void {
  for (const [x, y, z, c] of [[0, 0, 0, RED], [0, 0.3, 0.02, YELLOW], [0.45, 0, 0.05, BLUE], [0.02, 0.6, 0, RED]] as const) {
    o.box(x, y + 0.15, z, 0.4, 0.28, 0.3, c);
    for (let k = 0; k < 6; k++) o.box(x - 0.13 + (k % 3) * 0.13, y + 0.31, z - 0.07 + Math.floor(k / 3) * 0.14, 0.06, 0.07, 0.06, rgb(0x3d5a3a));
  }
}

/** Cups, a scarf, snow thrown over the edge: what lies about where many people stand. */
function litter(o: Shape, k: number): void {
  let seed = 7 + k * 131;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 44; i++) {
    const [x, z] = [(rnd() - 0.2) * 1.6, (rnd() - 0.5) * 5];
    if (i % 9 === 0) bar(o, [x, 0.035, z], [x + 0.09, 0.035, z + 0.03], 0.034, 0.028, i % 2 ? WHITE : RED, 6);
    else {
      const r = 0.015 + rnd() * 0.04;
      const c: V = [x, r * 0.8, z];
      const ring = Array.from({ length: 5 }, (_, j): V => [x + Math.sin(j * 1.257 + i) * r * 1.5, 0.003, z + Math.cos(j * 1.257 + i) * r * 1.2]);
      ring.forEach((p, j) => o.tri(p, ring[(j + 1) % 5]!, c, rnd() > 0.4 ? SNOW : GREY));
    }
  }
}

function pieces(site: Site): Piece[] {
  const b = site.plan.place.banners;
  const right = -Math.PI; // turned to look back along the track
  const list: Piece[] = [
    { s: 3, u: -1.95, room: 1.1, make: (o) => tower(o, site) },
    { s: -14, u: 3.1, room: 0.9, make: (o) => crane(o) },
    ...[-7, -3.6, 8].map((s, i): Piece => ({ s, u: 6.6, room: 1.5, make: (o) => tent(o, site, b[[3, 5, 1][i]! % b.length]!, [RED, BLUE, rgb(0x15633f)][i]!) })),
    { s: -10.5, u: 4.2, room: 1.2, make: (o) => rack(o) },
    { s: -18, u: 4.4, room: 1.2, make: (o) => rack(o) },
    { s: 5, u: 3.4, room: 0.9, make: (o) => generator(o) },
    { s: -24, u: 4.2, room: 1.6, make: heap },
    { s: 16, u: -2.6, room: 1.4, make: heap },
  ];
  for (let s = -44; s < 60; s += 21) list.push({ s, u: 3, room: 0.4, turn: s < 0 ? 0 : right, make: (o) => speaker(o) });
  for (const s of [-30, -8.5, 4]) list.push({ s, u: 0.9, room: 0.2, photo: true, make: (o) => ramp(o) });
  for (const [s, u] of [[-5.3, 4.6], [-12.5, 5.2], [-21, 3.6]] as const) list.push({ s, u, room: 0.4, photo: true, make: (o) => crates(o) });
  for (let s = -50; s < 30; s += 5) for (const u of [0.9, -1.4]) list.push({ s, u, room: 0, photo: true, turn: u < 0 ? right : 0, make: litter });
  return list;
}

/** Everything of one kind, `photo` or not; what has no room is left out. */
export function gear(o: Shape, site: Site, photo: boolean): void {
  const { plan, origin, ground, free } = site;
  const half = plan.place.width / 2;
  pieces(site).forEach((p, k) => {
    if (!!p.photo !== photo) return;
    const m = plan.loop.at(plan.start + p.s, p.u + Math.sign(p.u) * (half + 0.7));
    if (shotOver(plan.place, m.x, m.z) || plan.loop.near(m.x, m.z).off < half + 0.6 + p.room * 0.6) return;
    const spots = p.room ? [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]] : [[0, 0]];
    let y = Infinity;
    for (const [a, b] of spots) {
      const [x, z] = [m.x + a! * p.room, m.z + b! * p.room];
      const g = ground(x, z);
      if (g === null || (p.room && !free(x, z))) return;
      y = Math.min(y, g);
    }
    o.place(m.x - origin.x, y - origin.y, m.z - origin.z, Math.atan2(-m.dx, -m.dz) + (p.turn ?? 0));
    p.make(o, k);
  });
  o.at.identity();
}
