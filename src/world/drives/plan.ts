// Drives in front of garages and carports (switch `garageDrives`), by rule: from the door straight to the first road it meets
// without a house in between, a little wider than the door; a row of garages shares one apron. Where the way crosses a
// pavement it ends at the paving's back edge and the kerb is lowered there. Where a house stands ahead, or no street lies there,
// the yard before the doors is paved and one way leads out of it to the side. Knows the tiles round its own too: a drive over a
// border is planned in both, from the same things in the same order, and each lays its part. Pure.
import type { KerbLine, RoadLine } from '../../core/types';
import { RingIndex, Squares, addTo } from '../lines';

export interface GarageDoor {
  x: number;
  z: number;
  /** The way out. */
  nx: number;
  nz: number;
  /** Metres. */
  wide: number;
}

/** A strip of a drive, along its way out: `STRIP` metres wide. */
export interface Lane {
  x: number;
  z: number;
  /** Metres from the door to where the paving ends. */
  long: number;
}
export interface Drive {
  garages: number;
  nx: number;
  nz: number;
  lanes: Lane[];
  /** What it ends at: metres of pavement behind the kerb, or null where it runs onto a road without a kerb. */
  pavement: number | null;
  /** Kerb that is lowered: its place in the list, from, to in metres along it. */
  mouth: { kerb: number; from: number; to: number } | null;
  /** Its stones: those of the yard round it, red clinker or dark concrete. */
  paving: 'yard' | 'clinker' | 'dark';
  /** The path to a house door: on foot, so no kerb is lowered for it and it ends at the pavement. */
  walk?: true;
}

/** An oblong of paving: from the middle of its near side so far along its way, `half` to each side. */
export interface Slab {
  x: number;
  z: number;
  nx: number;
  nz: number;
  long: number;
  half: number;
}

/** Everything of the tile and, for drives over its borders, of those round it, tile by tile in the order of the manifest. */
export interface DrivesInput {
  doors: readonly GarageDoor[];
  /** Where cars drive in under roofs on posts, from whoever builds those; without it the likeliest side is taken. */
  openings?: readonly GarageDoor[];
  /** House doors: each gets a path to the pavement. */
  entries?: readonly GarageDoor[];
  buildings: readonly { ring: number[]; fn?: string }[];
  roads: readonly RoadLine[];
  /** Streams and tracks: no drive crosses one. */
  bars?: readonly { line?: number[]; tunnel?: boolean }[];
  /** Fences, walls and hedges of the map: a way with a corner goes round them. */
  fences?: readonly { line: number[] }[];
  kerbs: readonly KerbLine[];
  /** Which of the kerbs are the tile's own, from … to before; none = all. A mouth's place in the list counts from there. */
  own?: readonly [from: number, to: number];
  x0: number;
  z0: number;
  size: number;
}

export const STRIP = 0.5;
const FAR = 40;
const SIDE = 0.3;
const CELL = 8;
/** Before a long row of garages: so deep, and one way out of it. */
const APRON = 6.5;
const WAY = 2;
/** A way with a corner: half its width; looked at a little wider, a car does not brush the wall. */
const LANE = 1.6;
const OFFSETS = [-LANE - 0.3, -LANE, -LANE / 2, 0, LANE / 2, LANE, LANE + 0.3];
/** From the doors to its middle at least and at most, and how far it goes beyond the row. */
const TURN = { least: 3, most: 12, far: 34 };
/** Metres round the tile in which doors are looked at (rows go on), and from where a drive can reach in. */
const ROWS = 110;
const REACH = 60;
export const CARPORT = /^51009_161/;
/** Paths to house doors: half their width at least and at most, and metres they go at most. */
const PATH = { half: 0.65, most: 1.1, far: 26, turn: [1.6, 2.2, 3, 4, 5.5] };
const WALKED = /^(footway|pedestrian|path|steps|cycleway)/;
const DRIVEN = /^(primary|secondary|tertiary|unclassified|residential|living_street|service|track)/;

interface Hit {
  /** Metres to the end of the paving. */
  end: number;
  pavement: number | null;
  kerb: { n: number; at: number } | null;
}
interface Line {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}
const linesOf = (l: readonly number[]): Line[] =>
  Array.from({ length: Math.max(0, l.length / 2 - 1) }, (_, i) => ({ ax: l[i * 2]!, az: l[i * 2 + 1]!, bx: l[i * 2 + 2]!, bz: l[i * 2 + 3]! }));

/** Metres along the ray to a line, how far along the line, and how squarely it meets it; null = passes it by. */
function cross(x: number, z: number, nx: number, nz: number, s: Line, far = FAR): { t: number; f: number; steep: number } | null {
  const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
  const det = nz * dx - nx * dz;
  const l = Math.hypot(dx, dz);
  if (Math.abs(det) < 1e-6 * l || !l) return null;
  const [ox, oz] = [s.ax - x, s.az - z];
  const t = (oz * dx - ox * dz) / det;
  const f = (nx * oz - nz * ox) / det;
  return t > 0 && t < far && f >= 0 && f <= 1 ? { t, f, steep: Math.abs(det) / l } : null;
}

/** Invented, one for the whole plot: rows of garages belong to one yard, single ones often have a way of their own. */
function pavingOf(d: GarageDoor, garages: number): Drive['paving'] {
  if (garages > 3) return 'yard';
  const chance = Math.abs(Math.sin(d.x * 12.9898 + d.z * 78.233) * 43758.5453) % 1;
  return chance < 0.45 ? 'clinker' : chance < 0.65 ? 'dark' : 'yard';
}

export function planDrives(q: DrivesInput): Drive[] {
  const houses = new RingIndex(q.buildings.filter((b) => !CARPORT.test(b.fn ?? '')).map((b) => b.ring));
  const within = (d: { x: number; z: number }, by: number): boolean => d.x > q.x0 - by && d.x < q.x0 + q.size + by && d.z > q.z0 - by && d.z < q.z0 + q.size + by;
  const kerbs = q.kerbs.flatMap((k, n) => {
    let at = 0;
    return linesOf(k.line).map((s, i) => {
      const long = Math.hypot(s.bx - s.ax, s.bz - s.az);
      at += long;
      return { ...s, n, at: at - long, long, d0: k.depth[i]!, d1: k.depth[i + 1]! };
    });
  });
  const linesOn = (of: RegExp) => q.roads.filter((r) => of.test(r.class) && !r.bridge && !r.tunnel).flatMap((r) => linesOf(r.line).map((s) => ({ ...s, half: (r.width ?? 3) / 2 })));
  const bars = (q.bars ?? []).flatMap((b) => (b.tunnel || !b.line ? [] : linesOf(b.line)));
  const index = <S extends Line>(lines: readonly S[]): Squares<S> => {
    const to = new Squares<S>(CELL);
    for (const l of lines) addTo(to, l);
    return to;
  };
  const roads = linesOn(DRIVEN);
  const [kerbsAt, roadsAt, barsAt, fencesAt] = [index(kerbs), index(roads), index(bars), index((q.fences ?? []).flatMap((f) => linesOf(f.line)))];
  /** What lies in the squares that a ray goes through. */
  const along = <S>(of: Squares<S>, x: number, z: number, nx: number, nz: number, far: number): Set<S> => {
    const found = new Set<S>();
    let [i0, j0] = [NaN, NaN];
    for (let t = 0; t <= far + 0.5; t += 0.5) {
      const [i, j] = [of.of(x + nx * t), of.of(z + nz * t)];
      if (i === i0 && j === j0) continue;
      [i0, j0] = [i, j];
      for (const s of of.in(i, j)) found.add(s);
    }
    return found;
  };

  /** The way out from a point before the door; `free` = metres to what stands in it. */
  const look = (x: number, z: number, nx: number, nz: number, far = FAR, fenced = false, roadsOn = roadsAt): { free: number; hit: Hit | null } => {
    let free = 0.3;
    while (free < far && !houses.has(x + nx * free, z + nz * free)) free += 0.25;
    for (const of of fenced ? [barsAt, fencesAt] : [barsAt]) for (const s of along(of, x, z, nx, nz, free)) free = Math.min(free, cross(x, z, nx, nz, s, far)?.t ?? far);
    let hit: Hit | null = null;
    let least = free;
    for (const s of along(kerbsAt, x, z, nx, nz, free)) {
      const c = cross(x, z, nx, nz, s, far);
      if (!c || c.t >= least || c.steep < 0.6) continue;
      least = c.t;
      const deep = s.d0 + (s.d1 - s.d0) * c.f;
      hit = { end: Math.max(0, c.t - Math.max(0.17, deep) / c.steep + 0.06), pavement: deep, kerb: { n: s.n, at: s.at + s.long * c.f } };
    }
    for (const s of along(roadsOn, x, z, nx, nz, free)) {
      const c = cross(x, z, nx, nz, s, far);
      if (!c || c.steep < 0.5 || c.t >= free) continue;
      // a kerb lies before the middle of its road: only roads without one count here
      if (hit?.kerb && c.t > least) continue;
      const end = Math.max(0, c.t - s.half / c.steep) + 0.25;
      if (!hit?.kerb && hit && end >= hit.end) continue;
      hit = { end, pavement: null, kerb: null };
      least = Math.min(least, c.t);
    }
    // a street may also simply end here, beside its middle line
    if (!hit) {
      for (const s of along(roadsOn, x, z, nx, nz, free)) {
        for (const [px, pz] of [[s.ax, s.az], [s.bx, s.bz]] as const) {
          const [t, aside] = [(px - x) * nx + (pz - z) * nz, Math.abs((pz - z) * nx - (px - x) * nz)];
          const end = t - Math.sqrt(Math.max(0, s.half ** 2 - aside ** 2)) + 0.25;
          if (aside < s.half && end > 0 && end < Math.min(free, hit?.end ?? far)) hit = { end, pavement: null, kerb: null };
        }
      }
    }
    return { free, hit };
  };
  const mouthOf = (hits: readonly (Hit | null)[], kerb: number | undefined): Drive['mouth'] => {
    const ats = hits.flatMap((h) => (h?.kerb && h.kerb.n === kerb ? [h.kerb.at] : []));
    const [from, to] = q.own ?? [0, q.kerbs.length];
    return kerb !== undefined && ats.length && kerb >= from && kerb < to ? { kerb: kerb - from, from: Math.min(...ats), to: Math.max(...ats) } : null;
  };

  /**
   * No street ahead: the yard before the doors, and one straight way out of it along the row to the nearer street.
   * `u0`, `u1` = the ends of the row, seen from its first door.
   */
  const turned = (first: GarageDoor, u0: number, u1: number, free: number): Drive[] => {
    const { nx, nz } = first;
    const [ax, az] = [-nz, nx];
    const spot = (u: number, t: number): [number, number] => [first.x + ax * u + nx * t, first.z + az * u + nz * t];
    let best: { cost: number; t: number; side: 1 | -1; seen: Hit[] } | null = null;
    for (let t = TURN.least; t <= Math.min(TURN.most, free - LANE - 0.3); t += 0.5) {
      for (const side of [1, -1] as const) {
        const [start, back] = side > 0 ? [u1, u0] : [u0, u1];
        const seen: Hit[] = [];
        for (const o of OFFSETS) {
          // the yard itself is free too, from the row's other end on
          if (look(...spot(back, t + o), ax * side, az * side, u1 - u0, true).free < u1 - u0) break;
          const { hit } = look(...spot(start, t + o), ax * side, az * side, TURN.far, true);
          if (!hit) break;
          seen.push(hit);
        }
        // all of it comes out at the same street
        const ends = seen.map((h) => h.end);
        if (seen.length < OFFSETS.length || seen.some((h) => !h.kerb !== !seen[0]!.kerb) || Math.max(...ends) > Math.min(...ends) + 3) continue;
        const cost = Math.min(...ends) + t;
        if (!best || cost < best.cost - 1e-6) best = { cost, t, side, seen };
      }
    }
    if (!best) return [];
    const { t, side } = best;
    const seen = best.seen.slice(1, -1);
    const n = Math.max(4, Math.round((u1 - u0) / STRIP));
    const yard = Array.from({ length: n + 1 }, (_, k): Lane => {
      const [x, z] = spot(u0 + ((u1 - u0) * k) / n, 0);
      return { x, z, long: t + LANE - UNDER.road };
    });
    const way = Array.from({ length: 7 }, (_, k): Lane => {
      const o = LANE * (k / 3 - 1);
      const [x, z] = spot(side > 0 ? u1 : u0, t + o);
      return { x, z, long: seen[Math.round((k * (seen.length - 1)) / 6)]!.end };
    });
    return [
      { garages: 1, nx, nz, lanes: yard, pavement: null, mouth: null, paving: 'yard' },
      // its lanes, like those of every drive, from the left of its way to the right
      { garages: 0, nx: ax * side, nz: az * side, lanes: side > 0 ? way.reverse() : way, pavement: seen[2]!.pavement, mouth: mouthOf(seen, seen[2]!.kerb?.n), paving: 'yard' },
    ];
  };

  /** From every house door to the pavement: straight on, or where nothing lies ahead with one corner before the house. */
  function paths(entries: readonly GarageDoor[]): Drive[] {
    const waysAt = index([...roads, ...linesOn(WALKED)]);
    const driven = out.flatMap((d) => slabsOf(d).map((s) => ({ s, d })));
    const made: Drive[] = [];
    for (const e of entries) {
      if (!within(e, REACH)) continue;
      const { nx, nz } = e;
      const [ax, az] = [-nz, nx];
      const half = Math.min(PATH.most, Math.max(PATH.half, e.wide / 2 + 0.1));
      const [px, pz] = [e.x + nx * 0.9, e.z + nz * 0.9];
      const on = (s: Slab): boolean => {
        const [dx, dz] = [px - s.x, pz - s.z];
        const t = dx * s.nx + dz * s.nz;
        return t > 0 && t < s.long && Math.abs(dz * s.nx - dx * s.nz) < s.half;
      };
      if (driven.some(({ s }) => on(s))) continue;
      // its stones: those of the drive beside it
      const paving = driven.find(({ s }) => Math.hypot(s.x - e.x, s.z - e.z) < 9 && Math.abs(s.nx * nx + s.nz * nz) > 0.9)?.d.paving ?? 'yard';
      const strip = (x: number, z: number, wx: number, wz: number, far: number, fenced: boolean): { lanes: Lane[]; hits: Hit[] } | null => {
        const lanes: Lane[] = [];
        const hits: Hit[] = [];
        for (const o of [-1, -1 / 3, 1 / 3, 1]) {
          const [lx, lz] = [x - wz * half * o, z + wx * half * o];
          const { hit } = look(lx, lz, wx, wz, far, fenced, waysAt);
          if (!hit) return null;
          lanes.push({ x: lx, z: lz, long: hit.end });
          hits.push(hit);
        }
        const ends = hits.map((h) => h.end);
        return Math.max(...ends) - Math.min(...ends) < 1.5 && hits.every((h) => h.kerb?.n === hits[0]!.kerb?.n) ? { lanes, hits } : null;
      };
      const path = (w: { lanes: Lane[]; hits: Hit[] }, wx: number, wz: number): Drive => ({ garages: 0, nx: wx, nz: wz, lanes: w.lanes, pavement: w.hits[1]!.pavement, mouth: null, paving, walk: true });
      const ahead = strip(e.x, e.z, nx, nz, PATH.far, false);
      if (ahead) {
        if (ahead.hits[1]!.end > 0.5) made.push(path(ahead, nx, nz));
        continue;
      }
      let best: { cost: number; t: number; w: NonNullable<ReturnType<typeof strip>>; side: number } | null = null;
      const { free } = look(e.x, e.z, nx, nz, 8, true, waysAt);
      for (const t of PATH.turn) {
        if (t + half > free) break;
        for (const side of [1, -1]) {
          const w = strip(e.x + nx * t, e.z + nz * t, ax * side, az * side, PATH.far, true);
          const cost = w ? w.hits[1]!.end + t : Infinity;
          if (w && cost < (best?.cost ?? Infinity) - 1e-6) best = { cost, t, w, side };
        }
      }
      if (!best) continue;
      const long = best.t + half - UNDER.road;
      made.push(
        { garages: 0, nx, nz, lanes: [-1, -1 / 3, 1 / 3, 1].map((o) => ({ x: e.x + ax * half * o, z: e.z + az * half * o, long })), pavement: null, mouth: null, paving, walk: true },
        path(best.w, ax * best.side, az * best.side),
      );
    }
    return made;
  }

  const ports = q.openings ?? carports(q.buildings.filter((b) => within({ x: b.ring[0]!, z: b.ring[1]! }, ROWS)), look);
  const doors = [...q.doors, ...ports].filter((d) => within(d, ROWS));
  const out: Drive[] = [];
  const used = new Set<number>();
  for (const [i, first] of doors.entries()) {
    if (used.has(i)) continue;
    used.add(i);
    const { nx, nz } = first;
    const [ax, az] = [-nz, nx];
    const row = [{ d: first, u: 0 }];
    for (let grew = true; grew; ) {
      grew = false;
      for (const [j, d] of doors.entries()) {
        if (used.has(j) || d.nx * nx + d.nz * nz < 0.97 || Math.abs((d.x - first.x) * nx + (d.z - first.z) * nz) > 0.9) continue;
        const u = (d.x - first.x) * ax + (d.z - first.z) * az;
        if (!row.some((r) => Math.abs(u - r.u) < (r.d.wide + d.wide) / 2 + 1.6)) continue;
        used.add(j);
        row.push({ d, u });
        grew = true;
      }
    }
    const u0 = Math.min(...row.map((r) => r.u - r.d.wide / 2)) - SIDE;
    const u1 = Math.max(...row.map((r) => r.u + r.d.wide / 2)) + SIDE;
    // none of it can reach the tile
    if (!row.some((r) => within(r.d, REACH))) continue;
    const n = Math.max(4, Math.round((u1 - u0) / STRIP));
    const seen = Array.from({ length: n + 1 }, (_, k) => {
      const u = u0 + ((u1 - u0) * k) / n;
      // the front of a row is not quite straight: each lane begins at the door next to it
      const door = row.reduce((a, b) => (Math.abs(b.u - u) < Math.abs(a.u - u) ? b : a)).d;
      const step = (door.x - first.x) * nx + (door.z - first.z) * nz;
      const [x, z] = [first.x + ax * u + nx * step, first.z + az * u + nz * step];
      return { u, x, z, ...look(x, z, nx, nz) };
    });
    // a way out is where a car gets through between what stands left and right
    const open = seen.flatMap((s, k) => ([-2, -1, 0, 1, 2].every((o) => seen[Math.min(n, Math.max(0, k + o))]!.hit) ? [{ s, hit: s.hit! }] : []));
    if (!open.length) {
      const free = Math.min(...row.map(({ d }) => look(d.x, d.z, nx, nz, FAR, true).free));
      out.push(...turned(first, u0, u1, free).map((d) => ({ ...d, garages: d.garages && row.length })));
      continue;
    }
    const middle = (u0 + u1) / 2;
    const cost = (o: (typeof open)[number]): number => o.hit.end + 0.15 * Math.abs(o.s.u - middle);
    const way = open.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    const long = u1 - u0 > 7 && way.hit.end > APRON + 2;
    const centre = Math.min(u1 - WAY, Math.max(u0 + WAY, way.s.u));
    const lanes = seen.map((s): Lane => {
      const own = s.hit && s.hit.kerb?.n === way.hit.kerb?.n && Math.abs(s.hit.end - way.hit.end) < 2.5 ? s.hit.end : Math.min(way.hit.end, Math.max(0, s.free - 0.3));
      return { x: s.x, z: s.z, long: long && Math.abs(s.u - centre) > WAY + 0.01 ? Math.min(own, APRON) : own };
    });
    out.push({
      garages: row.length, nx, nz, lanes, pavement: way.hit.pavement,
      mouth: mouthOf(seen.map((s, k) => (lanes[k]!.long > way.hit.end - 2.5 ? s.hit : null)), way.hit.kerb?.n),
      paving: pavingOf(first, row.length),
    });
  }
  if (q.entries?.length) out.push(...paths(q.entries));
  return q.own ? out.filter((d) => stripsOf(d).some((s) => touches(s, q))) : out;
}

/** Does a strip reach into the tile? */
const touches = (s: { ax: number; az: number; bx: number; bz: number; r: number }, q: DrivesInput): boolean =>
  Math.max(s.ax, s.bx) + s.r > q.x0 && Math.min(s.ax, s.bx) - s.r < q.x0 + q.size && Math.max(s.az, s.bz) + s.r > q.z0 && Math.min(s.az, s.bz) - s.r < q.z0 + q.size;

/** A roof on posts is open all round: cars drive in where the road is nearest. */
function carports(buildings: DrivesInput['buildings'], look: (x: number, z: number, nx: number, nz: number) => { hit: Hit | null }): GarageDoor[] {
  const out: GarageDoor[] = [];
  for (const { ring, fn } of buildings) {
    if (!CARPORT.test(fn ?? '')) continue;
    let area = 0;
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) area += ring[i * 2]! * ring[((i + 1) % n) * 2 + 1]! - ring[((i + 1) % n) * 2]! * ring[i * 2 + 1]!;
    // smaller ones roof a door or bins, larger ones are halls
    if (Math.abs(area / 2) < 11 || Math.abs(area / 2) > 140) continue;
    const turn = area > 0 ? 1 : -1;
    let best: { door: GarageDoor; end: number } | null = null;
    for (let i = 0; i < n; i++) {
      const [ax, az, bx, bz] = [ring[i * 2]!, ring[i * 2 + 1]!, ring[((i + 1) % n) * 2]!, ring[((i + 1) % n) * 2 + 1]!];
      const wide = Math.hypot(bx - ax, bz - az);
      if (wide < 2.3) continue;
      const [nx, nz] = [((bz - az) / wide) * turn, (-(bx - ax) / wide) * turn];
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      const way = look(x, z, nx, nz).hit?.end;
      // a car stands along the longer side, where that is open
      const end = way === undefined ? null : way + 7 * Math.max(0, (wide * wide) / Math.abs(area / 2) - 1);
      if (end !== null && (!best || end < best.end)) best = { door: { x, z, nx, nz, wide: Math.max(2.3, wide - 2 * SIDE) }, end };
    }
    if (best) out.push(best.door);
  }
  return out;
}

const FLUSH = 0.03;
/** The kerbs with the mouths of the drives lowered; those without one are the same objects. */
export function lowered(kerbs: readonly KerbLine[], drives: readonly Drive[]): KerbLine[] {
  return kerbs.map((k, n) => {
    const mouths = drives.flatMap((d) => (d.mouth?.kerb === n ? [d.mouth] : []));
    if (!mouths.length) return k;
    const at = [0];
    for (let i = 2; i + 1 < k.line.length; i += 2) at.push(at[at.length - 1]! + Math.hypot(k.line[i]! - k.line[i - 2]!, k.line[i + 1]! - k.line[i - 1]!));
    const end = at[at.length - 1]!;
    const places = [...new Set([...at, ...mouths.flatMap((m) => [m.from - 1, m.from, m.to, m.to + 1]).filter((s) => s > 0 && s < end)])].sort((a, b) => a - b);
    const out: KerbLine = { ...k, line: [], top: [], depth: [], drops: [...k.drops, ...mouths.map((m): [number, number, string] => [m.from, m.to, 'garage'])].sort((a, b) => a[0] - b[0]) };
    let i = 0;
    for (const s of places) {
      while (i < at.length - 2 && at[i + 1]! < s) i++;
      const f = Math.min(1, Math.max(0, (s - at[i]!) / (at[i + 1]! - at[i]! || 1)));
      const mix = (l: readonly number[], a = i, b = i + 1): number => l[a]! + (l[b]! - l[a]!) * f;
      out.line.push(mix(k.line, i * 2, i * 2 + 2), mix(k.line, i * 2 + 1, i * 2 + 3));
      let top = mix(k.top);
      for (const m of mouths) top = Math.min(top, FLUSH + Math.max(0, top - FLUSH) * Math.min(1, Math.max(0, m.from - s, s - m.to)));
      out.top.push(top);
      out.depth.push(mix(k.depth));
    }
    return out;
  });
}

/** Into the wall of the garage, and under the pavement or the edge of the road: what lies there covers it, so its edge is the seam. */
const UNDER = { wall: 0.4, pavement: 1, road: 0.3 };
/**
 * The paving of a drive as few oblongs with straight ends: lanes of nearly the same length are one, and what is narrower than
 * a car's half goes. It is painted into the ground (ground-plan.ts); paving of its own lies on that (mesh.ts).
 */
export function slabsOf(d: Drive): Slab[] {
  const most = Math.max(...d.lanes.map((l) => l.long));
  if (most < 0.5) return []; // the door opens onto the pavement
  const [ax, az, first] = [-d.nz, d.nx, d.lanes[0]!];
  const lanes = d.lanes.map((l) => ({ u: (l.x - first.x) * ax + (l.z - first.z) * az, t: (l.x - first.x) * d.nx + (l.z - first.z) * d.nz, long: l.long, way: l.long > most - 2.5 }));
  const end = Math.max(...lanes.map((l) => (l.way ? l.t + l.long : -Infinity))) + (d.pavement === null ? UNDER.road : Math.min(UNDER.pavement, d.pavement * 0.6));
  const runs: { from: number; to: number; end: number; near: number }[] = [];
  lanes.forEach((l, k) => {
    const to = l.way ? end : l.t + l.long;
    const last = runs[runs.length - 1];
    if (last && Math.abs(last.end - to) < 1) {
      last.to = k;
      last.end = Math.min(last.end, to);
      last.near = Math.min(last.near, l.t);
    } else runs.push({ from: k, to: k, end: to, near: l.t });
  });
  const wide = (r: (typeof runs)[number]): number => lanes[r.to]!.u - lanes[r.from]!.u;
  return runs.flatMap((r, k): Slab[] => {
    const narrow = wide(r) < 1.2;
    const beside = [runs[k - 1], runs[k + 1]].filter((o) => o && wide(o) >= 1.2).map((o) => o!.end);
    const to = narrow ? Math.min(r.end, ...(beside.length ? [Math.max(...beside)] : [-Infinity])) : r.end;
    const long = to - r.near;
    if (long < 0.5) return [];
    const u0 = lanes[r.from]!.u - (k ? STRIP / 2 : 0);
    const u1 = lanes[r.to]!.u + (k < runs.length - 1 ? STRIP / 2 : 0);
    const [u, t] = [(u0 + u1) / 2, r.near - UNDER.wall];
    return [{ x: first.x + ax * u + d.nx * t, z: first.z + az * u + d.nz * t, nx: d.nx, nz: d.nz, long: long + UNDER.wall, half: (u1 - u0) / 2 }];
  });
}

/** The drive and its mouth on the road as strips: from, to and half the width. Nothing is put there. */
export function stripsOf(d: Drive): { ax: number; az: number; bx: number; bz: number; r: number; drive: true; walk?: true }[] {
  const over = d.walk ? 0 : (d.pavement ?? 0) + 1.2;
  const most = Math.max(...d.lanes.map((l) => l.long));
  return d.lanes.map((l) => {
    const end = l.long > most - 2.5 ? l.long + over : l.long;
    return { ax: l.x, az: l.z, bx: l.x + d.nx * end, bz: l.z + d.nz * end, r: d.walk ? 0.5 : STRIP * 0.55, drive: true, ...(d.walk && { walk: true as const }) };
  });
}
