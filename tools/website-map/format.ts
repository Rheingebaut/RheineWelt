// The city map of the website as one small file: the game's own `MapData`, thinned, on a grid, as whole numbers from
// corner to corner. Written by collect.ts, read by worker.ts (the ground) and page.ts (the head).
import type { Bounds } from '../../src/core/types';
import type { AreaLook, Line, MapData, MapPlace, MapStreet, Tier } from '../../src/ui/map/data';
import type { SymbolKind } from '../../src/ui/map/symbols';

/** What the page itself needs; the rest goes to whoever paints. */
export interface Head {
  bounds: Bounds;
  explored: Bounds[];
  /** What the first view shows. */
  start: Bounds;
  /** One list per kind: x, z, number of the label. */
  labels: string[];
  marks: { kind: SymbolKind; at: number[] }[];
  /** The places of the free-roam game, with their stars. */
  stars: string[];
  /** Up to this zoom the small part of the data is painted. */
  farTo: number;
  /** For the search: every street name once, and where on that street the map goes (x, z per name). */
  streets: string[];
  streetAt: number[];
}
interface Index {
  step: number;
  bounds: Bounds;
  explored: Bounds[];
  names: string[];
  places: MapPlace[];
  /** How many numbers each column has, in the order of COLUMNS. */
  counts: number[];
}

const TIERS: Tier[] = ['major', 'minor', 'small', 'path'];
const LOOKS: AreaLook[] = ['built', 'paved', 'sport', 'park', 'grass', 'forest'];
/** Widths are kept in steps of this, metres. */
const WIDTH = 0.5;
const COLUMNS = ['streets', 'widths', 'names', 'tunnels', 'streams', 'water', 'areas', 'rails', 'blocks', 'rings', 'corners', 'dx', 'dz'] as const;
type Columns = Record<(typeof COLUMNS)[number], number[]>;

function numberOf<T>(list: readonly T[], v: T): number {
  const n = list.indexOf(v);
  if (n < 0) throw new Error(`the website's map does not know "${String(v)}" yet: add it in tools/website-map/format.ts`);
  return n;
}

/** Whole numbers, small ones in one byte. */
class Writer {
  private bytes: number[] = [];
  put(n: number): void {
    let v = n < 0 ? -2 * n - 1 : 2 * n;
    while (v > 127) {
      this.bytes.push((v % 128) + 128);
      v = Math.floor(v / 128);
    }
    this.bytes.push(v);
  }
  get(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

/** `step` = metres of the grid. Lines that have shrunk to a point are left out. */
export function encode(d: MapData, step: number): Uint8Array {
  const c = Object.fromEntries(COLUMNS.map((k) => [k, [] as number[]])) as Columns;
  const names = new Map<string, number>();
  let [x, z] = [0, 0];
  /** The corners on the grid without repeats; null when fewer than `least` are left. */
  const snap = (l: Line, least: number): [number, number][] | null => {
    const out: [number, number][] = [];
    for (let i = 0; i + 1 < l.length; i += 2) {
      const p: [number, number] = [Math.round(l[i]! / step), Math.round(l[i + 1]! / step)];
      if (!Number.isFinite(p[0] + p[1])) return null;
      const q = out.at(-1);
      if (!q || q[0] !== p[0] || q[1] !== p[1]) out.push(p);
    }
    return out.length < least ? null : out;
  };
  const put = (pts: [number, number][]): void => {
    c.corners.push(pts.length);
    for (const [px, pz] of pts) {
      c.dx.push(px - x);
      c.dz.push(pz - z);
      [x, z] = [px, pz];
    }
  };
  const street = (s: MapStreet, into: number[]): void => {
    const pts = snap(s.line, 2);
    if (!pts || !(s.width > 0)) return;
    if (s.name && !names.has(s.name)) names.set(s.name, names.size + 1);
    into.push(numberOf(TIERS, s.tier) + 4 * (s.bridge ? 1 : 0) + 8 * s.rank);
    c.widths.push(Math.max(1, Math.round(s.width / WIDTH)));
    c.names.push(s.name ? names.get(s.name)! : 0);
    put(pts);
  };
  const surface = (rings: readonly Line[], into: number[], value: number): void => {
    const [outer, ...holes] = rings.map((r) => snap(r, 3));
    if (!outer) return;
    const all = [outer, ...holes.filter((h) => h !== null)];
    into.push(value);
    c.rings.push(all.length);
    all.forEach(put);
  };
  // the order in which decode() reads them
  for (const s of d.streets) street(s, c.streets);
  for (const s of d.tunnels) street(s, c.tunnels);
  for (const w of d.water) {
    const pts = w.line && snap(w.line, 2);
    if (!pts) continue;
    c.streams.push(Math.max(1, Math.round((w.width ?? 2) / WIDTH)));
    put(pts);
  }
  for (const w of d.water) if (w.rings?.length) surface(w.rings, c.water, 0);
  for (const a of d.areas) surface(a.rings, c.areas, numberOf(LOOKS, a.look));
  let rails = 0;
  for (const r of d.rails) {
    const pts = snap(r, 2);
    if (!pts) continue;
    rails++;
    put(pts);
  }
  c.rails.push(rails);
  let blocks = 0;
  for (const b of d.blocks) {
    const pts = snap(b, 3);
    if (!pts) continue;
    blocks++;
    put(pts);
  }
  c.blocks.push(blocks);

  const index: Index = { step, bounds: d.bounds, explored: d.explored, names: [...names.keys()], places: d.places, counts: COLUMNS.map((k) => c[k].length) };
  const text = new TextEncoder().encode(JSON.stringify(index));
  const w = new Writer();
  for (const k of COLUMNS) for (const n of c[k]) w.put(n);
  const body = w.get();
  const out = new Uint8Array(4 + text.length + body.length);
  new DataView(out.buffer).setUint32(0, text.length, true);
  out.set(text, 4);
  out.set(body, 4 + text.length);
  return out;
}

export function decode(bytes: Uint8Array): MapData {
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const index = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))) as Index;
  let at = 4 + size;
  const columns = index.counts.map((count) => {
    const out = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      let [v, scale] = [0, 1];
      for (;;) {
        const b = bytes[at++]!;
        v += (b & 127) * scale;
        if (b < 128) break;
        scale *= 128;
      }
      out[i] = v % 2 ? -(v + 1) / 2 : v / 2;
    }
    return out;
  });
  const c = Object.fromEntries(COLUMNS.map((k, i) => [k, columns[i]!])) as Record<keyof Columns, Int32Array>;
  const n = { street: 0, corner: 0, line: 0, ring: 0 };
  let [x, z] = [0, 0];
  const line = (): Line => {
    const count = c.corners[n.line++]!;
    const out = new Float32Array(2 * count);
    for (let i = 0; i < count; i++, n.corner++) {
      out[2 * i] = (x += c.dx[n.corner]!) * index.step;
      out[2 * i + 1] = (z += c.dz[n.corner]!) * index.step;
    }
    return out;
  };
  const streets = (column: Int32Array): MapStreet[] =>
    Array.from(column, (v) => {
      const i = n.street++;
      const name = c.names[i]!;
      return { line: line(), tier: TIERS[v & 3]!, bridge: (v & 4) !== 0, rank: v >> 3, width: c.widths[i]! * WIDTH, name: name ? index.names[name - 1] : undefined };
    });
  const rings = (): Line[] => Array.from({ length: c.rings[n.ring++]! }, line);
  return {
    bounds: index.bounds,
    explored: index.explored,
    streets: streets(c.streets),
    tunnels: streets(c.tunnels),
    water: [...Array.from(c.streams, (w) => ({ line: line(), width: w * WIDTH })), ...Array.from(c.water, () => ({ rings: rings() }))],
    areas: Array.from(c.areas, (look) => ({ rings: rings(), look: LOOKS[look]! })),
    rails: Array.from({ length: c.rails[0]! }, line),
    blocks: Array.from({ length: c.blocks[0]! }, line),
    later: [],
    places: index.places,
    marks: [],
  };
}
