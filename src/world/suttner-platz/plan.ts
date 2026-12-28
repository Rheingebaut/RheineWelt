// The square behind the main station: houses of stone round a paved yard, the glass arcade along them, basins, plinths, and what of
// all that is solid. In the frame of the station's passage (src/world/underground/): t metres along it towards the front of the
// station (the square lies at t -100 to -190), u along the tracks, heights above the sea. Measures from the region's
// content/suttner-platz/. Pure, no pictures in here.
import type { BoxCollision } from '../../core/types';
import data from '@region/content/suttner-platz/square.json';
import look from '@region/content/suttner-platz/look.json';
import { STATIONS, worldOf, type Station } from '../underground/plan';

export type P2 = readonly [number, number];
export interface House {
  part: string;
  h: number;
  ring: P2[];
}
export interface Way {
  kind: 'arch' | 'low';
  front: [P2, P2];
  back: [P2, P2];
  high: number;
}
export const LOOK = look as unknown as { underground: string; wall: P2[]; station: { t: number; back: number; u: [number, number]; high: number; door: number }; ways: Way[]; higher: { at: P2; by: number }[]; arches: [number, number, number, number][]; planters: [number, number, number, number][]; poles: P2[]; signs: { word: string; t: number; u: number }[] };
export const MAP = data as unknown as { basins: P2[][]; plinths: P2[][]; houses: House[]; gone: P2[][] };
export const FRAME = STATIONS.find((s) => s.name === LOOK.underground) as Station;

/** Height of the ground the houses' heights count from; the walls begin under the paving. */
export const GROUND = 37;
export const FOOT = 36.4;
/** Heights of the ground floor and of every other. */
export const HALL = 4.6;
export const STOREY = 3.55;
/** Width of the panes and piers that come again and again along a wall. */
export const BAY = 4.4;

const area = (r: readonly P2[]): number => r.reduce((s, [t, u], i) => s + t * r[(i + 1) % r.length]![1] - r[(i + 1) % r.length]![0] * u, 0) / 2;
export function within(r: readonly P2[], t: number, u: number): boolean {
  let is = false;
  r.forEach(([a, b], i) => {
    const [c, d] = r[(i + 1) % r.length]!;
    if (b > u !== d > u && t < a + ((c - a) * (u - b)) / (d - b)) is = !is;
  });
  return is;
}
export function toLine([t, u]: P2, [a, b]: readonly [P2, P2]): number {
  const [x, y] = [b[0] - a[0], b[1] - a[1]];
  const f = Math.min(1, Math.max(0, ((t - a[0]) * x + (u - a[1]) * y) / (x * x + y * y || 1)));
  return Math.hypot(t - a[0] - x * f, u - a[1] - y * f);
}

/** The yard between the walls. */
export const YARD: readonly P2[] = [[-101, LOOK.station.u[0]], [-101, LOOK.station.u[1]], ...LOOK.wall, [-105.4, LOOK.station.u[0]]];
/** The paving lies level with the floor of the passage at the station and rises a little to the far gates. */
export const floorAt = (t: number): number => (t > -103 ? 36.8 : t > -108 ? 36.8 + (0.06 * (-103 - t)) / 5 : 36.86 + 0.3 * Math.min(1, (-108 - t) / 38));

export const HOUSES: readonly House[] = MAP.houses.filter((h) => h.part !== 'station').map((h) => ({ ...h, h: h.h + (LOOK.higher.find((o) => within(h.ring, ...o.at))?.by ?? 0), ring: area(h.ring) > 0 ? h.ring : [...h.ring].reverse() }));

export interface Wall {
  house: House;
  /** From the left to the right for who stands before it. */
  a: P2;
  b: P2;
  /** Towards who stands before it. */
  n: P2;
  y0: number;
  y1: number;
  /** Looks onto the square. */
  front: boolean;
}
/** All outer walls of the houses; where a higher house or one as high stands against it there is none. */
export const WALLS: readonly Wall[] = HOUSES.flatMap((house) => house.ring.flatMap((p, i): Wall[] => {
  const q = house.ring[(i + 1) % house.ring.length]!;
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (long < 0.05) return [];
  // the ring runs round so that outside is on its right: (du, -dt)
  const n: P2 = [(q[1] - p[1]) / long, -(q[0] - p[0]) / long];
  const [t, u] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  if (HOUSES.some((o) => o !== house && o.h >= house.h - 0.01 && within(o.ring, t + n[0] * 0.3, u + n[1] * 0.3))) return [];
  const way = LOOK.ways.find((w) => [w.front, w.back].some((e) => toLine(p, e) < 0.15 && toLine(q, e) < 0.15));
  // the face over a great arch is drawn with the arch
  if (way?.kind === 'arch' && house.h > 40) return [];
  return [{ house, a: q, b: p, n, y0: way?.kind === 'low' ? floorAt(t) + way.high : FOOT, y1: GROUND + house.h, front: within(YARD, t + n[0], u + n[1]) }];
}));

/** A line of points beside a path: how far each corner of it is to be moved for a metre to the side. */
export function mitres(path: readonly P2[], side: 1 | -1, closed = false): P2[] {
  const n = path.length;
  const normal = (i: number): P2 | null => {
    const [a, b] = [path[(i + n) % n]!, path[(i + 1 + n) % n]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return l > 0 ? [(-(b[1] - a[1]) / l) * side, ((b[0] - a[0]) / l) * side] : null;
  };
  return path.map((_, i) => {
    const before = closed || i > 0 ? normal(i - 1) : null;
    const after = closed || i < n - 1 ? normal(i) : null;
    const [p, q] = [before ?? after ?? [0, 0], after ?? before ?? [0, 0]] as [P2, P2];
    const [x, y] = [p[0] + q[0], p[1] + q[1]];
    const k = 2 / Math.max(0.7, x * x + y * y);
    return [x * k, y * k];
  });
}
/** An outline made smaller by so many metres. */
export function inset(ring: readonly P2[], by: number): P2[] {
  const m = mitres(ring, area(ring) > 0 ? 1 : -1, true);
  return ring.map(([t, u], i) => [t + m[i]![0] * by, u + m[i]![1] * by]);
}

/** The arcade: its paths along the walls, on which side of them it stands, and its section from the wall outwards: metres off the wall, over the floor. */
export const ARCADES: readonly { path: readonly P2[]; side: 1 | -1 }[] = [
  { path: LOOK.wall, side: 1 },
  { path: [[LOOK.station.t, LOOK.station.u[0] + 0.1], [LOOK.station.t, LOOK.station.u[1] - 0.1]], side: 1 },
];
export const SECTION: readonly P2[] = [[0.05, 3.6], [0.15, 4.45], [0.65, 5.1], [1.4, 5.5], [2.1, 5.6], [2.8, 5.5], [3.55, 5.1], [4.05, 4.45], [4.15, 3.6]];
export const OUT = 4.1;
/** Metres from one post to the next, at most. */
const POSTS = 5.6;
export interface Post {
  t: number;
  u: number;
  /** Along the arcade. */
  along: P2;
}
export const inWay = (t: number, u: number, room: number): boolean => LOOK.ways.some((w) => toLine([t, u], w.front) < room);
export const posts: readonly Post[] = ARCADES.flatMap(({ path, side }) => {
  const m = mitres(path, side);
  return path.slice(1).flatMap((_, i): Post[] => {
    const [a, b] = [i, i + 1].map((j) => [path[j]![0] + m[j]![0] * OUT, path[j]![1] + m[j]![1] * OUT] as P2) as [P2, P2];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(long / POSTS));
    const along: P2 = [(b[0] - a[0]) / (long || 1), (b[1] - a[1]) / (long || 1)];
    return Array.from({ length: n }, (_, k): Post => ({ t: a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, u: a[1] + ((b[1] - a[1]) * (k + 0.5)) / n, along }));
  });
  // nobody runs into one in the middle of a way out, nor before the doors of the station
}).filter((p) => !(p.t > -110 && Math.abs(p.u) < 2.6) && !LOOK.ways.some((w) => {
  // the line of the way, some metres on into the square
  const [f, b] = [w.front, w.back].map(([q, r]): P2 => [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2]) as [P2, P2];
  const l = Math.hypot(f[0] - b[0], f[1] - b[1]);
  return toLine([p.t, p.u], [f, [f[0] + ((f[0] - b[0]) / l) * 7, f[1] + ((f[1] - b[1]) / l) * 7]]) < 1.9;
}) && !MAP.basins.some((r) => within(r, p.t, p.u)));

/** Rim of the basins: width and height; the water lies so high over the paving. */
export const RIM = { wide: 0.55, high: 0.5, water: 0.34 } as const;
export const PLINTH = 0.55;
/** Which plinth carries what: the one within a basin the rods, the one nearest to the station of the others the standing figures. */
export const PLINTHS = MAP.plinths.map((ring) => {
  const [t, u] = [0, 1].map((k) => ring.reduce((s, p) => s + p[k]! / ring.length, 0)) as [number, number];
  return { ring, t, u, kind: MAP.basins.some((b) => within(b, t, u)) ? ('rods' as const) : t > -145 ? ('standing' as const) : ('lying' as const) };
});

type P3 = [number, number, number];
/** The paving in triangles (t, height, u): the yard in squares of so many metres, then the ways out with a slope at their ends. */
export const PAVING = 4.8;
export function clip(ring: readonly P2[], axis: 0 | 1, limit: number, keep: 1 | -1): P2[] {
  const next: P2[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const [da, db] = [(a[axis] - limit) * keep, (b[axis] - limit) * keep];
    if (da >= 0) next.push(a);
    if (da * db < 0) {
      const f = da / (da - db);
      next.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
  });
  return next;
}
/** The way through under a house as a strip: from the square to its far end and on, down to the ground there. */
export const strips = (): [P3, P3, P3, P3][] => LOOK.ways.flatMap((w): [P3, P3, P3, P3][] => {
  const [a, b, c, d] = [...w.front, ...w.back];
  const y = [a, b, c, d].map((p) => floorAt(p[0]));
  const on = (p: P2, q: P2): P2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [q[0] + ((q[0] - p[0]) / l) * 2.5, q[1] + ((q[1] - p[1]) / l) * 2.5]; };
  const [e, f] = [on(a, c), on(b, d)];
  return [
    [[a[0], y[0]!, a[1]], [b[0], y[1]!, b[1]], [d[0], y[1]!, d[1]], [c[0], y[0]!, c[1]]],
    [[c[0], y[0]!, c[1]], [d[0], y[1]!, d[1]], [f[0], y[1]! - 0.35, f[1]], [e[0], y[0]! - 0.35, e[1]]],
  ];
});

/** Walls that stop who walks or drives there: upright, from a to b. */
export function upright(): { a: P2; b: P2; y0: number; y1: number }[] {
  const { t, back, u, high, door } = LOOK.station;
  const y1 = GROUND + high;
  return [
    ...WALLS,
    // the station: beside its doors, over them, and its sides
    ...([[u[0], -door], [door, u[1]]] as const).map(([p, q]) => ({ a: [t, p] as P2, b: [t, q] as P2, y0: FOOT, y1 })),
    { a: [t, -door], b: [t, door], y0: FRAME.lid, y1 },
    ...u.map((v) => ({ a: [t, v] as P2, b: [back, v] as P2, y0: FOOT, y1 })),
    { a: [back, u[0]], b: [back, u[1]], y0: FRAME.lid + 0.1, y1 },
    // the short way between the doors and the passage
    ...[-door, door].map((v) => ({ a: [t, v] as P2, b: [FRAME.foyers[0]![0]!, v] as P2, y0: FOOT, y1: FRAME.lid })),
    // the sides of the ways out
    ...LOOK.ways.flatMap((w) => [0, 1].map((k) => ({ a: w.front[k as 0], b: w.back[k as 0], y0: FOOT, y1: floorAt(w.front[k as 0][0]) + w.high }))),
  ];
}
/** The same as triangles in the world, with the roofs. */
export function upsolid(roofs: readonly (readonly [P3, P3, P3])[]): { vertices: Float32Array; indices: Uint32Array } {
  const v: number[] = [];
  const put = ([t, y, u]: P3): void => {
    const { x, z } = worldOf(FRAME, t, u);
    v.push(x, y, z);
  };
  for (const { a, b, y0, y1 } of upright()) {
    const c: [P3, P3, P3, P3] = [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]];
    for (const i of [0, 1, 2, 0, 2, 3]) put(c[i]!);
  }
  for (const f of roofs) f.forEach(put);
  return { vertices: Float32Array.from(v), indices: Uint32Array.from({ length: v.length / 3 }, (_, i) => i) };
}

/** Rims, plinths, posts, tubs and masts. */
export function solids(): BoxCollision[] {
  const base = Math.atan2(-FRAME.dz, FRAME.dx);
  const box = (t: number, u: number, y0: number, high: number, ht: number, hu: number, turn = 0): BoxCollision => ({ ...worldOf(FRAME, t, u), y0: y0 - 0.2, y1: y0 + high, hx: ht, hz: hu, rotation: base + turn });
  const along = (a: P2, b: P2, wide: number, high: number): BoxCollision => {
    const [t, u] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return box(t, u, floorAt(t), high, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, wide / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]));
  };
  return [
    ...MAP.basins.flatMap((r) => { const m = inset(r, RIM.wide / 2); return m.map((a, i) => along(a, m[(i + 1) % m.length]!, RIM.wide, RIM.high)); }),
    ...PLINTHS.map(({ ring, t, kind }) => {
      const [ts, us] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
      return box((Math.min(...ts) + Math.max(...ts)) / 2, (Math.min(...us) + Math.max(...us)) / 2, floorAt(t), kind === 'standing' ? 3.6 : kind === 'rods' ? 2 : 1.4, (Math.max(...ts) - Math.min(...ts)) / 2, (Math.max(...us) - Math.min(...us)) / 2);
    }),
    ...posts.map((p) => box(p.t, p.u, floorAt(p.t), 3.6, 0.42, 0.16, -Math.atan2(p.along[1], p.along[0]))),
    ...LOOK.planters.map(([t, u, turn, long]) => box(t, u, floorAt(t), 0.75, long / 2, 0.7, turn * (Math.PI / 4))),
    ...LOOK.poles.filter(([t]) => t < -110).map(([t, u]) => box(t, u, floorAt(t), 8, 0.1, 0.1)),
  ];
}

export interface Spot {
  x: number;
  y: number;
  z: number;
  heading: number;
  sits: boolean;
  roll: number;
}
const dice = (a: number, b: number): number => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Who sits on the rims, and who stands about. */
export function people(): Spot[] {
  const out: Spot[] = [];
  const put = (t: number, u: number, dt: number, du: number, y: number, sits: boolean, roll: number): void => {
    const [x, z] = [FRAME.dx * dt - FRAME.dz * du, FRAME.dz * dt + FRAME.dx * du];
    out.push({ ...worldOf(FRAME, t, u), y, heading: Math.atan2(-x, -z), sits, roll });
  };
  MAP.basins.forEach((r, n) => {
    const edge = inset(r, 0.22);
    edge.forEach((a, i) => {
      const b = edge[(i + 1) % edge.length]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let k = 1.2; k < l - 1; k += 0.85) {
        if (dice(i + k, n + 4) > 0.13) continue;
        const [t, u] = [a[0] + ((b[0] - a[0]) * k) / l, a[1] + ((b[1] - a[1]) * k) / l];
        // outwards: away from the water
        const side = within(r, t - (b[1] - a[1]) / l, u + (b[0] - a[0]) / l) ? -1 : 1;
        put(t, u, (-(b[1] - a[1]) / l) * side, ((b[0] - a[0]) / l) * side, floorAt(t) + RIM.high - 0.45, true, dice(i, k));
      }
    });
  });
  for (let i = 0; i < 26; i++) {
    const [t, u] = [-108 - dice(i, 1) * 72, -40 + dice(i, 2) * 74];
    if (!free(t, u, 0.6)) continue;
    const turn = dice(i, 3) * 6.28;
    put(t, u, Math.cos(turn), Math.sin(turn), floorAt(t), false, dice(i, 5));
    if (dice(i, 6) < 0.6 && free(t + Math.cos(turn), u + Math.sin(turn), 0.4)) put(t + Math.cos(turn), u + Math.sin(turn), -Math.cos(turn), -Math.sin(turn), floorAt(t), false, dice(i, 7));
  }
  return out;
}
/** Paving with nothing on it for so many metres round. */
export const free = (t: number, u: number, room: number): boolean => {
  const clear = (r: readonly P2[]): boolean => !within(r, t, u) && r.every((p, i) => toLine([t, u], [p, r[(i + 1) % r.length]!]) > room);
  return within(YARD, t, u) && YARD.every((p, i) => toLine([t, u], [p, YARD[(i + 1) % YARD.length]!]) > room) && MAP.basins.every(clear) && MAP.plinths.every(clear) && posts.every((p) => Math.hypot(p.t - t, p.u - u) > room + 0.45) && LOOK.planters.every((p) => Math.hypot(p[0] - t, p[1] - u) > room + 2.8);
};

/** The outlines whose houses go, x and z in turn: a little wider than the houses, but not where one that stays stands against them. */
export const gone = (): number[][] => MAP.gone.map((ring) => ring.flatMap(([t, u]) => { const { x, z } = worldOf(FRAME, t, u); return [x, z]; }));

/** The ways out, a little longer and wider: the low tunnels of concrete that the bake of the bridges put there are cut away. Outlines in the world. */
export const tunnels = (): (readonly [number, number])[][] => LOOK.ways.map(({ front: [a, b], back: [c, d] }) => {
  const [long, wide] = [Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(a[0] - b[0], a[1] - b[1])];
  const [x, y] = [(a[0] - c[0]) / long, (a[1] - c[1]) / long];
  const [p, q] = [(a[0] - b[0]) / wide, (a[1] - b[1]) / wide];
  return ([[a, 1, 1], [b, 1, -1], [d, -1, -1], [c, -1, 1]] as const).map(([[t, u], k, m]) => {
    const at = worldOf(FRAME, t + x * k * 1.5 + p * m * 0.6, u + y * k * 1.5 + q * m * 0.6);
    return [at.x, at.z] as const;
  });
});

/** Metres round a line across the square in which the street kit puts nothing; the stands for bicycles before the station stay. */
const REACH = 3.6;
/** The street kit and the weeds keep off the paving: lines across it. */
export function keepFree(): { ax: number; az: number; bx: number; bz: number; r: number }[] {
  const out: { ax: number; az: number; bx: number; bz: number; r: number }[] = [];
  for (let t = -117; t > -188; t -= 5) {
    const us = YARD.flatMap(([a, u], i) => { const [b, v] = YARD[(i + 1) % YARD.length]!; return a > t !== b > t ? [u + ((v - u) * (t - a)) / (b - a)] : []; });
    if (us.length < 2) continue;
    const [p, q] = [worldOf(FRAME, t, Math.min(...us)), worldOf(FRAME, t, Math.max(...us))];
    out.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: REACH });
  }
  return out;
}
/** The same as circles, for the grass. */
export const bare = (): { x: number; z: number; r: number }[] => keepFree().flatMap(({ ax, az, bx, bz, r }) => {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: ax + ((bx - ax) * i) / n, z: az + ((bz - az) * i) / n, r }));
}).concat(Array.from({ length: 9 }, (_, i) => ({ ...worldOf(FRAME, -108, -16 + i * 3.5), r: 6 })));
