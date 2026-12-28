// The trams' tracks. The map does not say what they lie in, so it follows from the place, for whole stretches at once:
// - street: a street or a path lies under the track. It stays what it is, and the rails lie grooved in it.
// - sett: the track runs over an island of the street, or between two pavements. One field of setts for both tracks,
//   from the edge of the street to the other.
// - grass: a strip of its own beside a street. The lawn reaches to the kerb; rails level with the soil.
// - ballast: a way of its own away from streets (a turning loop, a yard). Sleepers and standing rails.
// The map draws islands, kerbs and gutters without knowing the track: whatever of them lies where a tram runs is cut out,
// and one closed surface per stretch takes its place.
import type * as THREE from 'three';
import { COARSE, looseEdge, nearby, rails, sleeper, sleepers, TRAMWAY, type Sleeper } from './ballast';
import { grooved, type Lay } from './grooved';
import { divided, edgesOf, keyOf, mitres, pointsOf, RAIL_AT, sided, type Along, type Line, type NearTrack } from './lines';
import { Grid, Mesh, smooth, topOf, without, type Floor, type Near, type P2, type Patch, type Steps, type Surface } from './mesh';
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
  /** Something lies in the way that does not belong there: this stretch gets a surface of its own. */
  own: boolean;
  /** How much of a street there is under it, 0 to 1. */
  road: number;
  /** Where its own surface ends on both sides, metres from the middle, the height there, and what follows. */
  wide: [number, number];
  edge: [number, number];
  next: [Next, Next];
}
/** Beside a track's own surface: the street, an island that stays (a kerb closes it), the other track, or bare ground. */
type Next = 'street' | 'island' | 'track' | 'ground';

/** Half the width of the bed in the file. */
const OWN = 1.35;
/** So far beside a track a street counts, and so wide the track's own strip gets. */
const NEAR = 9;
const STRIP = 8;
/** The file has the rails so far over the paving. */
const RAIL_UP = 0.008;
/** Metres: shorter stretches of a kind become setts, or what lies beside them. */
const LEAST: Record<Bed, number> = { street: 6, grass: 30, ballast: 14, sett: 8 };
/** Nothing of a kerb nearer to the middle of a track than this: half a tram and a hand's breadth. */
const CLEAR = 1.45;
/** An island narrower than this between the track and the street goes, metres from the middle of the track. */
const ISLAND = 4.6;
/** So far a track's own surface is laid over the edge of the tile before it is cut there, metres. */
const PAST = 5;
/** Metres over the bare ground at which a street is baked (LIFT + CROWN of tools/bake/roads_geom.py), and from the border of the tile: a track's own surface is back on the street as it is, all its own. */
const LAID = 0.042;
const RETURN = [0.3, 4.5] as const;
/** What a tram cannot run over. */
const BLOCK = /^(kerb|gutter|bank|verge)/;

const FOOT = /^(pave|path|drive|bank_paved)/;
const WALK = /^(pave|path|drive)/;

function stationsOf(lefts: readonly { e: Along; line: Line }[], half: number): { all: Station[]; pieces: { a: Station; b: Station; e: Along }[] } {
  const mitre = mitres(lefts.map((l) => l.e));
  const seen = new Map<string, Station>();
  const at = (e: Along, p: P2, y: number, s: number, line: Line): Station => {
    const key = `${keyOf(p)} ${s.toFixed(2)}`;
    let it = seen.get(key);
    if (!it) {
      const n = mitre(p, e);
      seen.set(key, (it = { x: p[0] + n[0] * (half + RAIL_AT), z: p[1] + n[1] * (half + RAIL_AT), n, s, y: y - RAIL_UP, line, beside: [], bed: 'street', street: '', room: [OWN, OWN], own: false, road: 0, wide: [CLEAR, CLEAR], edge: [y - RAIL_UP, y - RAIL_UP], next: ['ground', 'ground'] }));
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
    if (!short) {
      // a scrap at the end of the tile, where half of what decides lies in the next one, goes with the rest
      const scrap = ([[runs[0]!, runs[1]!], [runs[runs.length - 1]!, runs[runs.length - 2]!]] as const).find(([end, next]) => end.long < 8 && next.long > end.long);
      if (!scrap) return;
      for (const s of scrap[0].list) s.bed = scrap[1].bed;
      continue;
    }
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
  /** What the tracks' own surfaces cover: nothing else may lie there. */
  patches: Grid<{ x: number; z: number; r: number; patch: Patch }>;
  bare: Grid<{ x: number; z: number; r: number; patch: Patch }>;
}

export function* tram(items: readonly Surface[], out: Surface[], near: Near[], lines: readonly Line[], track: NearTrack, groundAt: (x: number, z: number) => number | null, isBorder: (x: number, z: number) => boolean, area?: { x0: number; z0: number; size: number }): Steps<TramResult> {
  const of = (kind: string): THREE.BufferGeometry[] => items.filter((i) => i.kind === kind).map((i) => i.geometry);
  const HALF_RAIL = 0.05;
  const both = yield* sided(yield* edgesOf(of('tram_rail'), 0.038, 0.138), track, HALF_RAIL);
  yield;
  const { all, pieces } = stationsOf(both.filter((b) => b.side > 0), HALF_RAIL);
  const top = yield* topOf(items.filter((i) => !/^(tram_rail|rail|sleeper|mark_)/.test(i.kind) && !i.kind.endsWith('_edge')), all.map((s): P2 => [s.x, s.z]), NEAR + 1);
  yield;
  const grid = new Grid(4, all);
  const across = (s: Station, t: number): P2 => [s.x + s.n[0] * t, s.z + s.n[1] * t];

  let count = 0;
  /** The other track of a pair. */
  const other = (s: Station, most: number, way?: number): Station | null => grid.nearest(s.x, s.z, most, (o) => {
    const [t, u] = [(o.x - s.x) * s.n[0] + (o.z - s.z) * s.n[1], (o.x - s.x) * s.n[1] - (o.z - s.z) * s.n[0]];
    return o.line !== s.line && Math.abs(t) > 2 && Math.abs(u) < 1.2 && Math.abs(o.n[0] * s.n[0] + o.n[1] * s.n[1]) > 0.9 && (way === undefined || Math.sign(t) === way);
  });
  const share = new Map<Station, { road: number; walk: number; island: boolean; foot: number; far: number }>();
  for (const s of all) {
    const under = [-1.4, -1.1, -0.75, -0.4, 0.4, 0.75, 1.1, 1.4].map((t) => top(...across(s, t))?.kind ?? '');
    const road = under.filter((k) => k.startsWith('road'));
    const walk = under.filter((k) => WALK.test(k));
    let foot = 0;
    let far = Infinity;
    for (const way of [-1, 1] as const) {
      let first = true;
      for (let t = OWN + 0.15; t <= NEAR; t += 0.25) {
        const k = top(...across(s, t * way))?.kind;
        if (!k) continue;
        if (first && t > OWN + 0.2) s.room[way < 0 ? 0 : 1] = Math.max(OWN, t <= STRIP ? t : OWN);
        if (first && t < OWN + 0.6 && FOOT.test(k)) foot++;
        first = false;
        if (k.startsWith('road')) {
          far = Math.min(far, t);
          if (!s.street && t < 4) s.street = k;
          break;
        }
      }
    }
    s.street = road[0] ?? walk[0] ?? s.street;
    // between the two tracks of a pair nothing may stand either
    const pair = other(s, 5);
    const t = pair ? ((pair.x - s.x) * s.n[0] + (pair.z - s.z) * s.n[1]) / 2 : 0;
    s.own = under.some((k) => BLOCK.test(k)) || (!!pair && [0.75, 1].some((f) => BLOCK.test(top(...across(s, t * f))?.kind ?? ''))) || (road.length + walk.length < under.length && road.length + walk.length > 0);
    share.set(s, { road: road.length / under.length, walk: walk.length / under.length, island: under.some((k) => /^(bank_paved|kerb|gutter)/.test(k)), foot, far });
    if (++count % 40 === 0) yield;
  }
  for (const s of all) {
    // both tracks of a pair count together, or one would lie in asphalt and the other in stone
    const [a, o] = [share.get(s)!, other(s, 5)];
    const b = o ? share.get(o)! : a;
    s.road = (a.road + b.road) / 2;
    s.bed = s.road >= 0.55 ? 'street' : a.walk >= 0.5 ? 'street' : a.island || b.island || a.foot === 2 ? 'sett' : s.line.service !== 'yard' && a.far < NEAR ? 'grass' : 'ballast';
  }
  const lists = chains(all);
  for (const chain of lists) calm(chain);
  // the second track of a pair changes where the first one does
  const first = new Map(lines.map((l, i) => [l, i]));
  for (const chain of lists) {
    for (const s of chain) {
      const o = other(s, 5);
      if (o && first.get(o.line)! < first.get(s.line)!) s.bed = o.bed;
    }
  }
  for (const chain of lists) {
    // the bed that peeps out beside a street gets the surface of that street
    let last = chain.find((s) => s.street.startsWith('road'))?.street ?? chain.find((s) => s.street)?.street ?? 'road_asphalt_quiet';
    for (const s of chain) {
      s.street = last = s.street.startsWith('road') ? s.street : last;
      if (s.bed !== 'street') s.own = true;
    }
  }
  // two stations further, so that no tip of an island stays before the end; and never one track of a pair alone
  const spread = (): void => {
    const more = all.filter((s) => !s.own && (s.beside.some((o) => o.own || o.beside.some((q) => q.own)) || other(s, 5)?.own));
    for (const s of more) s.own = true;
  };
  spread();
  yield;

  lists.forEach(evenRoom);

  const nearest = (x: number, z: number): Station | null => grid.nearest(x, z, 4);
  const ends = pieces.filter(({ a, b }) => a.bed !== b.bed).map(({ a, b }) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }));

  // the line a track follows: what the street is there, without the kerbs it would climb
  const soft = (s: Station): boolean => s.bed === 'ballast' || s.bed === 'grass';
  const plain = new Map<Station, number>();
  for (const s of all) {
    if (soft(s) || !s.own) {
      plain.set(s, s.y);
      continue;
    }
    const road = [-1.1, 0, 1.1].map((t) => top(...across(s, t))).filter((t) => t?.kind.startsWith('road')).map((t) => t!.y);
    // else the streets on both sides
    if (!road.length) for (const way of [-1, 1]) for (let t = CLEAR; t < NEAR; t += 0.25) {
      const k = top(...across(s, t * way));
      if (k?.kind.startsWith('road')) {
        road.push(k.y);
        break;
      }
    }
    plain.set(s, road.length ? road.reduce((a, y) => a + y, 0) / road.length : s.y);
  }
  yield;
  const level = new Map<Station, number>();
  for (const chain of lists) {
    chain.forEach((s, i) => {
      if (!s.own) return;
      let [w, sum] = [0, 0];
      // as many on both sides: at the end of the tile a slope would pull the mean to one side
      const n = Math.min(6, i, chain.length - 1 - i);
      for (let k = i - n; k <= i + n; k++) {
        const f = 7 - Math.abs(k - i);
        w += f;
        sum += f * plain.get(chain[k]!)!;
      }
      // towards a street as it is the line runs into it
      const bare = chain.findIndex((o, k) => !o.own && Math.abs(k - i) < 4);
      const f = bare < 0 ? 1 : Math.min(...chain.flatMap((o, k) => (o.own ? [] : [Math.abs(k - i)]))) / 4;
      level.set(s, (sum / w) * f + plain.get(s)! * (1 - f) - (s.bed === 'ballast' ? 0.012 : 0));
    });
  }
  yield;

  // how far the surface of its own reaches
  for (const s of all) {
    if (!s.own) continue;
    for (const [side, way] of [[0, -1], [1, 1]] as const) {
      const base = level.get(s)!;
      s.edge[side] = base;
      const o = other(s, 7.5, way);
      if (soft(s)) {
        s.wide[side] = OWN;
        continue;
      }
      let road: { t: number; y: number } | null = null;
      for (let t = CLEAR - 0.15; t <= ISLAND + 0.4 && !road; t += 0.15) {
        const k = top(...across(s, t * way));
        if (k?.kind.startsWith('road') || (k && WALK.test(k.kind) && Math.abs(k.y - base) < 0.06)) road = { t, y: k.y };
      }
      const half = o ? Math.abs((o.x - s.x) * s.n[0] + (o.z - s.z) * s.n[1]) / 2 : Infinity;
      if (o?.own && !soft(o) && half <= (road ? Math.max(2.5, Math.min(road.t + 0.1, ISLAND)) : 3.2)) {
        s.wide[side] = half;
        s.edge[side] = (base + level.get(o)!) / 2;
        s.next[side] = 'track';
      } else if (road) {
        s.wide[side] = Math.max(CLEAR, road.t + 0.05);
        if (Math.abs(road.y - base) < 0.25) s.edge[side] = road.y;
        s.next[side] = 'street';
      } else {
        const k = top(...across(s, (CLEAR + 0.3) * way));
        s.next[side] = k && k.y > base + 0.03 ? 'island' : 'ground';
      }
    }
    if (++count % 40 === 0) yield;
  }
  for (const chain of lists) {
    for (const side of [0, 1] as const) {
      // at the end of the tile the other track is already in the next one: it goes on as before
      for (const list of [chain.slice(0, 16).reverse(), chain.slice(-16)]) {
        list.forEach((s, i) => {
          const before = list[i - 1];
          if (!before?.own || !s.own || soft(s) || before.next[side] !== 'track' || s.next[side] === 'track' || s.next[side] === 'street') return;
          [s.next[side], s.wide[side], s.edge[side]] = ['track', before.wide[side], before.edge[side] + level.get(s)! - level.get(before)!];
        });
      }
      // no jumps in the edge: it widens gradually
      const pull = (s: Station, o: Station): void => {
        if (!s.own || !o.own || soft(s) || soft(o) || s.next[side] === 'track') return;
        const w = o.wide[side] - 0.45 * Math.hypot(s.x - o.x, s.z - o.z);
        if (w > s.wide[side] + 0.02 && w < ISLAND + 0.5) s.wide[side] = w;
      };
      const was = chain.map((s) => s.wide[side]);
      const free = (s: Station | undefined): boolean => !!s?.own && !soft(s) && s.next[side] !== 'track';
      const most = chain.map((s, i) => (free(s) ? Math.max(...[-3, -2, -1, 0, 1, 2, 3].map((k) => (free(chain[i + k]) ? was[i + k]! : 0))) : was[i]!));
      chain.forEach((s, i) => {
        if (!free(s)) return;
        const round = [-3, -2, -1, 0, 1, 2, 3].filter((k) => free(chain[i + k])).map((k) => most[i + k]!);
        s.wide[side] = Math.max(was[i]!, round.reduce((a, w) => a + w, 0) / round.length);
      });
      for (let i = 1; i < chain.length; i++) pull(chain[i]!, chain[i - 1]!);
      for (let i = chain.length - 2; i >= 0; i--) pull(chain[i]!, chain[i + 1]!);
    }
  }
  yield;

  /** Height of a track's own surface, `t` metres to its side. */
  const heightOf = (s: Station, t: number): number => {
    const side = t < 0 ? 0 : 1;
    const base = level.get(s) ?? s.y;
    return base + (s.edge[side] - base) * Math.min(1, Math.abs(t) / s.wide[side]);
  };
  /** The surface a track lies on, straight between its stations; null = none of its own there. */
  const even = (x: number, z: number, fits: (s: Station) => boolean = soft): number | null => {
    const s = grid.nearest(x, z, 4, (o) => o.own && fits(o));
    if (!s) return null;
    const u = (x - s.x) * s.n[1] - (z - s.z) * s.n[0];
    const t = (x - s.x) * s.n[0] + (z - s.z) * s.n[1];
    const o = s.beside.find((q) => q.own && fits(q) && Math.sign((q.x - s.x) * s.n[1] - (q.z - s.z) * s.n[0]) === Math.sign(u));
    const f = o ? Math.min(1, Math.abs(u) / (Math.hypot(o.x - s.x, o.z - s.z) || 1)) : 0;
    const y = heightOf(s, t);
    return y + (o ? (heightOf(o, t) - y) * f : 0);
  };

  const inwards = (x: number, z: number): number => (area ? Math.min(x - area.x0, area.x0 + area.size - x, z - area.z0, area.z0 + area.size - z) : Infinity);
  /** The next tile makes its surface on its own: at the border both are back on the street as it was laid, whose heights they share. */
  const settled = (x: number, z: number, y: number): number => {
    const d = inwards(x, z);
    if (d >= RETURN[1] || !area) return y;
    // of the ground beyond the border nothing is known here: the slope goes on
    const [bx, bz] = [Math.min(area.x0 + area.size - 0.01, Math.max(area.x0 + 0.01, x)), Math.min(area.z0 + area.size - 0.01, Math.max(area.z0 + 0.01, z))];
    const street = (px: number, pz: number): number | null => {
      const t = top(px, pz);
      if (t?.kind.startsWith('road')) return t.y;
      const g = groundAt(px, pz);
      return g === null ? null : g + LAID;
    };
    let to = street(bx, bz);
    if (d < 0) {
      const back = street(2 * bx - x, 2 * bz - z);
      if (to !== null && back !== null) to += to - back;
    }
    return to === null ? y : y + (to - y) * (1 - smooth(...RETURN, d));
  };

  // the surfaces themselves, and the patches they cover
  const patches = new Grid<{ x: number; z: number; r: number; patch: Patch }>(8);
  /** Those where no lines are painted either. */
  const bare: typeof patches = new Grid(8);
  const laid = new Map<string, Mesh>();
  const rows = new Mesh();
  const kerbs = new Mesh();
  const meshOf = (kind: string): Mesh => laid.get(kind) ?? (laid.set(kind, new Mesh()), laid.get(kind)!);
  // the file counts its pictures from another corner than the world: a street goes on without a seam only from the same one
  const from = new Map<string, P2>();
  for (const i of items) {
    if (!i.kind.startsWith('road') || from.has(i.kind)) continue;
    const [P, U] = [i.geometry.getAttribute('position'), i.geometry.getAttribute('uv')];
    from.set(i.kind, [Math.round(U.getX(0) - P.getX(0)), Math.round(U.getY(0) - P.getZ(0))]);
  }
  /** Metres across and along for the stones: a pair of tracks shares the count of its first one, so that the rows go through. */
  const stones = (s: Station, x: number, z: number, lead: boolean): P2 => {
    const o = lead ? other(s, 5) : null;
    const q = o && first.get(o.line)! < first.get(s.line)! ? o : s;
    const m = q === s ? s : grid.nearest(x - (q === s ? 0 : ((x - q.x) * q.n[0] + (z - q.z) * q.n[1]) * q.n[0]), z - ((x - q.x) * q.n[0] + (z - q.z) * q.n[1]) * q.n[1], 2, (e) => e.line === q.line) ?? q;
    const ahead = m.beside[0] ? Math.sign((m.beside[0].s - m.s) * ((m.beside[0].x - m.x) * m.n[1] - (m.beside[0].z - m.z) * m.n[0])) || 1 : 1;
    return [(x - m.x) * m.n[0] + (z - m.z) * m.n[1], m.s + ahead * ((x - m.x) * m.n[1] - (z - m.z) * m.n[0])];
  };
  const SPOTS = [-1, -0.5, 0, 0.5, 1];
  const mix = (a: Station, b: Station, f: number): Station => {
    const n: P2 = [a.n[0] + (b.n[0] - a.n[0]) * f, a.n[1] + (b.n[1] - a.n[1]) * f];
    const l = Math.hypot(...n) || 1;
    const at = (p: number, q: number): number => p + (q - p) * f;
    const m: Station = { ...a, x: at(a.x, b.x), z: at(a.z, b.z), s: at(a.s, b.s), n: [n[0] / l, n[1] / l], wide: [at(a.wide[0], b.wide[0]), at(a.wide[1], b.wide[1])], edge: [at(a.edge[0], b.edge[0]), at(a.edge[1], b.edge[1])] };
    level.set(m, at(level.get(a) ?? a.y, level.get(b) ?? b.y));
    return m;
  };
  // a tile ends along a straight line that crosses the tracks at a slant: there the surface goes on and is cut at that line
  const beyond = !area ? [] : all.flatMap((s) => {
    const [near] = s.beside;
    if (s.beside.length !== 1 || !near || !s.own || Math.min(...[s.x - area.x0, s.z - area.z0].flatMap((v) => [Math.abs(v), Math.abs(area.size - v)])) > 1) return [];
    const l = Math.hypot(s.x - near.x, s.z - near.z) || 1;
    const far: Station = { ...s, x: s.x + ((s.x - near.x) / l) * PAST, z: s.z + ((s.z - near.z) / l) * PAST, s: s.s + Math.sign(s.s - near.s) * PAST, beside: [s] };
    level.set(far, level.get(s)!);
    return [s.s < near.s ? { a: far, b: s } : { a: s, b: far }];
  });
  for (const [i, piece] of [...pieces, ...beyond].entries()) {
    if (i % 60 === 59) yield;
    if (!piece.a.own && !piece.b.own) continue;
    // where the kind changes each half gets its own
    const split = piece.a.own !== piece.b.own || piece.a.bed !== piece.b.bed;
    const half = split ? mix(piece.a, piece.b, 0.5) : null;
    const parts: { a: Station; b: Station; s: Station }[] = half ? [{ a: piece.a, b: half, s: piece.a }, { a: half, b: piece.b, s: piece.b }].filter((p) => p.s.own) : [{ a: piece.a, b: piece.b, s: piece.a }];
    for (const { a, b, s } of parts) {
      const kind = s.bed === 'street' ? s.street : s.bed === 'grass' ? 'verge_grass' : s.bed === 'ballast' ? 'ballast' : 'track_sett';
      const m = meshOf(kind);
      const [ox, oz] = from.get(kind) ?? [0, 0];
      const lead = !!other(piece.a, 5) && !!other(piece.b, 5);
      const row = (q: Station): number[] => SPOTS.map((f) => {
        // two beds overlap a little, their stones go through; else a crack shows in a bend
        const t = f * (f < 0 ? q.wide[0] : q.wide[1]) + (Math.abs(f) === 1 && s.next[f < 0 ? 0 : 1] === 'track' ? f * 0.1 : 0);
        const [x, z] = across(q, t);
        const [u, v] = kind === 'track_sett' ? stones(q === half ? s : q, x, z, lead) : [x + ox, z + oz];
        return m.corner(x, heightOf(q, t) + (s.bed === 'ballast' ? COARSE : 0), z, 0, 1, 0, u, v);
      });
      const [p, q] = [row(a), row(b)];
      for (let k = 0; k + 1 < SPOTS.length; k++) m.quad(p[k]!, q[k]!, p[k + 1]!, q[k + 1]!);

      // the edge: a row of long stones along the street, a kerb where an island stays
      const reach: [number, number][] = [[a.wide[0], b.wide[0]], [a.wide[1], b.wide[1]]];
      for (const side of [0, 1] as const) {
        const way = side ? 1 : -1;
        const kerb = s.next[side] === 'island';
        const strip = kerb ? kerbs : rows;
        if (kerb || (s.next[side] === 'street' && s.bed === 'sett')) {
          const line = (q: Station, w: number, up: number, ny: number, u: number): number => {
            const [x, z] = across(q, w * way);
            return strip.corner(x, heightOf(q, q.wide[side] * way) + up, z, -q.n[0] * way * (1 - ny), ny, -q.n[1] * way * (1 - ny), u, q.s);
          };
          const [wa, wb] = [a.wide[side], b.wide[side]];
          if (kerb) {
            const high = (q: Station, w: number): number => Math.min(0.16, Math.max(0.05, (top(...across(q, (w + 0.3) * way))?.y ?? q.y) - heightOf(q, w * way) + 0.004));
            const [ha, hb] = [high(a, wa), high(b, wb)];
            strip.quad(line(a, wa, -0.03, 0, 0), line(b, wb, -0.03, 0, 0), line(a, wa + 0.01, ha, 0, ha), line(b, wb + 0.01, hb, 0, hb));
            strip.quad(line(a, wa + 0.01, ha, 1, 0.15), line(b, wb + 0.01, hb, 1, 0.15), line(a, wa + 0.15, ha, 1, 0.3), line(b, wb + 0.15, hb, 1, 0.3));
            reach[side] = [wa + 0.13, wb + 0.13];
          } else strip.quad(line(a, wa - 0.14, 0.002, 1, 0), line(b, wb - 0.14, 0.002, 1, 0), line(a, wa, 0.002, 1, 0.14), line(b, wb, 0.002, 1, 0.14));
        }
      }
      // under its outer edge the neighbour goes on for a finger's breadth
      // but between two tracks nothing of it may stay
      const [l, r] = s.next.map((n) => (n === 'track' ? 0.05 : -0.03)) as [number, number];
      const patch: Patch = [across(a, -reach[0]![0] - l), across(b, -reach[0]![1] - l), across(b, reach[1]![1] + r), across(a, reach[1]![0] + r)];
      const [cx, cz] = [patch.reduce((n, c) => n + c[0], 0) / 4, patch.reduce((n, c) => n + c[1], 0) / 4];
      const covered = { x: cx, z: cz, r: Math.max(...patch.map((c) => Math.hypot(c[0] - cx, c[1] - cz))), patch };
      patches.add(covered);
      if (s.bed !== 'street') bare.add(covered);
    }
  }
  // what lies outside the tile belongs to the next one
  const outside = new Grid<{ x: number; z: number; r: number; patch: Patch }>(1e4);
  if (area) {
    const [x0, z0, x1, z1, w] = [area.x0, area.z0, area.x0 + area.size, area.z0 + area.size, 100];
    for (const [a, b, c, d] of [[x0 - w, z0 - w, x0, z1 + w], [x1, z0 - w, x1 + w, z1 + w], [x0, z0 - w, x1, z0], [x0, z1, x1, z1 + w]] as const) {
      outside.add({ x: (a + c) / 2, z: (b + d) / 2, r: Math.hypot(c - a, d - b) / 2, patch: [[a, b], [c, b], [c, d], [a, d]] });
    }
  }
  const within = function* (m: Mesh, kind: string): Steps<void> {
    const made: Surface[] = [];
    m.to(made, kind);
    for (const { geometry } of made) for (const g of area ? yield* without(geometry, outside) : [geometry]) {
      if (!g.index!.count) continue;
      out.push({ kind, geometry: g });
      if (/^(ballast|verge_)/.test(kind)) continue;
      const P = g.getAttribute('position');
      for (let k = 0; k < P.count; k++) {
        const [x, y, z] = [P.getX(k), P.getY(k), P.getZ(k)];
        if (inwards(x, z) >= RETURN[1]) continue;
        // kerbs and rows of stones stand over the surface: they go as far as it does
        const own = /^(kerb|track_sill)$/.test(kind) ? even(x, z, (o) => !soft(o)) : y;
        if (own !== null) P.setY(k, y + settled(x, z, own) - own);
      }
    }
  };
  const stony: THREE.BufferGeometry[] = [];
  for (const [kind, m] of laid) {
    const before = out.length;
    yield* within(m, kind);
    if (kind === 'ballast') stony.push(...out.slice(before).map((s) => s.geometry));
  }
  yield* within(rows, 'track_sill');
  yield* within(kerbs, 'kerb');
  yield;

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
  /** The next tile smooths its bed on its own and may come out a finger's breadth higher: the ends of the rails stay on top of it. */
  const atEdge = (x: number, z: number): number => {
    if (!area) return 0;
    const inside = Math.min(x - area.x0, area.x0 + area.size - x, z - area.z0, area.z0 + area.size - z);
    return 0.014 * (1 - smooth(0.2, 1.7, inside));
  };
  const lay = (x: number, z: number): Lay => {
    const s = nearest(x, z);
    const y = s?.y ?? groundAt(x, z) ?? 0;
    if (s?.own) return { y: ((h) => (soft(s) ? h : settled(x, z, h)))(even(x, z, (o) => o.bed !== 'ballast') ?? y) + (s.bed === 'grass' ? 0.004 : 0) + atEdge(x, z), soil: s.bed === 'grass' };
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
    yield* looseEdge(stony, out, (x, z) => isBorder(x, z) || nearest(x, z)?.bed !== 'ballast' || ends.some((c) => Math.hypot(c.x - x, c.z - z) < 1.8));
    yield;
  }
  const points = pointsOf(lines.filter((l) => l.class !== 'rail'));
  railwayPoints(points.filter((p) => nearest(...p.at)?.bed === 'ballast'), TRAMWAY, even, track, out, near);
  streetPoints(points.filter((p) => ['street', 'sett'].includes(nearest(...p.at)?.bed ?? '')), (x, z) => lay(x, z).y, out);

  // an edging of stone where one bed ends and another begins
  const sill = new Mesh();
  for (const { a, b } of pieces) {
    if (a.bed === b.bed) continue;
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    const y = ((level.get(a) ?? a.y) + (level.get(b) ?? b.y)) / 2;
    const green = a.bed === 'grass' ? a : b.bed === 'grass' ? b : null;
    const field = a.bed === 'sett' ? a : b;
    const [l, r] = green ? green.room : soft(a) || soft(b) ? [OWN + 0.5, OWN + 0.5] : field.wide;
    const mid = (r - l) / 2;
    sill.box([x + a.n[0] * mid, z + a.n[1] * mid], a.n, (l + r) / 2, 0.075, y - 0.1, y + (soft(a) || soft(b) ? 0.01 : 0.004));
  }
  sill.to(out, 'track_sill');
  const floor: Floor = (x, z) => {
    const s = nearest(x, z);
    if (!s?.own) return null;
    const t = (x - s.x) * s.n[0] + (z - s.z) * s.n[1];
    const w = soft(s) ? 2.4 : s.wide[t < 0 ? 0 : 1] + 0.3;
    const y = even(x, z, () => true) ?? s.y;
    return { y: (soft(s) ? y : settled(x, z, y)) - 0.05, part: 1 - smooth(w, w + 1.4, Math.abs(t)) };
  };
  return { grass: all.filter((s) => s.bed === 'grass'), floor, patches, bare };
}
