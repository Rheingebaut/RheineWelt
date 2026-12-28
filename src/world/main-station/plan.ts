// The main station above its passage: the roofs over the tracks, what stands on the platforms and in the passage, and what of it is
// solid. In the frame of the passage below (src/world/underground/): t metres along the passage towards the front, u along the
// tracks, heights above the sea. Measures from the region's content/main-station/. Pure, no pictures in here.
import type { BoxCollision } from '../../core/types';
import data from '@region/content/main-station/station.json';
import roofs from '@region/content/main-station/hall.json';
import { part, LENGTH, type PartId, type Stock } from '../../traffic/stock/parts';
import { STATIONS as RAILWAY, topAt, worldOf as onPlatform, type Platform } from '../stations/plan';
import { localOf, STATIONS as BELOW, worldOf, type P3, type Station } from '../underground/plan';

export interface Shop {
  id: string;
  type: string;
  look: string;
  name: string;
  colour: string;
}
export interface Planned {
  ref: string;
  to: string;
  via: string;
  track: string;
  minute: number;
  every: number;
}
/** What stands about in the hall; `turn` in quarters: 0 looks along +u. */
export interface Loose {
  kind: 'seats' | 'kiosk' | 'trolleys' | 'tickets';
  t: number;
  u: number;
  turn: number;
  /** Which of its kind, or how many. */
  n: number;
}
/** Somebody who walks round and round: his look, metres in a second, and the corners of his way (t, u). */
export interface Walk {
  look: string;
  speed: number;
  line: [number, number][];
}
type Ring = [number, number][];
export const DATA = data as unknown as { railway: string; underground: string; board: string; shops: Shop[]; hall: { shop: string; t: [number, number]; side: number }[]; furniture: { kind: Loose['kind']; t: number; u: number; turn?: number; n?: number }[]; walkers: Walk[]; parked: { track: string; u: number; bodies: PartId[] }[]; timetable: Planned[]; via: Record<string, string> };
export const ROOFS = roofs as unknown as { flat: Ring[]; raised: Ring[]; canopies: Ring[]; pillars: [number, number][]; lifts: [number, number][]; gone: number[][] };
/** The passage; its frame is the one of everything in here. */
export const PASSAGE = BELOW.find((s) => s.name === DATA.underground) as Station;
export const PLATFORMS: readonly Platform[] = RAILWAY.find((s) => s.name === DATA.railway)?.platforms ?? [];

/** Heights of the roofs: underside and top of the flat bands, edge and ridge of the raised ones between them. */
export const ROOF = { soffit: 48.2, top: 48.9, edge: 50.0, ridge: 51.9 } as const;
/** An outer canopy over its platform. */
export const CANOPY = { low: 3.5, high: 3.85 } as const;
/** Along the tracks, the part of a platform under the big roofs. */
export const UNDER: readonly [number, number] = [-57, 84];
/** Light over the platform, and how far from its middle. */
export const LIGHT = { up: 4.2, off: 2.3 } as const;
/** Side of a pillar, metres. */
export const PILLAR = 1.6;
/** Middle of a track from the edge of its platform. */
const TRACK = 1.85;

const outline = new Map<Platform, [number, number][]>();
/** Both edges of a platform at u; null = it does not reach there. */
export function across(p: Platform, u: number): [number, number] | null {
  let ring = outline.get(p);
  if (!ring) {
    ring = [];
    for (let i = 0; i < p.ring.length; i += 2) {
      const q = onPlatform(p, p.ring[i]!, p.ring[i + 1]!);
      ring.push(localOf(PASSAGE, q.x, q.z) as [number, number]);
    }
    outline.set(p, ring);
  }
  const hits: number[] = [];
  ring.forEach(([a, b], i) => {
    const [c, d] = ring![(i + 1) % ring!.length]!;
    if (b > u !== d > u) hits.push(a + ((c - a) * (u - b)) / (d - b));
  });
  return hits.length > 1 ? [Math.min(...hits), Math.max(...hits)] : null;
}
export const middleOf = (p: Platform, u: number): number => {
  const e = across(p, u);
  return e ? (e[0] + e[1]) / 2 : 0;
};
/** Height of a platform at a place of this frame. */
export function floorAt(p: Platform, t: number, u: number): number {
  const q = worldOf(PASSAGE, t, u);
  return topAt(p, (q.x - p.x) * p.dx + (q.z - p.z) * p.dz);
}

/** One whole flight from the passage to a platform: the lower part lies in the underground's file, the upper steps in the platform's. */
export interface Flight {
  p: Platform;
  /** Sides. */
  t0: number;
  t1: number;
  /** Where it begins and ends along the tracks, the way it goes, and its heights. */
  from: number;
  to: number;
  way: 1 | -1;
  low: number;
  high: number;
  n: number;
}
export const FLIGHTS: readonly Flight[] = PASSAGE.stairs.filter((f) => (f as { trains?: boolean }).trains).flatMap((f): Flight[] => {
  const way = f.b > f.a ? 1 : -1;
  const mid = (f.m0 + f.m1) / 2;
  for (const p of PLATFORMS) for (const q of p.steps ?? []) {
    const w = onPlatform(p, q[0]!, q[1]!);
    const [t, u] = localOf(PASSAGE, w.x, w.z);
    if (Math.abs(t - mid) > 1.5 || Math.abs(u - f.b) > 1.5) continue;
    const to = u + way * q[5]! * q[6]!;
    return [{ p, t0: f.m0, t1: f.m1, from: f.a, to, way, low: f.low, high: floorAt(p, mid, to), n: f.n + q[5]! }];
  }
  return [];
});

/**
 * Where the bake of the bridges left scraps of walls beside the tracks, to be cut away with their solids: t0, t1, u0, u1.
 * The lift houses at u ±100 to 111 stay.
 */
const SCRAPS = [[-20, 67, -66, -47.5], [14, 67, 77, 105], [39, 45, 105, 111]] as const;
export const scraps = (): (readonly [number, number])[][] => SCRAPS.map(([t0, t1, u0, u1]) => ([[t0, u0], [t1, u0], [t1, u1], [t0, u1]] as const).map(([t, u]) => {
  const { x, z } = worldOf(PASSAGE, t, u);
  return [x, z] as const;
}));

/** The pillars under the flat bands. Where the map has one in a stair or at its head, it stands behind that. */
export const PILLARS: readonly { p: Platform; t: number; u: number }[] = ROOFS.pillars.flatMap(([t, u]) => {
  const p = PLATFORMS.find((q) => {
    const e = across(q, u);
    return e && t > e[0] && t < e[1];
  });
  if (!p) return [];
  let at = u;
  for (const f of FLIGHTS) if (f.p === p && Math.sign(at) === f.way && Math.abs(at) < Math.abs(f.to) + 2.6 + PILLAR / 2) at = f.to + f.way * (2.6 + PILLAR / 2);
  return [{ p, t: middleOf(p, at), u: at }];
});

export type Kind = 'bench' | 'bin' | 'name' | 'case' | 'cabin' | 'phone' | 'letter' | 'board' | 'machine';
export interface Thing {
  kind: Kind;
  p: Platform;
  t: number;
  u: number;
  y: number;
  /** Which of its kind. */
  n: number;
}
/** Along each platform: what stands or hangs where. Clear of the stairs, the lifts and the pillars. */
const ROW: readonly [Kind, number][] = [
  ['letter', -54], ['bench', -55.5], ['bin', -52.8], ['bench', -45], ['name', -41.5], ['case', -38], ['bench', -34.5], ['board', -31], ['letter', -29], ['machine', -30],
  ['letter', 28.5], ['board', 30.5], ['case', 33], ['cabin', 37], ['bin', 40.6], ['bench', 47.5], ['name', 50.5], ['letter', 54.6], ['bench', 67], ['bin', 69], ['phone', 70.5], ['name', 73], ['board', 79], ['bench', 81], ['letter', 83],
];
/** Half sizes across and along, and height, of what is solid. */
export const SIZE: Partial<Record<Kind, [number, number, number]>> = { bench: [0.45, 1.1, 0.9], bin: [0.5, 0.25, 1.1], case: [1.2, 0.12, 2.2], cabin: [1.1, 1.9, 2.7], phone: [0.45, 0.45, 2.1], machine: [0.45, 0.35, 1.8] };
const lifted = (p: Platform, u: number): boolean => ROOFS.lifts.some(([t, v]) => Math.abs(v) > 20 && Math.abs(v - u) < 3 && Math.abs(middleOf(p, v) - t) < 4);
export const THINGS: readonly Thing[] = PLATFORMS.flatMap((p, n) => ROW.flatMap(([kind, u], i): Thing[] => {
  if (kind === 'cabin' && n % 3 !== 1) return [];
  const e = across(p, u);
  if (!e || lifted(p, u) || PILLARS.some((q) => q.p === p && Math.abs(q.u - u) < PILLAR / 2 + (SIZE[kind]?.[1] ?? 0) + 0.3)) return [];
  const t = (e[0] + e[1]) / 2;
  return [{ kind, p, t, u, y: floorAt(p, t, u), n: i }];
}));
/** The shafts of the lifts on the platforms. The tunnel they come from is not built: their doors stay shut. */
export const LIFTS: readonly { t: number; u: number; y: number }[] = ROOFS.lifts.flatMap(([t, u]) => {
  const p = PLATFORMS.find((q) => {
    const e = across(q, u);
    return e && t > e[0] && t < e[1];
  });
  return p && Math.abs(u) > 20 ? [{ t, u, y: floorAt(p, t, u) }] : [];
});

/** The tracks beside a platform: the first number lies towards the front, at the greater t. */
export const tracksOf = (p: Platform): { name: string; side: 1 | -1 }[] => p.tracks.split(';').slice(0, 2).map((name, i) => ({ name, side: i ? -1 : 1 }));
/** Middle of the track on this side of a platform. */
export const railAt = (p: Platform, side: number, u: number): number | null => {
  const e = across(p, u);
  return e && (side > 0 ? e[1] + TRACK : e[0] - TRACK);
};

/** Trains that wait there for their next turn: nobody drives them, their doors are shut. */
export const PARKED: readonly Stock[] = DATA.parked.flatMap((q, n): Stock[] => {
  const p = PLATFORMS.find((o) => tracksOf(o).some((k) => k.name === q.track));
  const side = p && tracksOf(p).find((k) => k.name === q.track)!.side;
  if (!p || !side) return [];
  const long = q.bodies.reduce((sum, id) => sum + LENGTH[id], 0);
  let u = q.u - long / 2;
  const parts = q.bodies.map((id, i) => {
    const at = part(id, i > 0 && i >= q.bodies.length / 2);
    const mid = u + LENGTH[id] / 2;
    u += LENGTH[id];
    const [a, b] = [mid - 5, mid + 5].map((v) => worldOf(PASSAGE, railAt(p, side, v) ?? 0, v)) as [{ x: number; z: number }, { x: number; z: number }];
    // the front looks to the smaller u
    at.heading = Math.atan2(b.x - a.x, b.z - a.z);
    [at.x, at.z, at.y] = [(a.x + b.x) / 2, (a.z + b.z) / 2, floorAt(p, middleOf(p, mid), mid) - p.height];
    return at;
  });
  return [{ id: -100 - n, parts, braking: false, fleet: n, display: 'Nicht einsteigen' }];
});
export const isParked = (track: string): boolean => DATA.parked.some((q) => q.track === track);

/** A shop front on a wall of the passage or the hall: from and to along it, the wall, and the way it looks. */
export interface Front {
  shop: Shop;
  t0: number;
  t1: number;
  u: number;
  way: 1 | -1;
}
export const FRONTS: readonly Front[] = [
  ...(PASSAGE.shops ?? []).map(([t0, t1, u, way], i): Front => ({ shop: DATA.shops[(i * 5 + (way > 0 ? 0 : 2)) % (DATA.shops.length - 1)]!, t0, t1, u, way: way as 1 | -1 })),
  ...DATA.hall.flatMap(({ shop, t, side }): Front[] => {
    const room = hallRoom();
    const it = DATA.shops.find((s) => s.id === shop);
    return room && it ? [{ shop: it, t0: t[0], t1: t[1], u: side < 0 ? room[2]! : room[3]!, way: side < 0 ? 1 : -1 }] : [];
  }),
];
/** The tall entrance hall: t and u from and to, ceiling. */
export function hallRoom(): number[] | null {
  return PASSAGE.foyers.reduce<number[] | null>((best, f) => ((f[4] ?? 0) > PASSAGE.lid + 1 && (f[4] ?? 0) > (best?.[4] ?? 0) ? f : best), null);
}
/** Before the front doors the paving lies lower than the floor of the hall, unevenly: a flat slope of stone from one to the other. */
export function apron(): [P3, P3, P3, P3][] {
  const door = PASSAGE.open?.find((o) => o[1]! > 0);
  if (!door) return [];
  const [t, , u0, u1] = door as [number, number, number, number];
  const y = PASSAGE.floor;
  const [a, b] = [u0 - 0.6, u1 + 1.4];
  return [
    [[t - 0.05, y - 0.005, a], [t + 0.9, y - 0.005, a], [t + 0.9, y - 0.005, b], [t - 0.05, y - 0.005, b]],
    [[t + 0.9, y - 0.005, a], [t + 5, y - 0.42, a], [t + 5, y - 0.42, b], [t + 0.9, y - 0.005, b]],
    [[t - 0.05, y - 0.005, b], [t + 0.9, y - 0.005, b], [t + 0.9, y - 0.42, b + 2], [t - 0.05, y - 0.42, b + 2]],
  ];
}
/** The same for who walks there. */
export function apronSolid(): { vertices: Float32Array; indices: Uint32Array } {
  const v = apron().flatMap(([a, b, c, d]) => [a, c, b, a, d, c]).flatMap(([t, y, u]) => {
    const { x, z } = worldOf(PASSAGE, t, u);
    return [x, y, z];
  });
  return { vertices: Float32Array.from(v), indices: Uint32Array.from({ length: v.length / 3 }, (_, i) => i) };
}
/** What stands about in the hall, half sizes along and across the way it looks, and heights. */
export const LOOSE: readonly Loose[] = DATA.furniture.map((o) => ({ turn: 0, n: 1, ...o }));
export const LOOSE_SIZE: Record<Loose['kind'], (n: number) => [number, number, number]> = { seats: () => [1.55, 0.55, 0.9], kiosk: () => [2.4, 1.6, 2.9], trolleys: (n) => [0.32, 0.42 + n * 0.14, 1.05], tickets: () => [0.45, 0.35, 1.95] };
/** Is this place of the hall or the passage taken by something with so much room round it? */
export const takenBelow = (t: number, u: number, room: number): boolean => LOOSE.some((o) => {
  const [a, b] = LOOSE_SIZE[o.kind](o.n);
  const [ht, hu] = o.turn % 2 ? [b, a] : [a, b];
  return Math.abs(o.t - t) < ht + room && Math.abs(o.u - u) < hu + room;
}) || FRONTS.some((f) => t > f.t0 - room && t < f.t1 + room && (u - f.u) * f.way > -1 && (u - f.u) * f.way < COUNTER + room);
/** Between the doors at the back and the wall of glass there: the passage goes on for so many metres. */
export const BACK = PASSAGE.open?.find((o) => o[1]! < 0) ?? null;

/** So far a counter stands out from the wall. */
export const COUNTER = 0.55;

export interface Spot {
  x: number;
  y: number;
  z: number;
  heading: number;
  sits: boolean;
  roll: number;
}
const dice = (a: number, b: number): number => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Who waits on the platforms, and who stands at the shops and looks at the board below. */
export function people(where: 'up' | 'down'): Spot[] {
  const out: Spot[] = [];
  const put = (t: number, u: number, y: number, dt: number, du: number, sits: boolean, roll: number): void => {
    // looks along (dt, du) of this frame
    const [x, z] = [PASSAGE.dx * dt - PASSAGE.dz * du, PASSAGE.dz * dt + PASSAGE.dx * du];
    out.push({ ...worldOf(PASSAGE, t, u), y, heading: Math.atan2(-x, -z), sits, roll });
  };
  if (where === 'up') PLATFORMS.forEach((p, n) => {
    for (const { side } of tracksOf(p)) for (let i = 0; i < 16; i++) {
      const roll = dice(i + 1, n * 7 + side);
      const u = UNDER[0] + 2 + ((i + dice(i + 4, n)) / 16) * (UNDER[1] - UNDER[0] - 4);
      const e = across(p, u);
      if (roll < 0.35 || !e) continue;
      const t = (side > 0 ? e[1] : e[0]) - side * (1.5 + 0.9 * dice(i, n + 9));
      if (blocked(p, t, u) || out.some((o) => { const w = worldOf(PASSAGE, t, u); return Math.hypot(o.x - w.x, o.z - w.z) < 0.9; })) continue;
      const turn = (roll - 0.65) * 2.4;
      put(t, u, floorAt(p, t, u), Math.cos(turn) * side, Math.sin(turn), false, dice(i + 11, n + side));
    }
    THINGS.filter((o) => o.kind === 'bench' && o.p === p).forEach((o, i) => [-0.75, 0, 0.75].forEach((du, j) => {
      const side = dice(i * 3 + j, n) < 0.5 ? 1 : -1;
      if (dice(i * 5 + j, n + 2) < 0.4) put(o.t + side * 0.22, o.u + du, o.y, side, 0, true, dice(i, j + n));
    }));
  });
  else {
    FRONTS.forEach((f, i) => {
      for (let k = 0; k < 2; k++) if (dice(i, k + 3) < 0.55) put(f.t0 + 0.8 + dice(i + 5, k) * (f.t1 - f.t0 - 1.6), f.u + f.way * (COUNTER + 0.75 + k * 0.7), PASSAGE.floor, (dice(i, k) - 0.5) * 0.8, -f.way, false, dice(i + 2, k + 8));
    });
    const h = hallRoom();
    if (h) for (let i = 0; i < 9; i++) {
      const [t, u] = [h[0]! + 6 + dice(i, 1) * 9, h[2]! + 9 + dice(i, 2) * 14];
      if (!takenBelow(t, u, 0.4)) put(t, u, PASSAGE.floor, -1, (dice(i, 3) - 0.5) * 0.7, false, dice(i, 4));
    }
    LOOSE.filter((o) => o.kind === 'seats').forEach((o, i) => [-1.05, -0.35, 0.35, 1.05].forEach((x, j) => {
      const side = dice(i + 3, j) < 0.5 ? 1 : -1;
      if (dice(i, j + 21) > 0.45) return;
      // along the seats, and out over the edge of this side
      const [at, au, dt, du] = o.turn % 2 ? [0, x, side, 0] : [x, 0, 0, side];
      put(o.t + at + dt * 0.24, o.u + au + du * 0.24, PASSAGE.floor, dt, du, true, dice(i + 6, j));
    }));
  }
  return out;
}
/** Does something stand here on the platform? */
export const blocked = (p: Platform, t: number, u: number): boolean => FLIGHTS.some((f) => t > f.t0 - 0.6 && t < f.t1 + 0.6 && Math.abs(u) > Math.abs(f.from) - 0.6 && Math.abs(u) < Math.abs(f.to) + 1.4 && Math.sign(u) === f.way) || PILLARS.some((q) => q.p === p && Math.abs(q.t - t) < PILLAR / 2 + 0.4 && Math.abs(q.u - u) < PILLAR / 2 + 0.4)
  || THINGS.some((o) => o.p === p && SIZE[o.kind] && Math.abs(o.t - t) < SIZE[o.kind]![0] + 0.4 && Math.abs(o.u - u) < SIZE[o.kind]![1] + 0.4) || LIFTS.some((l) => Math.abs(l.t - t) < 1.6 && Math.abs(l.u - u) < 1.6);

/** What stops who walks there. */
export function solids(): BoxCollision[] {
  const rotation = Math.atan2(-PASSAGE.dz, PASSAGE.dx);
  const box = (t: number, u: number, y0: number, y1: number, hx: number, hz: number): BoxCollision => ({ ...worldOf(PASSAGE, t, u), y0, y1, hx, hz, rotation });
  return [
    ...PILLARS.map(({ p, t, u }) => box(t, u, floorAt(p, t, u) - 0.5, ROOF.soffit, PILLAR / 2, PILLAR / 2)),
    ...THINGS.flatMap((o) => { const q = SIZE[o.kind]; return q ? [box(o.t, o.u, o.y - 0.1, o.y + q[2], q[0], q[1])] : []; }),
    ...LIFTS.map((l) => box(l.t, l.u, l.y - 0.2, l.y + 2.7, 1.05, 1.05)),
    ...FRONTS.map((f) => box((f.t0 + f.t1) / 2, f.u + (f.way * COUNTER) / 2, PASSAGE.floor - 0.1, PASSAGE.floor + 1.1, (f.t1 - f.t0) / 2, COUNTER / 2)),
    ...LOOSE.map((o) => {
      const [a, b, h] = LOOSE_SIZE[o.kind](o.n);
      return box(o.t, o.u, PASSAGE.floor - 0.1, PASSAGE.floor + h, o.turn % 2 ? b : a, o.turn % 2 ? a : b);
    }),
    ...PARKED.flatMap((s) => s.parts.map((q) => ({ x: q.x, z: q.z, y0: q.y - 0.2, y1: q.y + 3.9, hx: 1.43, hz: LENGTH[q.id] / 2, rotation: q.heading }))),
  ];
}

/** The tracks under the roofs, where nothing grows: circles in the world. */
export function bare(): { x: number; z: number; r: number }[] {
  const out: { x: number; z: number; r: number }[] = [];
  for (const p of PLATFORMS) for (const { side } of tracksOf(p)) for (let u = UNDER[0] - 60; u < UNDER[1] + 60; u += 2.5) {
    const t = railAt(p, side, u);
    if (t !== null) out.push({ ...worldOf(PASSAGE, t, u), r: 2.6 });
  }
  return out;
}
/** The same as lines with a reach, for the plan of the weeds (world.keepFree). */
export function keepFree(): { ax: number; az: number; bx: number; bz: number; r: number }[] {
  return PLATFORMS.flatMap((p) => tracksOf(p).flatMap(({ side }) => {
    const out: { ax: number; az: number; bx: number; bz: number; r: number }[] = [];
    for (let u = -120; u < 144; u += 12) {
      const [a, b] = [railAt(p, side, u), railAt(p, side, u + 12)];
      if (a === null || b === null) continue;
      const [v, w] = [worldOf(PASSAGE, a, u), worldOf(PASSAGE, b, u + 12)];
      out.push({ ax: v.x, az: v.z, bx: w.x, bz: w.z, r: 2.4 });
    }
    return out;
  }));
}
