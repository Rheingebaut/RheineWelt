// The railway: the bare strips of the file (rails, sleepers as flat plates, ballast that follows every bump of the
// ground) become a track. Its place stays; heights are evened along it, because the ground has bumps no train would survive.
import type * as THREE from 'three';
import { COARSE, HALF, looseEdge, nearby, RAILWAY, rails, sleeper, sleepers, type Sleeper } from './ballast';
import { grooved, type Lay } from './grooved';
import { divided, edgesOf, pointsOf, sided, type Along, type Line, type NearTrack } from './lines';
import { Grid, smooth, topOf, type Floor, type Near, type P2, type Steps, type Surface, type Top } from './mesh';
import { railwayPoints } from './points';

/** Height of a flat sleeper over the ground's line in the file. */
const PLATE_UP = 0.055;

/** The sleepers of the file: two triangles each, which share the long diagonal. */
export function* readSleepers(parts: readonly THREE.BufferGeometry[]): Steps<Sleeper[]> {
  const seen = new Map<string, Sleeper>();
  for (const g of parts) {
    const [P, I] = [g.getAttribute('position'), g.index!];
    for (let k = 0; k + 2 < I.count; k += 3) {
      if (k % 3000 === 2997) yield;
      const v = [I.getX(k), I.getX(k + 1), I.getX(k + 2)] as const;
      const sides = ([[0, 1], [1, 2], [2, 0]] as const).map(([a, b]) => ({ a: v[a], b: v[b], long: Math.hypot(P.getX(v[a]) - P.getX(v[b]), P.getZ(v[a]) - P.getZ(v[b])) })).sort((a, b) => b.long - a.long);
      const [far, side, short] = sides as [(typeof sides)[0], (typeof sides)[0], (typeof sides)[0]];
      if (Math.abs(side.long - 2 * HALF) > 0.05 || Math.abs(short.long - 0.26) > 0.05) continue; // cut by an opening
      const [x, z] = [(P.getX(far.a) + P.getX(far.b)) / 2, (P.getZ(far.a) + P.getZ(far.b)) / 2];
      const [dx, dz] = [-(P.getZ(side.b) - P.getZ(side.a)) / side.long, (P.getX(side.b) - P.getX(side.a)) / side.long];
      const key = `${x.toFixed(1)},${z.toFixed(1)},${(Math.abs(dx) * 20).toFixed(0)}`;
      if (!seen.has(key)) seen.set(key, sleeper(x, z, (P.getY(far.a) + P.getY(far.b)) / 2 - PLATE_UP, dx, dz));
    }
  }
  return [...seen.values()];
}

/** The ground's line of the tracks, evened over some metres along each: written into the sleepers; null = no track near. */
export function* evened(all: readonly Sleeper[]): Steps<(x: number, z: number) => { y: number; away: number; s: Sleeper } | null> {
  const grid = new Grid(4.5, all);
  const flat: number[] = [];
  for (const [i, s] of all.entries()) {
    if (i % 100 === 99) yield;
    let [w, wu, wy, wuu, wuy] = [0, 0, 0, 0, 0];
    for (const way of [-1, 0, 1]) {
      grid.each(s.x + s.dx * 9 * way, s.z + s.dz * 9 * way, (o) => {
        const [ex, ez] = [o.x - s.x, o.z - s.z];
        const [u, v] = [ex * s.dx + ez * s.dz, ex * s.dz - ez * s.dx];
        if (Math.abs(u) > 11 || Math.abs(v) > 2.6 || Math.abs(u - way * 9) > 4.5) return;
        const k = Math.exp(-(u * u) / 32 - (v * v) / 2);
        w += k;
        wu += k * u;
        wy += k * o.y;
        wuu += k * u * u;
        wuy += k * u * o.y;
      });
    }
    // a straight line through the neighbours: at the end of a tile there are some on one side only
    const spread = w * wuu - wu * wu;
    flat.push(spread > w * w * 0.5 ? (wy * wuu - wu * wuy) / spread : wy / w);
  }
  all.forEach((s, i) => (s.y = flat[i]!));
  return (x, z) => {
    const s = grid.nearest(x, z, 6);
    if (!s) return null;
    const [ex, ez] = [x - s.x, z - s.z];
    const u = ex * s.dx + ez * s.dz;
    // straight between two sleepers
    const way = u < 0 ? -1 : 1;
    const o = Math.abs(u) < 0.02 ? null : grid.nearest(s.x + s.dx * 0.6 * way, s.z + s.dz * 0.6 * way, 0.25, (q) => q !== s);
    const f = o ? Math.min(1, Math.abs(u) / 0.6) : 0;
    return { y: o ? s.y + (o.y - s.y) * f : s.y, away: Math.max(Math.abs(ex * s.dz - ez * s.dx), Math.abs(u) - 0.6), s };
  };
}

/** Where two tracks share the ground, one long sleeper of wood carries both: the later one's is left out. */
export function* shared(all: readonly Sleeper[]): Steps<Sleeper[]> {
  const order = new Map(all.map((s, i) => [s, i]));
  const grid = new Grid(3, all);
  const gone = new Set<Sleeper>();
  for (const [i, s] of all.entries()) {
    if (i % 400 === 399) yield;
    if (gone.has(s)) continue;
    grid.each(s.x, s.z, (o) => {
      if (o === s || gone.has(o) || order.get(o)! < order.get(s)!) return;
      const [ex, ez] = [o.x - s.x, o.z - s.z];
      const [u, v] = [ex * s.dx + ez * s.dz, ex * s.dz - ez * s.dx];
      if (Math.abs(u) > 0.31 || Math.abs(v) > 2 * HALF + 0.05 || Math.abs(o.dx * s.dx + o.dz * s.dz) < 0.9) return;
      gone.add(o);
      s.lo = Math.min(s.lo, v - HALF);
      s.hi = Math.max(s.hi, v + HALF);
      s.wood = true;
    });
  }
  return all.filter((s) => !gone.has(s));
}

const STREET = /^(road|pave|path|drive|gutter)/;
/** Metres over which a track sinks from its own height to the street it crosses. */
const RAMP = 6;

export function* railway(items: readonly Surface[], out: Surface[], near: Near[], lines: readonly Line[], track: NearTrack, isBorder: (x: number, z: number) => boolean): Steps<Floor> {
  const of = (kind: string): THREE.BufferGeometry[] => items.filter((i) => i.kind === kind).map((i) => i.geometry);
  const plates = yield* readSleepers(of('sleeper'));
  yield;
  const even = yield* evened(plates);
  yield;
  // sidings lie on wood and are hardly run on
  for (const [i, s] of plates.entries()) {
    if (i % 500 === 499) yield;
    s.wood = !!track(s.x, s.z)?.line.service;
  }
  yield;

  // where a street crosses, the rails lie level in it
  const top = yield* topOf(items.filter((i) => STREET.test(i.kind) && !i.kind.endsWith('_edge')), plates.map((s): P2 => [s.x, s.z]), 1);
  yield;
  const inStreet: { x: number; z: number; y: number; s: Sleeper }[] = [];
  for (const [i, s] of plates.entries()) {
    if (i % 500 === 499) yield;
    const t = [0, -0.75, 0.75].map((u) => top(s.x + s.dz * u, s.z - s.dx * u)).find((v): v is Top => !!v && Math.abs(v.y - s.y) < 0.35);
    if (t) inStreet.push({ x: s.x, z: s.z, y: t.y, s });
  }
  // the strip of grass along that street goes on over the track: there the rails lie in the soil
  const green = yield* topOf(items.filter((i) => /^(verge|bank|kerb)/.test(i.kind) && !i.kind.endsWith('_edge')), plates.map((s): P2 => [s.x, s.z]), 1);
  const roads = new Grid(5, inStreet);
  const known = new Set(inStreet.map((c) => c.s));
  const inGrass = inStreet.length ? plates.flatMap((s) => {
    if (known.has(s)) return [];
    const t = green(s.x, s.z);
    return t && Math.abs(t.y - s.y) < 0.35 && roads.nearest(s.x, s.z, 5) ? [{ x: s.x, z: s.z, y: t.y, s }] : [];
  }) : [];
  inStreet.push(...inGrass);
  yield;
  const covered = new Set(inStreet.map((c) => c.s));
  const crossings = new Grid(RAMP + 1, inStreet);
  /** How far below its own height the track lies at a point; 0 = no street near. */
  const dip = (x: number, z: number, base: number, wide = 1.3): { by: number; in: boolean } => {
    if (!inStreet.length) return { by: 0, in: false };
    const c = crossings.nearest(x, z, RAMP, (o) => Math.abs((x - o.x) * o.s.dz - (z - o.z) * o.s.dx) < wide);
    if (!c) return { by: 0, in: false };
    const d = Math.abs((x - c.x) * c.s.dx + (z - c.z) * c.s.dz);
    return { by: (base + RAILWAY.head - c.y - 0.012) * smooth(RAMP, 0.6, d), in: d < 0.5 };
  };
  for (const s of plates) s.dip = dip(s.x, s.z, s.y).by;
  const open = yield* shared(plates.filter((s) => !covered.has(s)));
  yield;
  yield* sleepers(open, RAILWAY, out);
  yield;
  nearby(open, RAILWAY, near);
  yield;

  const read = yield* edgesOf(of('rail'), 0.17, 0.238);
  if (!read.length) for (const i of items) if (i.kind === 'rail') out.push(i); // of another make: they stay
  const edges = divided(read, (e) => (inStreet.length && crossings.nearest((e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, RAMP + 1) ? 0.75 : 5));
  yield;
  const lines_ = new Map((yield* sided(edges, track, 0.034)).map((s) => [s.e, s]));
  const base = (x: number, z: number, e: Along): number => {
    const y = even(x, z)?.y ?? e.ya - RAILWAY.head;
    return y - dip(x, z, y).by;
  };
  const inPaving: Along[] = [];
  const standing: Along[] = [];
  for (const e of edges) (inStreet.length && dip((e.a[0] + e.b[0]) / 2 + e.nx * 0.034, (e.a[1] + e.b[1]) / 2 + e.nz * 0.034, 0).in ? inPaving : standing).push(e);
  yield* rails(standing, 0.034, RAILWAY, base, (e) => (lines_.get(e)?.line.service ? 0.5 : 1), out);
  yield;
  if (inPaving.length) {
    const lay = (x: number, z: number): Lay => {
      const street = top(x, z);
      return { y: (street ?? green(x, z) ?? crossings.nearest(x, z, 3))!.y - 0.002, soil: !street };
    };
    yield* grooved(inPaving.flatMap((e) => (lines_.has(e) ? [{ ...lines_.get(e)!, half: 0.034 }] : [])), lay, out);
  }
  railwayPoints(pointsOf(lines.filter((l) => l.class === 'rail')), RAILWAY, (x, z) => (covered.size && crossings.nearest(x, z, 3) ? null : (even(x, z)?.y ?? null)), track, out, near);
  yield;

  // the wide surface: level with the track as far as its shoulders reach, then as the ground has it
  const wide = of('ballast');
  for (const g of wide) {
    const P = g.getAttribute('position');
    for (let i = 0; i < P.count; i++) {
      if (i % 2000 === 1999) yield;
      const h = even(P.getX(i), P.getZ(i));
      if (!h) continue;
      const own = smooth(2.7, 5, h.away);
      P.setY(i, (h.y - dip(P.getX(i), P.getZ(i), h.y, 4).by * 0.8 + COARSE) * (1 - own) + P.getY(i) * own);
    }
    out.push({ geometry: g, kind: 'ballast' });
    yield;
  }
  yield* looseEdge(wide, out, (x, z) => isBorder(x, z) || crossings.nearest(x, z, 4) !== null);
  return (x, z) => {
    const h = even(x, z);
    return h && h.away < 5 ? { y: h.y - dip(x, z, h.y, 4).by - 0.06, part: 1 - smooth(3.2, 5, h.away) } : null;
  };
}
