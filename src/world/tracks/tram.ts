// The trams' tracks. The map does not say what they lie in, so it follows from the place, for whole stretches at once:
// - street: any street, path or pavement lies under the track. It stays what it is, and the rails lie grooved in it.
// - grass: a strip of its own beside a street. The lawn reaches to the kerb; rails level with the soil.
// - ballast: a way of its own away from streets (a turning loop, a yard). Sleepers and standing rails.
// - setts: short stretches between two of these, and between two pavements.
import type * as THREE from 'three';
import { COARSE, looseEdge, nearby, rails, sleeper, sleepers, TRAMWAY, type Sleeper } from './ballast';
import { grooved, type Lay } from './grooved';
import { divided, edgesOf, keyOf, mitres, pointsOf, RAIL_AT, sided, type Along, type Line, type NearTrack } from './lines';
import { Grid, Mesh, resort, smooth, topOf, type Cut, type Floor, type Near, type P2, type Steps, type Surface } from './mesh';
import { railwayPoints, streetPoints } from './points';
import { shared } from './railway';

export type Bed = 'street' | 'grass' | 'ballast' | 'sett';

/** One place along a track: its middle, the way across, and what is there. */
interface Station {
  x: number;
  z: number;
  /** Across, from the rail that was read first to the other. */
  n: P2;
  s: number;
  /** Height of the paving at the track. */
  y: number;
  line: Line;
  beside: Station[];
  bed: Bed;
  /** The street it lies in, or the nearest one along the track. */
  street: string;
  /** Metres from the middle to where the strip between streets ends, on both sides. */
  room: [number, number];
}

/** Half the width of the bed in the file. */
const OWN = 1.35;
/** So far beside a track a street counts, and so wide the track's own strip gets. */
const NEAR = 9;
const STRIP = 8;
/** The file has the rails so far over the paving. */
const RAIL_UP = 0.008;
/** Metres: shorter stretches of a kind become setts, or what lies beside them. */
const LEAST: Record<Bed, number> = { street: 2.5, grass: 14, ballast: 14, sett: 5 };

const FOOT = /^(pave|path|drive|bank_paved)/;
const PAVED = /^(road|pave|path|drive|gutter|kerb|bank_paved)/;

function stationsOf(lefts: readonly { e: Along; line: Line }[], half: number): { all: Station[]; pieces: { a: Station; b: Station; e: Along }[] } {
  const mitre = mitres(lefts.map((l) => l.e));
  const seen = new Map<string, Station>();
  const at = (e: Along, p: P2, y: number, s: number, line: Line): Station => {
    const key = `${keyOf(p)} ${s.toFixed(2)}`;
    let it = seen.get(key);
    if (!it) {
      const n = mitre(p, e);
      seen.set(key, (it = { x: p[0] + n[0] * (half + RAIL_AT), z: p[1] + n[1] * (half + RAIL_AT), n, s, y: y - RAIL_UP, line, beside: [], bed: 'street', street: '', room: [OWN, OWN] }));
    }
    return it;
  };
  const pieces = lefts.map(({ e, line }) => {
    const [a, b] = [at(e, e.a, e.ya, e.sa, line), at(e, e.b, e.yb, e.sb, line)];
    a.beside.push(b);
    b.beside.push(a);
    return { a, b, e };
  });
  return { all: [...seen.values()], pieces };
}

/** The stations in their order along the track, one list per track. */
function chains(all: readonly Station[]): Station[][] {
  const done = new Set<Station>();
  const out: Station[][] = [];
  const walk = (from: Station): void => {
    const list: Station[] = [];
    for (let s: Station | undefined = from; s; s = s.beside.find((o) => !done.has(o))) {
      done.add(s);
      list.push(s);
    }
    out.push(list);
  };
  for (const s of all) if (!done.has(s) && s.beside.length < 2) walk(s);
  for (const s of all) if (!done.has(s)) walk(s);
  return out;
}

interface Run {
  bed: Bed;
  list: Station[];
  long: number;
}
function runsOf(chain: readonly Station[]): Run[] {
  const runs: Run[] = [];
  chain.forEach((s, i) => {
    let r = runs[runs.length - 1];
    if (!r || r.bed !== s.bed) runs.push((r = { bed: s.bed, list: [], long: 0 }));
    r.list.push(s);
    r.long += i + 1 < chain.length ? Math.abs(chain[i + 1]!.s - s.s) : 0;
  });
  return runs;
}

/** Whole stretches instead of single metres: what is too short becomes like what lies beside it, or setts between two others. */
export function calm(chain: Station[]): void {
  for (let round = 0; round < 40; round++) {
    const runs = runsOf(chain);
    if (runs.length < 2) return;
    const short = runs.map((r, i) => ({ r, i })).filter(({ r, i }) => r.long < LEAST[r.bed] && i > 0 && i + 1 < runs.length).sort((a, b) => a.r.long - b.r.long)[0];
    if (!short) return;
    const [before, after] = [runs[short.i - 1]!, runs[short.i + 1]!];
    const to: Bed = before.bed === after.bed ? before.bed : short.r.bed === 'sett' || short.r.bed === 'street' ? (before.long > after.long ? before : after).bed : [before.bed, after.bed].includes('sett') ? 'sett' : [before.bed, after.bed].find((b) => b !== 'street')!;
    for (const s of short.r.list) s.bed = to;
  }
}

/** The edge of the strip without holes and jumps: a gap of some metres in the kerb is bridged, an end tapers. */
function evenRoom(chain: Station[]): void {
  for (const way of [0, 1] as const) {
    const room = chain.map((s) => s.room[way]);
    for (let i = 0; i < room.length; i++) {
      if (room[i]! > OWN) continue;
      let k = i;
      while (k < room.length && room[k]! <= OWN) k++;
      if (i > 0 && k < room.length && Math.abs(chain[k]!.s - chain[i]!.s) < 7) for (let q = i; q < k; q++) room[q] = Math.min(room[i - 1]!, room[k]!);
      i = k;
    }
    const slope = (i: number, o: number): void => {
      room[i] = Math.min(room[i]!, room[o]! + 0.6 * Math.max(0.3, Math.hypot(chain[i]!.x - chain[o]!.x, chain[i]!.z - chain[o]!.z)));
    };
    for (let i = 1; i < room.length; i++) if (chain[i]!.bed === chain[i - 1]!.bed) slope(i, i - 1);
    for (let i = room.length - 2; i >= 0; i--) if (chain[i]!.bed === chain[i + 1]!.bed) slope(i, i + 1);
    chain.forEach((s, i) => (s.room[way] = room[i]!));
  }
}

export interface TramResult {
  /** Where the tracks lie in grass: middle of the track and how far the grass reaches on both sides. */
  grass: { x: number; z: number; n: P2; room: [number, number] }[];
  floor: Floor;
}

export function* tram(items: readonly Surface[], out: Surface[], near: Near[], lines: readonly Line[], track: NearTrack, groundAt: (x: number, z: number) => number | null, isBorder: (x: number, z: number) => boolean): Steps<TramResult> {
  const of = (kind: string): THREE.BufferGeometry[] => items.filter((i) => i.kind === kind).map((i) => i.geometry);
  const HALF_RAIL = 0.05;
  const both = yield* sided(yield* edgesOf(of('tram_rail'), 0.038, 0.138), track, HALF_RAIL);
  yield;
  const { all, pieces } = stationsOf(both.filter((b) => b.side > 0), HALF_RAIL);
  const beds = of('tram_bed');
  const top = yield* topOf(items.filter((i) => !/^(tram_rail|rail|sleeper|mark_)/.test(i.kind) && !i.kind.endsWith('_edge')), all.map((s): P2 => [s.x, s.z]), NEAR + 1);
  yield;
  const grid = new Grid(4, all);
  const across = (s: Station, t: number): P2 => [s.x + s.n[0] * t, s.z + s.n[1] * t];

  let count = 0;
  for (const s of all) {
    const under = [-1.1, -0.4, 0.4, 1.1].map((t) => top(...across(s, t))?.kind ?? '');
    const street = under.find((k) => k.startsWith('road')) ?? under.find((k) => PAVED.test(k));
    let foot = 0;
    let road = Infinity;
    for (const way of [-1, 1] as const) {
      let first = true;
      for (let t = OWN + 0.15; t <= NEAR; t += 0.25) {
        const k = top(...across(s, t * way))?.kind;
        if (!k) continue;
        if (first && t > OWN + 0.2) s.room[way < 0 ? 0 : 1] = Math.max(OWN, t <= STRIP ? t : OWN);
        if (first && t < OWN + 0.6 && FOOT.test(k)) foot++;
        first = false;
        if (k.startsWith('road')) {
          road = Math.min(road, t);
          if (!street && t < 4) s.street = k;
          break;
        }
      }
    }
    s.street = street ?? s.street;
    s.bed = street ? 'street' : foot === 2 ? 'sett' : s.line.service !== 'yard' && road < NEAR ? 'grass' : 'ballast';
    if (++count % 40 === 0) yield;
  }
  const lists = chains(all);
  for (const chain of lists) {
    calm(chain);
    // the bed that peeps out beside a street gets the surface of that street
    let last = chain.find((s) => s.street.startsWith('road'))?.street ?? chain.find((s) => s.street)?.street ?? 'road_asphalt_quiet';
    for (const s of chain) s.street = last = s.street.startsWith('road') ? s.street : last;
  }
  yield;

  lists.forEach(evenRoom);

  const nearest = (x: number, z: number): Station | null => grid.nearest(x, z, 4);
  const cuts: Cut[] = pieces.filter(({ a, b }) => a.bed !== b.bed).map(({ a, b }) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, dx: a.n[1], dz: -a.n[0] }));

  // ballast and lawn follow an even line of the track; elsewhere the paving decides
  const soft = (s: Station): boolean => s.bed === 'ballast' || s.bed === 'grass';
  const level = new Map<Station, number>();
  for (const chain of lists) {
    chain.forEach((s, i) => {
      if (!soft(s)) return;
      let [w, sum] = [0, 0];
      for (let k = Math.max(0, i - 6); k <= Math.min(chain.length - 1, i + 6); k++) {
        const f = 7 - Math.abs(k - i);
        w += f;
        sum += f * chain[k]!.y;
      }
      level.set(s, sum / w - (s.bed === 'ballast' ? 0.012 : 0));
    });
  }
  /** The ground's line of a track in ballast or lawn, straight between its stations. */
  const even = (x: number, z: number): number | null => {
    const s = grid.nearest(x, z, 4, soft);
    if (!s) return null;
    const u = (x - s.x) * s.n[1] - (z - s.z) * s.n[0];
    const o = s.beside.find((q) => soft(q) && Math.sign((q.x - s.x) * s.n[1] - (q.z - s.z) * s.n[0]) === Math.sign(u));
    const f = o ? Math.min(1, Math.abs(u) / (Math.hypot(o.x - s.x, o.z - s.z) || 1)) : 0;
    return level.get(s)! + (o ? (level.get(o)! - level.get(s)!) * f : 0);
  };

  const bedKind = (x: number, z: number): string => {
    const s = nearest(x, z);
    return !s ? 'tram_bed' : s.bed === 'street' ? s.street : s.bed === 'grass' ? 'verge_grass' : s.bed === 'ballast' ? 'ballast' : 'tram_bed';
  };
  const stony: THREE.BufferGeometry[] = [];
  for (const g of beds) {
    for (const [kind, m] of resort(g, cuts, bedKind, (x, z, y, k) => (k === 'ballast' ? (even(x, z) ?? y) + COARSE : k === 'verge_grass' ? (even(x, z) ?? y) : y))) {
      const from = out.length;
      m.to(out, kind);
      if (kind === 'ballast') stony.push(...out.slice(from).map((s) => s.geometry));
    }
    yield;
  }

  // the strip beside the bed: lawn as far as the next kerb; between two tracks in ballast more of it
  const strips = { grass: new Mesh(), ballast: new Mesh() };
  for (const { a, b } of pieces) {
    if (a.bed !== b.bed || (a.bed !== 'grass' && a.bed !== 'ballast')) continue;
    for (const way of [0, 1] as const) {
      const [ra, rb] = [a.room[way], b.room[way]];
      if (Math.max(ra, rb) < OWN + 0.15) continue;
      const m = strips[a.bed];
      const n = Math.max(1, Math.ceil((Math.max(ra, rb) - OWN) / 1.1));
      const row = (s: Station, r: number): number[] => Array.from({ length: n + 1 }, (_, k) => {
        const t = OWN - 0.04 + ((Math.max(r, OWN) + 0.05 - OWN + 0.04) * k) / n;
        const [x, z] = across(s, way ? t : -t);
        const y = (groundAt(x, z) ?? s.y) + 0.016;
        return m.corner(x, k === 0 ? Math.max(y, (level.get(s) ?? s.y) + (a.bed === 'ballast' ? COARSE : 0) - 0.002) : y, z, 0, 1, 0, x, z);
      });
      const [p, q] = [row(a, ra), row(b, rb)];
      for (let k = 0; k < n; k++) m.quad(p[k]!, q[k]!, p[k + 1]!, q[k + 1]!);
    }
  }
  strips.grass.to(out, 'verge_grass');
  strips.ballast.to(out, 'ballast');
  yield;

  // rails
  const bedOf = (e: Along): Bed => nearest((e.a[0] + e.b[0]) / 2 + e.nx * HALF_RAIL, (e.a[1] + e.b[1]) / 2 + e.nz * HALF_RAIL)?.bed ?? 'street';
  const own = both.map((r) => {
    const s = grid.nearest((r.e.a[0] + r.e.b[0]) / 2 + r.e.nx * (HALF_RAIL + RAIL_AT * r.side), (r.e.a[1] + r.e.b[1]) / 2 + r.e.nz * (HALF_RAIL + RAIL_AT * r.side), 1.5, (o) => o.line === r.line) ?? null;
    return { ...r, half: HALF_RAIL, bed: s?.bed ?? bedOf(r.e) };
  });
  const lay = (x: number, z: number): Lay => {
    const s = nearest(x, z);
    const y = s?.y ?? groundAt(x, z) ?? 0;
    if (s?.bed === 'grass') return { y: (even(x, z) ?? y) + 0.004, soil: true };
    const t = top(x, z)?.y ?? y;
    return { y: Math.abs(t - y) < 0.14 ? t : y, soil: false };
  };
  yield* grooved(own.filter((r) => r.bed !== 'ballast'), lay, out);
  yield;
  const standing = own.filter((r) => r.bed === 'ballast');
  if (standing.length) {
    yield* rails(divided(standing.map((r) => r.e), () => 5), HALF_RAIL, TRAMWAY, (x, z, e) => even(x, z) ?? e.ya - RAIL_UP - 0.02, () => 1, out);
    const laid: Sleeper[] = [];
    for (const chain of lists) {
      let next = 0.3;
      let gone = 0;
      for (let i = 0; i + 1 < chain.length; i++) {
        const [a, b] = [chain[i]!, chain[i + 1]!];
        const long = Math.hypot(b.x - a.x, b.z - a.z);
        for (; next < gone + long; next += 0.62) {
          if (a.bed !== 'ballast' || b.bed !== 'ballast' || long < 1e-3) continue;
          const f = (next - gone) / long;
          const [dx, dz] = [(b.x - a.x) / long, (b.z - a.z) / long];
          laid.push(sleeper(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, level.get(a)! + (level.get(b)! - level.get(a)!) * f, dx, dz));
        }
        gone += long;
      }
    }
    const lying = yield* shared(laid);
    yield;
    yield* sleepers(lying, TRAMWAY, out);
    yield;
    nearby(lying, TRAMWAY, near);
    yield* looseEdge(stony, out, (x, z) => isBorder(x, z) || nearest(x, z)?.bed !== 'ballast' || cuts.some((c) => Math.hypot(c.x - x, c.z - z) < 1.8));
    yield;
  }
  const points = pointsOf(lines.filter((l) => l.class !== 'rail'));
  railwayPoints(points.filter((p) => nearest(...p.at)?.bed === 'ballast'), TRAMWAY, even, track, out, near);
  streetPoints(points.filter((p) => ['street', 'sett'].includes(nearest(...p.at)?.bed ?? '')), (x, z) => top(x, z)?.y ?? null, out);

  // an edging of stone where one bed ends and another begins
  const sill = new Mesh();
  for (const { a, b } of pieces) {
    if (a.bed === b.bed || (a.bed !== 'grass' && b.bed !== 'grass' && a.bed !== 'ballast' && b.bed !== 'ballast')) continue;
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    const y = Math.max(a.y, b.y);
    const green = a.bed === 'grass' ? a : b.bed === 'grass' ? b : null;
    const [l, r] = green ? green.room : [OWN + 0.5, OWN + 0.5];
    const mid = (r - l) / 2;
    sill.box([x + a.n[0] * mid, z + a.n[1] * mid], a.n, (l + r) / 2, 0.075, y - 0.1, y + 0.01);
  }
  sill.to(out, 'track_sill');
  const floor: Floor = (x, z) => {
    const s = nearest(x, z);
    if (s?.bed !== 'ballast' && s?.bed !== 'grass') return null;
    const t = (x - s.x) * s.n[0] + (z - s.z) * s.n[1];
    return { y: (even(x, z) ?? s.y) - 0.05, part: 1 - smooth(2.4, 3.8, Math.abs(t)) };
  };
  return { grass: all.filter((s) => s.bed === 'grass'), floor };
}
