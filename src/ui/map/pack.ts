// The map data as flat numbers, to hand it to the worker that paints (worker.ts): the lists of a whole city as
// objects would hold up the picture while they are copied. Lines with a number that is none are left out here.
import type { AreaLook, Line, MapData, MapPlace, MapStreet, Tier } from './data';
import type { Bounds } from '../../core/types';

/** Lines one after another. */
export interface Lines {
  xz: Float32Array;
  /** Where each ends, in numbers. */
  ends: Uint32Array;
}
interface Streets {
  lines: Lines;
  tier: Uint8Array;
  rank: Uint8Array;
  bridge: Uint8Array;
  width: Float32Array;
  /** Number of its name + 1; 0 = none. */
  name: Uint32Array;
}
/** Surfaces: outline and holes one after another, and how many rings each has. */
interface Surfaces {
  rings: Lines;
  count: Uint32Array;
}
export interface PackedMap {
  bounds: Bounds;
  explored: Bounds[];
  names: string[];
  streets: Streets;
  tunnels: Streets;
  rails: Lines;
  streams: { lines: Lines; width: Float32Array };
  water: Surfaces;
  areas: Surfaces & { look: Uint8Array };
  places: MapPlace[];
}

const TIERS: Tier[] = ['major', 'minor', 'small', 'path'];
const LOOKS: AreaLook[] = ['built', 'paved', 'sport', 'park', 'grass', 'forest'];

/** At least two points, and all of them somewhere. */
export function sound(l: Line | undefined): l is Line {
  if (!l || l.length < 4) return false;
  for (let i = 0; i < l.length; i++) if (!Number.isFinite(l[i])) return false;
  return true;
}

export function packLines(list: readonly Line[]): Lines {
  const ends = new Uint32Array(list.length);
  let n = 0;
  list.forEach((l, i) => (ends[i] = n += l.length));
  const xz = new Float32Array(n);
  list.forEach((l, i) => xz.set(l, i ? ends[i - 1]! : 0));
  return { xz, ends };
}
export const unpackLines = ({ xz, ends }: Lines): Line[] => Array.from(ends, (end, i) => xz.subarray(i ? ends[i - 1]! : 0, end));

export function packMap(d: MapData): PackedMap {
  const names = new Map<string, number>();
  const streets = (all: readonly MapStreet[]): Streets => {
    const list = all.filter((s) => sound(s.line) && s.width > 0 && s.width < Infinity);
    return {
      lines: packLines(list.map((s) => s.line)),
      tier: Uint8Array.from(list, (s) => TIERS.indexOf(s.tier)),
      rank: Uint8Array.from(list, (s) => s.rank),
      bridge: Uint8Array.from(list, (s) => (s.bridge ? 1 : 0)),
      width: Float32Array.from(list, (s) => s.width),
      name: Uint32Array.from(list, (s) => {
        if (!s.name) return 0;
        if (!names.has(s.name)) names.set(s.name, names.size + 1);
        return names.get(s.name)!;
      }),
    };
  };
  const surfaces = (list: readonly (readonly Line[])[]): Surfaces => ({ rings: packLines(list.flat()), count: Uint32Array.from(list, (r) => r.length) });
  /** Without its outline a surface is nothing; without a hole it is still one. */
  const rings = (r: readonly Line[] | undefined): Line[] => (sound(r?.[0]) ? r!.filter(sound) : []);
  const streams = d.water.filter((w) => sound(w.line));
  const areas = d.areas.filter((a) => sound(a.rings[0]));
  return {
    bounds: { ...d.bounds },
    explored: d.explored.map((b) => ({ ...b })),
    streets: streets(d.streets),
    tunnels: streets(d.tunnels),
    names: [...names.keys()],
    rails: packLines(d.rails.filter(sound)),
    streams: { lines: packLines(streams.map((w) => w.line!)), width: Float32Array.from(streams, (w) => w.width ?? 2) },
    water: surfaces(d.water.map((w) => rings(w.rings)).filter((r) => r.length)),
    areas: { ...surfaces(areas.map((a) => rings(a.rings))), look: Uint8Array.from(areas, (a) => LOOKS.indexOf(a.look)) },
    places: d.places.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z)),
  };
}

export function unpackMap(p: PackedMap): MapData {
  const streets = (s: Streets): MapStreet[] =>
    unpackLines(s.lines).map((line, i) => ({ line, tier: TIERS[s.tier[i]!]!, width: s.width[i]!, name: s.name[i] ? p.names[s.name[i]! - 1] : undefined, bridge: s.bridge[i] === 1, rank: s.rank[i]! }));
  const surfaces = (s: Surfaces): Line[][] => {
    const all = unpackLines(s.rings);
    let n = 0;
    return Array.from(s.count, (count) => all.slice(n, (n += count)));
  };
  return {
    bounds: p.bounds,
    explored: p.explored,
    streets: streets(p.streets),
    tunnels: streets(p.tunnels),
    rails: unpackLines(p.rails),
    water: [...unpackLines(p.streams.lines).map((line, i) => ({ line, width: p.streams.width[i]! })), ...surfaces(p.water).map((rings) => ({ rings }))],
    areas: surfaces(p.areas).map((rings, i) => ({ rings, look: LOOKS[p.areas.look[i]!]! })),
    blocks: [],
    later: [],
    places: p.places,
    marks: [],
  };
}

/** The memory of flat numbers, to be handed over instead of copied. */
export function buffersOf(o: unknown): ArrayBuffer[] {
  if (ArrayBuffer.isView(o)) return [o.buffer as ArrayBuffer];
  return o && typeof o === 'object' ? Object.values(o).flatMap(buffersOf) : [];
}
