// The floor of a platform of Benrath (switch `stationBenrath`): slabs under the canopy, asphalt beyond it, a strip of concrete at
// the edge, asphalt along the stairs, white lines. In the frame of build.ts; the looks are in floor-look.ts.
import * as THREE from 'three';
import { geometryOf } from '../../meshes';
import { lengthOf, ramps, surface, topAt, type P3, type Platform } from '../plan';
import { CLEAR, DEEP, FIELD, STRIP } from './guide';
import type { Fit } from './plan';

export interface FloorPiece {
  kind: string;
  geometry: THREE.BufferGeometry;
}

/** The slabs reach so far beyond the canopy. */
const BEYOND = 4;
const EDGE = 0.46;
/** Middle of the line that keeps people from the edge. */
const LINE = 1.0;
/** The strip for the blind behind it: its middle; fields with studs begin where it does and lie on the side of the platform. */
const GUIDE = LINE + 0.12 + STRIP / 2;

class Sheet {
  private p: number[] = [];
  private uv: number[] = [];
  private more: number[] = [];
  private index: number[] = [];

  /** Corners as t, height, u; anticlockwise from above. `uv` in metres, `dirt` 0 … 1. */
  add(corners: readonly P3[], base: number, uv: readonly (readonly [number, number])[], dirt: readonly number[] = []): void {
    const first = this.p.length / 3;
    corners.forEach(([t, y, u], i) => {
      this.p.push(u, y - base, -t);
      this.uv.push(...uv[i]!);
      this.more.push(dirt[i] ?? 0, 1);
    });
    for (let i = 1; i + 1 < corners.length; i++) this.index.push(first, first + i, first + i + 1);
  }

  geometry(): THREE.BufferGeometry | null {
    if (!this.index.length) return null;
    return geometryOf({ position: [this.p, 3], normal: [this.p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3], uv: [this.uv, 2], uv1: [this.more, 2] }, this.index);
  }
}

export function floorOf(p: Platform, fit: Fit): FloorPiece[] {
  const base = p.y[0]!;
  const kinds: Record<string, Sheet> = {};
  const on = (kind: string): Sheet => (kinds[kind] ??= new Sheet());
  const [from, to] = [fit.canopy[0] - BEYOND, fit.canopy[3] + BEYOND];
  for (const tri of surface(p)) {
    const t = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
    // changes where the plan has a joint of its own: the surface comes in pieces of one step
    const cell = (Math.floor(t / p.step) + 0.5) * p.step;
    on(cell > from && cell < to ? 'platform_slabs' : 'platform_asphalt').add(tri, base, tri.map(([a, , u]) => [u, a]));
  }
  for (const tri of ramps(p).top) on('platform_asphalt').add(tri, base, tri.map(([a, , u]) => [u, a]));

  // for the blind: from the head of the stair and from the door of the lift to a node each, from there to the strips along both edges
  const flat = (kind: string, t0: number, t1: number, u0: number, u1: number, across = false): void => {
    const ring: [number, number][] = [[t0, u0], [t0, u1], [t1, u1], [t1, u0]];
    on(kind).add(ring.map(([t, u]): P3 => [t, topAt(p, t) + 0.016, u]), base, ring.map(([t, u]) => (across ? [t - t0, u] : [u - u0, t])));
  };
  const stair = p.holes.map(box).find((q) => q.t1 - q.t0 > 4)!;
  const door = fit.lift.t - fit.lift.half[1];
  const nodes = ([
    { u: (stair.u0 + stair.u1) / 2, wide: stair.u1 - stair.u0 - 0.3, long: DEEP, t: stair.t0 - CLEAR - DEEP, node: stair.t0 - 2.4 },
    { u: fit.lift.u, wide: FIELD, long: FIELD, t: door - 0.15 - FIELD, node: door - 2.6 },
  ]);
  for (const { u, wide, long, t, node } of nodes) {
    flat('guide_studs', t, t + long, u - wide / 2, u + wide / 2);
    flat('guide_ribs', node + FIELD / 2, t, u - STRIP / 2, u + STRIP / 2);
    flat('guide_studs', node - FIELD / 2, node + FIELD / 2, u - FIELD / 2, u + FIELD / 2);
  }

  // along the edges; `at` = metres from the edge inwards
  for (const { side, line } of p.edges) {
    const u = (t: number): number => {
      let i = 0;
      while (i + 5 < line.length && line[i + 2]! < t) i += 2;
      const [a, b, c, d] = line.slice(i, i + 4) as [number, number, number, number];
      return b + ((d - b) * (t - a)) / (c - a);
    };
    const at = (t: number, off: number, up: number): P3 => [t, topAt(p, t) + up, u(t) - side * off];
    const [start, end] = [line[0]!, line[line.length - 2]!];
    // where the height bends, and every two metres
    const cuts = [start, end];
    for (let k = 1; k * p.step < end; k++) if (k * p.step > start) cuts.push(k * p.step);
    for (let t = Math.ceil(start / 2) * 2; t < end; t += 2) cuts.push(t);
    cuts.sort((a, b) => a - b);
    const four = (list: [number, number][], up: number): P3[] => (side > 0 ? list : [...list].reverse()).map(([t, off]) => at(t, off, up));
    const band = (kind: string, near: number, far: number, up: number, uv: (t: number, off: number) => [number, number], dirt?: (off: number) => number): void => {
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [a, b] = [cuts[i]!, cuts[i + 1]!];
        if (b - a < 0.01) continue;
        const list: [number, number][] = [[a, near], [b, near], [b, far], [a, far]];
        const order = side > 0 ? list : [...list].reverse();
        on(kind).add(four(list, up), base, order.map(([t, off]) => uv(t, off)), dirt && order.map(([, off]) => dirt(off)));
      }
    };
    band('platform_kerb', 0, EDGE, 0.012, (t, off) => [off, t + side * 0.7], (off) => (off > 0 ? 0.75 : 0.1));
    band('mark_line', LINE - 0.055, LINE + 0.055, 0.016, (t, off) => [(off - LINE) / 0.11 + 0.5, t]);
    // the strip, with a field where one turns off to stair or lift and at both ends
    const inner = GUIDE - STRIP / 2;
    const stops = [start + 1, ...nodes.map((q) => q.node), end - 1].sort((a, b) => a - b);
    for (const t of stops) {
      const list: [number, number][] = [[t - FIELD / 2, inner], [t + FIELD / 2, inner], [t + FIELD / 2, inner + FIELD], [t - FIELD / 2, inner + FIELD]];
      const order = side > 0 ? list : [...list].reverse();
      on('guide_studs').add(four(list, 0.016), base, order.map(([a, off]) => [off - inner, a - t]));
    }
    for (const q of nodes) {
      const [a, b] = [q.u + (side * FIELD) / 2, u(q.node) - side * (inner + FIELD)];
      flat('guide_ribs', q.node - STRIP / 2, q.node + STRIP / 2, Math.min(a, b), Math.max(a, b), true);
    }
    const free = cuts.flatMap((a, i) => {
      const b = cuts[i + 1];
      if (b === undefined) return [];
      // less what the fields take
      let open: [number, number][] = [[a, b]];
      for (const t of stops) open = open.flatMap(([c, d]): [number, number][] => [[c, Math.min(d, t - FIELD / 2)], [Math.max(c, t + FIELD / 2), d]]);
      return open.filter(([c, d]) => d - c > 0.01 && c > stops[0]! && d < stops[stops.length - 1]!);
    });
    for (const [a, b] of free) {
      const list: [number, number][] = [[a, inner], [b, inner], [b, inner + STRIP], [a, inner + STRIP]];
      const order = side > 0 ? list : [...list].reverse();
      on('guide_ribs').add(four(list, 0.015), base, order.map(([t, off]) => [off - inner, t]));
    }
    if (!fit.hatched) continue;
    band('mark_line', 0.04, 0.17, 0.018, (t, off) => [(off - 0.04) / 0.13, t + 1.7]);
    for (let t = start + 1; t < end - 1.5; t += 1.02) {
      const list: [number, number][] = [[t, 0.17], [t + 0.29, 0.17], [t + 0.71, LINE - 0.055], [t + 0.42, LINE - 0.055]];
      const order = side > 0 ? list : [...list].reverse();
      on('mark_area').add(four(list, 0.017), base, order.map(([a, off]) => [off, a]));
    }
  }

  // asphalt round the stairs, where the slabs were cut for them, but not where one steps out of them
  for (const h of p.holes.filter((q) => Math.abs(middle(q) - fit.lift.t) > 2)) {
    const { t0, t1, u0, u1 } = box(h);
    const wide = 0.5;
    for (const [a, b, c, d] of [[t0 - 0.3, t1 + wide, u0 - wide, u0], [t0 - 0.3, t1 + wide, u1, u1 + wide], [t1, t1 + wide, u0, u1]] as const) {
      const ring: [number, number][] = [[a, c], [a, d], [b, d], [b, c]];
      on('platform_patch').add(ring.map(([t, u]): P3 => [t, topAt(p, t) + 0.008, u]), base, ring.map(([t, u]) => [u, t]), [0.2, 0.2, 0.2, 0.2]);
    }
  }
  return Object.entries(kinds).flatMap(([kind, sheet]) => {
    const geometry = sheet.geometry();
    return geometry ? [{ kind, geometry }] : [];
  });
}

const box = (ring: readonly number[]): { t0: number; t1: number; u0: number; u1: number } => {
  const [ts, us] = [0, 1].map((k) => ring.filter((_, i) => i % 2 === k)) as [number[], number[]];
  return { t0: Math.min(...ts), t1: Math.max(...ts), u0: Math.min(...us), u1: Math.max(...us) };
};
const middle = (ring: readonly number[]): number => ring.reduce((s, v, i) => s + (i % 2 ? 0 : v), 0) / (ring.length / 2);

/** Covers of cable shafts, in reach of the lifts and here and there on the open ends: t, u. */
export const coversOf = (p: Platform, fit: Fit): [number, number][] => fit.covers.filter(([t]) => t > 1 && t < lengthOf(p) - 1);
