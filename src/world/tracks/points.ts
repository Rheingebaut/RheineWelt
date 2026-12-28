// What makes points read as points, beyond two tracks that part: chairs under the blades, the rods that move them, the
// motor beside them, the frog with its gaps for the wheels and the check rails opposite. The rails are the file's own.
import type { Form } from './ballast';
import { along, RAIL_AT, type NearTrack, type Points } from './lines';
import { Mesh, type Near, type P2, type Surface } from './mesh';

interface Frame {
  /** Middle of the first and of the second way, `s` metres from the tip of the blades, and the way on there. */
  a: P2;
  b: P2;
  da: P2;
  db: P2;
  /** Between the two middles. */
  gap: number;
}
const at = (p: Points, s: number): Frame => {
  const [a, b] = [along(p.ways[0], s), along(p.ways[1], s)];
  const way = (w: readonly P2[], from: P2): P2 => {
    const to = along(w, s + 0.5);
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
  };
  return { a, b, da: way(p.ways[0], a), db: way(p.ways[1], b), gap: Math.hypot(a[0] - b[0], a[1] - b[1]) };
};
/** Metres from the tip to where the ways are `wide` apart; null = they end before. */
export function apart(p: Points, wide: number): number | null {
  const long = Math.min(...p.ways.map((w) => w.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - w[i - 1]![0], q[1] - w[i - 1]![1]) : 0), 0)));
  for (let s = 0.25; s <= long; s += 0.25) if (at(p, s).gap >= wide) return s;
  return null;
}
const beside = ([x, z]: P2, [dx, dz]: P2, u: number): P2 => [x + dz * u, z - dx * u];
/** On which side of the first way the second one leaves: 1 or −1, in the sense of `beside`. */
const sideOf = (f: Frame): number => Math.sign((f.b[0] - f.a[0]) * f.da[1] - (f.b[1] - f.a[1]) * f.da[0]) || 1;

export function railwayPoints(all: readonly Points[], form: Form, base: (x: number, z: number) => number | null, track: NearTrack, out: Surface[], near: Near[]): void {
  const box = new Mesh();
  for (const p of all) {
    const [steel, dark] = [new Mesh(), new Mesh()];
    const y0 = base(...p.at);
    const frog = apart(p, 2 * RAIL_AT);
    const heel = apart(p, 0.16);
    if (y0 === null || frog === null || heel === null) continue;
    const side = sideOf(at(p, frog));

    // chairs: the blades slide on them, so they are worn bright inside the rail
    for (let s = 0.3; s < Math.min(heel + 3, frog - 1.5); s += 0.6) {
      const f = at(p, s);
      const y = base(...f.a);
      if (y === null) continue;
      steel.box(beside(f.a, f.da, side * -(RAIL_AT - 0.1)), f.da, 0.08, 0.13, y + form.sleeper, y + form.sleeper + 0.02, 0, 0.35);
      steel.box(beside(f.b, f.db, side * (RAIL_AT - 0.1)), f.db, 0.08, 0.13, y + form.sleeper, y + form.sleeper + 0.02, 0, 0.35);
    }
    // rods between the blades, the first one goes on to the motor
    const first = at(p, 0.55);
    for (const s of [0.55, 2.4]) if (s < frog - 2) steel.box(at(p, s).a, at(p, s).da, 0.025, RAIL_AT - 0.05, y0 + form.sleeper + 0.015, y0 + form.sleeper + 0.05);
    // the motor stands where no other track is: away from the way that leaves, or on its side
    const room = (s: number): boolean => track(...beside(first.a, first.da, s * 2.9)) === null && track(...beside(first.a, first.da, s * 1.95)) === null;
    const hand = room(-side) ? -side : room(side) ? side : 0;
    if (hand) {
      const c = beside(first.a, first.da, hand * 1.75);
      steel.box(beside(first.a, first.da, hand * 1.1), first.da, 0.022, 0.36, y0 + form.sleeper + 0.02, y0 + form.sleeper + 0.05);
      box.box(c, first.da, 0.34, 0.2, y0 + 0.02, y0 + 0.17);
      box.box(c, first.da, 0.36, 0.22, y0 + 0.17, y0 + 0.19);
    }

    // the frog: a cast plate, and gaps through both heads for the wheels
    const f = at(p, frog);
    const c: P2 = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
    const y = base(...c);
    if (y === null) continue;
    const m: P2 = [f.da[0] + f.db[0], f.da[1] + f.db[1]];
    const l = Math.hypot(...m) || 1;
    const d: P2 = [m[0] / l, m[1] / l];
    steel.box(c, d, 1.5, 0.2, y + form.sleeper, y + form.foot + 0.02);
    const wedge = Math.max(0.05, Math.acos(Math.min(1, f.da[0] * f.db[0] + f.da[1] * f.db[1])));
    for (const [way, s] of [[f.da, side], [f.db, -side]] as const) {
      // a gap runs along the inner side of its rail and cuts the head of the other
      for (const k of [-1, 1]) {
        const q = beside([c[0] + (way[0] * k * 0.1) / wedge * 0.5, c[1] + (way[1] * k * 0.1) / wedge * 0.5], way, 0);
        const [w, long] = [0.021, 0.035 / wedge];
        const e = beside(q, way, s * -0.058);
        const v = ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([i, j]) => {
          const r = beside([e[0] + way[0] * i * long, e[1] + way[1] * i * long], way, j * w);
          return dark.corner(r[0], y + form.head + 0.0015, r[1], 0, 1, 0, 0.076, i * long, 0, 1);
        });
        dark.quad(v[0]!, v[1]!, v[2]!, v[3]!);
      }
    }
    // check rails along the two outer rails, bent open at their ends
    for (const [way, s] of [[0, -side], [1, side]] as const) {
      const spots = [-1.9, -1.4, 0, 1.4, 1.9].map((u) => {
        const g = at(p, Math.max(0.5, frog + u));
        const [q, dq] = way ? [g.b, g.db] : [g.a, g.da];
        return { c: beside(q, dq, s * (RAIL_AT - (Math.abs(u) > 1.5 ? 0.17 : 0.115))), d: dq };
      });
      for (let k = 0; k + 1 < spots.length; k++) {
        const [a, b] = [spots[k]!.c, spots[k + 1]!.c];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        steel.box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(b[0] - a[0]) / long, (b[1] - a[1]) / long], long / 2, 0.018, y + form.sleeper, y + form.head - 0.002, 0, 0.25);
      }
    }
    const made: Surface[] = [];
    steel.to(made, 'rail');
    dark.to(made, 'track_groove');
    near.push({ tier: 1, x0: Math.min(c[0], p.at[0]) - 2, z0: Math.min(c[1], p.at[1]) - 2, x1: Math.max(c[0], p.at[0]) + 2, z1: Math.max(c[1], p.at[1]) + 2, *make() { return made; } });
  }
  box.to(out, 'track_box');
}

/** Points in the paving: the cast cover of their motor, level with the street, beside the tip of the blades. */
export function streetPoints(all: readonly Points[], y: (x: number, z: number) => number | null, out: Surface[]): void {
  const lid = new Mesh();
  for (const p of all) {
    const f = at(p, 0.9);
    const c = f.a;
    const h = y(...c);
    if (h !== null) lid.box(c, f.da, 0.42, 0.36, h - 0.02, h + 0.006, 0, 0.3);
  }
  lid.to(out, 'rail');
}
