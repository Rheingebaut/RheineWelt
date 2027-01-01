// Paint that the baked streets lack: cycle lanes along the kerb, with their bicycles, and the marking on the carriageway at some bus
// stops. WHICH street has a lane on which side is worked out beforehand from the open map (tools/traffic/cycle_lanes.py, the
// region's content/traffic/cycle-lanes.json), which stops are marked is a list (stop-marks.json); here the paint is laid on the
// built street, measured from its real edge.
import type * as THREE from 'three';
import type { RoadLine } from '../../core/types';
import { ABOVE, Sheet, isRoad, type Surface } from '../lane-arrows';
import { geometryOf } from '../meshes';
import type { Stand } from '../stops';

export interface PaintData {
  /** Number of the street -> its left and right side: `e` a lane of its own, `a` advisory, `-` none; a capital: rides the way the street is drawn. */
  ways: Record<string, string>;
  /** Numbers of the stops with a marking. */
  stops: readonly string[];
}
type Rest = () => Promise<void> | undefined;
type Two = readonly [number, number];

/** Metres. Width of a lane with its line, and of the line; dash and gap of an advisory lane, and of any lane across the mouth of a side street. */
const WIDE = 1.5;
const LINE = { e: 0.25, a: 0.12 } as const;
const DASH = { a: [1, 1], mouth: [0.5, 0.2] } as const;
/** Parked cars between the lane and the kerb. */
const PARKED = 2;
/** What is left for cars in their direction must be as wide, else the built street is too narrow for the lane. */
const ROOM = { two: 1.4, one: 2.4 } as const;
/** The built edge may lie so far from where the map has it; farther, it is the mouth of a side street. */
const EDGE = 1.3;
/** Streets are baked without the width of the lane. With one on one side only the middle line makes room for it, but not so much that oncoming cars, which keep to the middle of the map's street, drive over it. Reached over RAMP. */
const AWAY = 0.6;
const RAMP = 12;
/** A painted line so near the middle of the street is its middle line. */
const MIDDLE = 0.6;
/** With advisory lanes on both sides there is no middle line unless so much is left between them. */
const CORE = 5.5;
const STEP = 1;
/** Each street is measured by itself: where the lane goes on in the next one, both lead over these metres to the same place. */
const MEET = 10;
/** A bicycle behind the beginning of a lane and every so many metres; its size. */
const BIKE = { first: 3, every: 50, least: 8, half: 0.5, long: 1.6 } as const;
/** The marking at a stop, one tooth at the front of the bus: a bar across, and a line back to the edge. From the kerb line to its near and far end, how far it runs back, width of the line. */
const TOOTH = { near: 0.35, far: 2.3, back: 2.1, wide: 0.12 } as const;
const RANK = ['service', 'living_street', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'];
const rank = (c: string): number => RANK.indexOf(c.replace('_link', ''));

interface Spot {
  x: number;
  z: number;
  /** Direction of the street as drawn; its right is (−dz, dx). */
  dx: number;
  dz: number;
  s: number;
}
interface Way {
  road: RoadLine;
  sides: string;
  spots: Spot[];
  long: number;
  /** How far the middle line goes to the right (negative: left); 0 = stays. */
  away: number;
  /** Ramps at the beginning and at the end: not where the next street goes on in the same way. */
  ramp: [boolean, boolean];
  /** Its middle line goes altogether. */
  bare: boolean;
}

function spotsOf(line: readonly number[]): { spots: Spot[]; long: number } {
  const spots: Spot[] = [];
  let whole = 0;
  for (let i = 0; i + 3 < line.length; i += 2) whole += Math.hypot(line[i + 2]! - line[i]!, line[i + 3]! - line[i + 1]!);
  // the last one at the very end, where the next street begins
  const step = whole / Math.max(1, Math.round(whole / STEP)) || STEP;
  let from = 0;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, az] = [line[i]!, line[i + 1]!];
    const l = Math.hypot(line[i + 2]! - ax, line[i + 3]! - az);
    if (l < 1e-6) continue;
    const [dx, dz] = [(line[i + 2]! - ax) / l, (line[i + 3]! - az) / l];
    for (let s = spots.length * step; s <= from + l + 1e-6; s = spots.length * step) spots.push({ x: ax + dx * (s - from), z: az + dz * (s - from), dx, dz, s });
    from += l;
  }
  // directions change over a few metres, as the built street does
  const turned = spots.map((_, i) => {
    let [x, z] = [0, 0];
    for (let k = Math.max(0, i - 3); k <= Math.min(spots.length - 1, i + 3); k++) [x, z] = [x + spots[k]!.dx, z + spots[k]!.dz];
    const l = Math.hypot(x, z) || 1;
    return [x / l, z / l] as const;
  });
  spots.forEach((p, i) => ([p.dx, p.dz] = turned[i]!));
  return { spots, long: from };
}

/** Where the line of a lane runs, metres to the right of the middle, and what it is there. */
interface Course {
  w: Way;
  side: -1 | 1;
  kind: 'e' | 'a';
  against: boolean;
  state: { o: number; as: 'lane' | 'mouth' | null }[];
}

/** Lanes that go on in another street of the list meet there. */
function meet(all: readonly Course[]): void {
  type End = { c: Course; last: boolean; out: number };
  const ends: End[] = all.flatMap((c) => [false, true].flatMap((last) => {
    const { o, as } = c.state[last ? c.state.length - 1 : 0]!;
    return as ? [{ c, last, out: c.side * o }] : [];
  }));
  ends.forEach((a, i) => {
    const pa = a.c.w.spots[a.last ? a.c.w.spots.length - 1 : 0]!;
    const b = ends.find((e, k) => {
      const p = e.c.w.spots[e.last ? e.c.w.spots.length - 1 : 0]!;
      // the same kerb: on the same side if both are drawn the same way, else on the other
      return k !== i && e.c.w !== a.c.w && Math.hypot(p.x - pa.x, p.z - pa.z) < 0.3 && Math.abs(p.dx * pa.dx + p.dz * pa.dz) > 0.8 && (e.last === a.last) === (e.c.side !== a.c.side);
    });
    if (!b) return;
    const by = (b.out - a.out) / 2;
    const n = a.c.w.spots.length;
    a.c.state.forEach((q, k) => {
      const far = (a.last ? a.c.w.long - a.c.w.spots[k]!.s : a.c.w.spots[k]!.s) / Math.min(MEET, a.c.w.long / 2);
      if (far < 1 && n > 1) q.o += a.c.side * by * (1 - far);
    });
  });
}

const off = (p: Spot, o: number): [number, number] => [p.x - p.dz * o, p.z + p.dx * o];
/** Metres from a point to a line. */
function apart(line: readonly number[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [dx, dz] = [line[i + 2]! - line[i]!, line[i + 3]! - line[i + 1]!];
    const t = Math.min(1, Math.max(0, ((x - line[i]!) * dx + (z - line[i + 1]!) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - line[i]! - dx * t, z - line[i + 1]! - dz * t));
  }
  return best;
}

export class RoadPaint {
  private ways: Way[] = [];

  /** `tile`: where the streets of this square end at its edge, they go on in the next. */
  constructor(private roads: readonly RoadLine[], private data: PaintData, tile: { x0: number; z0: number; size: number }) {
    const own = roads.filter((r) => data.ways[r.id] && !r.tunnel && r.line.length >= 4);
    const sided = (r: RoadLine): number => {
      const s = data.ways[r.id]!;
      return (s[0] === '-' ? 0 : -1) + (s[1] === '-' ? 0 : 1);
    };
    const ends = own.map((r) => [[r.line[0]!, r.line[1]!], [r.line.at(-2)!, r.line.at(-1)!]] as const);
    const goesOn = (i: number, e: 0 | 1): boolean => {
      const [x, z] = ends[i]![e];
      if ([x - tile.x0, z - tile.z0].some((v) => v < 0.1 || v > tile.size - 0.1)) return true;
      // drawn the other way round, the next one has its lane on the other side
      return own.some((o, k) => k !== i && ([0, 1] as const).some((f) => Math.hypot(ends[k]![f][0] - x, ends[k]![f][1] - z) < 0.1 && sided(o) * (f === e ? -1 : 1) === sided(own[i]!)));
    };
    own.forEach((road, i) => {
      const sides = data.ways[road.id]!;
      const two = !road.oneway && !road.onewayReversed;
      const lanes = (road as { lanes?: number }).lanes ?? 2;
      this.ways.push({
        road, sides, ...spotsOf(road.line), away: two && lanes === 2 ? -sided(road) * AWAY : 0, ramp: [!goesOn(i, 0), !goesOn(i, 1)],
        bare: two && sides === 'aa' && road.width - 2 * WIDE < CORE,
      });
    });
  }

  /** Moves the middle lines of the baked paint aside, or takes them out, in place. */
  async clear(lines: THREE.BufferGeometry, rest: Rest = () => undefined): Promise<void> {
    const cells = new Map<string, { w: Way; p: Spot }[]>();
    for (const w of this.ways) {
      if (!w.away && !w.bare) continue;
      for (const p of w.spots) {
        const key = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`;
        const list = cells.get(key);
        if (list) list.push({ w, p });
        else cells.set(key, [{ w, p }]);
      }
    }
    if (!cells.size) return;
    const [P, I] = [lines.getAttribute('position'), lines.index!];
    const gone = new Uint8Array(P.count);
    for (let v = 0; v < P.count; v++) {
      if (v % 500 === 499) await rest();
      const [x, z] = [P.getX(v), P.getZ(v)];
      let best: { w: Way; p: Spot } | null = null;
      let far = STEP * STEP;
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          for (const e of cells.get(`${Math.floor(x / 4) + i},${Math.floor(z / 4) + j}`) ?? []) {
            const d = (e.p.x - x) ** 2 + (e.p.z - z) ** 2;
            if (d < far) [best, far] = [e, d];
          }
        }
      }
      if (!best) continue;
      const { w, p } = best as { w: Way; p: Spot };
      if (Math.abs((x - p.x) * -p.dz + (z - p.z) * p.dx) > MIDDLE) continue;
      if (w.bare) gone[v] = 1;
      else {
        const f = Math.min(1, w.ramp[0] ? p.s / RAMP : 1, w.ramp[1] ? (w.long - p.s) / RAMP : 1);
        P.setXYZ(v, x - p.dz * w.away * f, P.getY(v), z + p.dx * w.away * f);
      }
    }
    P.needsUpdate = true;
    if (!gone.includes(1)) return;
    const keep: number[] = [];
    for (let k = 0; k < I.count; k += 3) if (![0, 1, 2].every((c) => gone[I.getX(k + c)])) keep.push(I.getX(k), I.getX(k + 1), I.getX(k + 2));
    lines.setIndex(keep);
  }

  /** The new paint. `surfaces`: everything in the square's roads.glb; `stands`: its bus stops. */
  async lay(surfaces: readonly Surface[], stands: readonly Stand[], rest: Rest = () => undefined): Promise<Surface[]> {
    const marked = stands.filter((s) => this.data.stops.includes(s.id));
    if (!this.ways.length && !marked.length) return [];
    const near: [number, number][] = marked.map((s) => s.line.at(-1)!);
    for (const w of this.ways) w.spots.forEach((p, i) => i % 8 === 0 && near.push([p.x, p.z]));
    const road = new Sheet(near, 12);
    for (const s of surfaces) if (isRoad(s.kind)) await road.add(s.geometry, rest);
    const [area, bikes] = [new Paint(road), new Paint(road)];
    for (const s of marked) {
      const [[x, z], [ox, oz]] = [s.line.at(-1)!, s.out.at(-1)!];
      const [px, pz] = s.line.at(-2)!;
      const l = Math.hypot(x - px, z - pz) || 1;
      const [dx, dz] = [(x - px) / l, (z - pz) / l];
      const at = (d: number, back: number): Two => [x - ox * d - dx * back, z - oz * d - dz * back];
      area.stroke(at(TOOTH.near, 0), at(TOOTH.far, 0), TOOTH.wide);
      area.stroke(at(TOOTH.far, 0), at(TOOTH.near, TOOTH.back), TOOTH.wide);
    }
    const courses: Course[] = [];
    for (const w of this.ways) {
      for (const side of [-1, 1] as const) {
        await rest();
        const letter = w.sides[side < 0 ? 0 : 1]!;
        if (letter !== '-') courses.push({ w, side, kind: letter.toLowerCase() as 'e' | 'a', against: side < 0 && letter === letter.toLowerCase(), state: this.course(w, side, stands, road) });
      }
    }
    meet(courses);
    for (const c of courses) {
      await rest();
      this.lane(c, area, bikes);
    }
    return [...area.as('mark_area'), ...bikes.as('mark_bicycle')];
  }

  private course(w: Way, side: -1 | 1, stands: readonly Stand[], road: Sheet): Course['state'] {
    const half = w.road.width / 2;
    const parked = (w.road as { parking?: Record<string, string> }).parking;
    const cars = (parked?.[side < 0 ? 'left' : 'right'] ?? parked?.both) === 'lane' ? PARKED : 0;
    const two = !w.road.oneway && !w.road.onewayReversed;
    const built = w.spots.map((p): number | null => {
      let e = 0;
      while (e < half + EDGE + 0.2 && road.at(...off(p, side * (e + 0.2))) !== null) e += 0.2;
      return Math.abs(e - half) < EDGE ? e : null;
    });
    // the edge runs straight past a gully or a dropped kerb, and without the steps of the measuring
    const around = (list: readonly (number | null)[], i: number): number[] => list.slice(Math.max(0, i - 4), i + 5).filter((e) => e !== null).sort((a, b) => a - b);
    const typical = built.map((_, i) => {
      const some = around(built, i);
      return some.length > 2 ? some[some.length >> 1]! : null;
    });
    const edge = typical.map((e, i) => (e === null ? null : around(typical, i).reduce((sum, v, _, all) => sum + v / all.length, 0)));
    const others = this.roads.filter((r) => r.id !== w.road.id && rank(r.class) > 0 && !r.tunnel && r.name !== w.road.name);
    let last = half;
    return w.spots.map((p, i) => {
      const e = edge[i] ?? last;
      last = e;
      const o = side * (e - cars - WIDE);
      const mid = off(p, side * (e - cars - WIDE / 2));
      if (Math.abs(o) + (two ? 0 : half) < (two ? ROOM.two : ROOM.one)) return { o, as: null };
      // it ends where the bus stands
      if (stands.some((s) => s.line.some(([x, z]) => Math.hypot(x - mid[0], z - mid[1]) < 1.8))) return { o, as: null };
      // a street that joins from the other side does not cross the lane
      const beyond = ({ line }: RoadLine): boolean => line.some((x, k) => k % 2 === 0 && side * ((x - p.x) * -p.dz + (line[k + 1]! - p.z) * p.dx) > half + 1);
      const across = others.filter((r) => apart(r.line, ...mid) < r.width / 2 && beyond(r));
      if (across.some((r) => rank(r.class) >= rank(w.road.class))) return { o, as: null };
      return { o, as: across.length || built[i] === null ? 'mouth' : 'lane' };
    });
  }

  private lane({ w, side, kind, against, state }: Course, area: Paint, bikes: Paint): void {
    for (let i = 0; i < w.spots.length;) {
      const as = state[i]!.as;
      let n = i;
      while (n + 1 < w.spots.length && state[n + 1]!.as === as) n++;
      if (as && n > i) {
        const [dash, gap] = as === 'mouth' ? DASH.mouth : kind === 'a' ? DASH.a : [1, 0];
        const [from, to] = [w.spots[i]!.s, w.spots[n]!.s];
        const step = w.long / (w.spots.length - 1);
        const at = (s: number): [number, number] => {
          const k = Math.min(n - 1, Math.max(i, Math.floor(s / step)));
          const f = s / step - k;
          const [a, b] = [off(w.spots[k]!, state[k]!.o), off(w.spots[k + 1]!, state[k + 1]!.o)];
          return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        };
        // dashes are counted from the beginning of the street, so that they keep their step
        if (gap) for (let s = Math.ceil(from / (dash + gap)) * (dash + gap); s + dash <= to + 1e-6; s += dash + gap) area.stroke(at(s), at(s + dash), LINE[kind]);
        else for (let k = i; k < n; k++) area.stroke(at(w.spots[k]!.s), at(w.spots[k + 1]!.s), LINE[kind], 0.03);
        if (as === 'lane' && to - from > BIKE.least) {
          for (let s = BIKE.first; s < to - from - 2; s += BIKE.every) {
            const k = Math.round((against ? to - s : from + s) / step);
            const p = w.spots[k]!;
            bikes.symbol(off(p, state[k]!.o + side * (WIDE / 2)), against ? [-p.dx, -p.dz] : [p.dx, p.dz]);
          }
        }
      }
      i = n + 1;
    }
  }
}

/** Triangles that lie on the carriageway. */
class Paint {
  private s = { position: [] as number[], normal: [] as number[], uv: [] as number[], uv1: [] as number[], index: [] as number[] };
  constructor(private road: Sheet) {}

  /** Four corners: left and right behind, left and right in front. Left out where one of them is not on the road. */
  private quad(corners: readonly (readonly [number, number, number, number])[], worn: number): void {
    const heights = corners.map(([x, z]) => this.road.at(x, z));
    if (heights.includes(null)) return;
    const { position, normal, uv, uv1, index } = this.s;
    const n = position.length / 3;
    corners.forEach(([x, z, u, v], i) => {
      position.push(x, heights[i]! + ABOVE, z);
      normal.push(0, 1, 0);
      uv.push(u, v);
      uv1.push(0, worn);
    });
    index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }

  /** A straight piece of line, in steps that follow the road up and down; `over`: so much longer at both ends. */
  stroke([ax, az]: Two, [bx, bz]: Two, wide: number, over = 0): void {
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 0.05) return;
    const [dx, dz] = [(bx - ax) / l, (bz - az) / l];
    const n = Math.ceil(l / 0.5);
    const worn = 0.8 + 0.15 * Math.abs(Math.sin(ax * 12.9898 + az * 78.233)); // no two alike
    const at = (k: number, r: number): readonly [number, number, number, number] => {
      const a = k === 0 ? -over : k === n ? l + over : (l * k) / n;
      const [x, z] = [ax + dx * a - dz * r, az + dz * a + dx * r];
      return [x, z, x, z];
    };
    for (let k = 0; k < n; k++) this.quad([at(k, -wide / 2), at(k, wide / 2), at(k + 1, -wide / 2), at(k + 1, wide / 2)], worn);
  }

  /** A bicycle, upright for who rides along `go`. */
  symbol([x, z]: Two, [dx, dz]: Two): void {
    const n = 3;
    const at = (k: number, r: number): readonly [number, number, number, number] => {
      const a = (k / n - 0.5) * BIKE.long;
      return [x + dx * a - dz * r, z + dz * a + dx * r, r / (2 * BIKE.half) + 0.5, k / n];
    };
    for (let k = 0; k < n; k++) this.quad([at(k, -BIKE.half), at(k, BIKE.half), at(k + 1, -BIKE.half), at(k + 1, BIKE.half)], 0.9);
  }

  as(kind: string): Surface[] {
    const { position, normal, uv, uv1, index } = this.s;
    return index.length ? [{ kind, geometry: geometryOf({ position: [position, 3], normal: [normal, 3], uv: [uv, 2], uv1: [uv1, 2] }, index) }] : [];
  }
}

/** The region's lists, fetched with the first streets; null if the region has none. */
export async function loadRoadPaint(): Promise<PaintData | null> {
  const files = import.meta.glob(['@region/content/traffic/cycle-lanes.json', '@region/content/traffic/stop-marks.json'], { import: 'default' });
  const all = await Promise.all(Object.values(files).map((load) => load() as Promise<Partial<PaintData>>));
  return all.length ? Object.assign({ ways: {}, stops: [] }, ...all) : null;
}
