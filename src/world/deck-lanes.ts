// The lanes of a bridge and of the way up to it, put right where the bake left them crooked (switch `deckLanes`). On the deck the
// asphalt reached under and through the paving of the footway, so that now one and now the other was seen: it ends at the edge of
// the carriageway here, and both edges get the white line they have in the real city. On the way up the painted lines and the edge
// of the asphalt move to where the deck goes on. By the lists in the region's content/deck-lanes.json, until the bake does it.
// Only for the eye: what is solid is level there and stays.
import * as THREE from 'three';
import data from '@region/content/deck-lanes.json';
import { isOn } from '../core/switches';
import { partInside } from './clip';
import { LyingOn } from './lying-on';
import { geometryOf } from './meshes';
import { cutGeometry, type Outline } from './openings';
import type { Steps } from './tiles/pace';

/** Metres beside the middle of a carriageway: the white line, where the asphalt ends, and how far the footway reaches. */
const LINE = 3.25;
const EDGE = 3.5;
const FOOTWAY = 5.9;
/** Width of a white line, and how far paint and new asphalt lie above what they are laid on. */
const WIDE = 0.15;
const LIFT = 0.006;
/** Length of one piece of a strip, and from one pair of corners of a white line to the next, metres. */
const PIECE = 20;
const STEP = 1;
/** What lies this close to a listed line belongs to it, metres: a line as wide as it is painted, the edge of the asphalt. */
const NEAR = { paint: 0.35, edge: 0.15 };
/** Asphalt above the open ground, metres. */
const ABOVE = 0.015;

interface Way {
  at: string;
  /** x, z: the middle of the carriageway. */
  line: readonly number[];
  /** Side of the footway seen along the line: 1 = right. */
  right: number;
  /** From and to in metres along the line: white lines; footway that lies there already; footway that is missing. */
  paint: readonly (readonly number[])[];
  footway: readonly (readonly number[])[];
  paved: readonly (readonly number[])[];
}

/** The strip between two distances to the right of a line, from `from` to `to` metres along it, in convex pieces that meet in the bends. */
export function stripOf(line: readonly number[], from: number, to: number, a: number, b: number): Outline[] {
  const n = line.length / 2;
  const normals: [number, number][] = [];
  for (let i = 0; i + 1 < n; i++) {
    const [dx, dz] = [line[i * 2 + 2]! - line[i * 2]!, line[i * 2 + 3]! - line[i * 2 + 1]!];
    const l = Math.hypot(dx, dz);
    normals.push([-dz / l, dx / l]);
  }
  /** Sideways at a corner of the line: as far from both of its pieces. */
  const corner = (i: number): [number, number] => {
    const [p, q] = [normals[Math.max(0, i - 1)]!, normals[Math.min(n - 2, i)]!];
    const half = 1 + p[0] * q[0] + p[1] * q[1];
    return [(p[0] + q[0]) / half, (p[1] + q[1]) / half];
  };
  const out: Outline[] = [];
  let done = 0;
  for (let i = 0; i + 1 < n; i++) {
    const [ax, az, dx, dz] = [line[i * 2]!, line[i * 2 + 1]!, line[i * 2 + 2]! - line[i * 2]!, line[i * 2 + 3]! - line[i * 2 + 1]!];
    const long = Math.hypot(dx, dz);
    const [s0, s1] = [Math.max(0, from - done), Math.min(long, to - done)];
    done += long;
    if (s1 - s0 < 0.01) continue;
    const [m, k] = [corner(i), corner(i + 1)];
    const at = (s: number, v: number): [number, number] => {
      const f = s / long;
      return [ax + dx * f + (m[0] + (k[0] - m[0]) * f) * v, az + dz * f + (m[1] + (k[1] - m[1]) * f) * v];
    };
    const pieces = Math.ceil((s1 - s0) / PIECE);
    for (let p = 0; p < pieces; p++) {
      const [u, w] = [s0 + ((s1 - s0) * p) / pieces, s0 + ((s1 - s0) * (p + 1)) / pieces];
      out.push([at(u, a), at(w, a), at(w, b), at(u, b)]);
    }
  }
  return out;
}

const strips = (w: Way, ranges: readonly (readonly number[])[], a: number, b: number): Outline[] => ranges.flatMap(([from, to]) => stripOf(w.line, from!, to!, a, b));

export interface Surface {
  geometry: THREE.BufferGeometry;
  kind: string;
}

/** White lines on the asphalt as one mesh: a pair of corners every STEP metres, at the height of what lies there. */
function* painted(outlines: readonly Outline[], heightAt: (x: number, z: number) => number): Steps<THREE.BufferGeometry | null> {
  const [position, normal, uv, uv1, index]: number[][] = [[], [], [], [], []];
  for (const [a, b, c, d] of outlines as readonly (readonly (readonly [number, number])[])[]) {
    const long = Math.hypot(b![0] - a![0], b![1] - a![1]);
    const n = Math.max(1, Math.round(long / STEP));
    const pairAt = (f: number): { x: number; y: number; z: number }[] => [[a!, b!], [d!, c!]].map(([p, q]) => {
      const [x, z] = [p![0] + (q![0] - p![0]) * f, p![1] + (q![1] - p![1]) * f];
      return { x, y: heightAt(x, z), z };
    });
    const there = (f: number): boolean => pairAt(f).every(({ y }) => Number.isFinite(y));
    const add = (f: number, on: boolean): void => {
      const k = position!.length / 3;
      pairAt(f).forEach(({ x, y, z }, e) => {
        position!.push(x, y + LIFT, z);
        normal!.push(0, 1, 0);
        uv!.push(e * WIDE, long * f);
        uv1!.push(0, 1);
      });
      if (on) index!.push(k - 2, k - 1, k, k - 1, k + 1, k);
    };
    let before = there(0);
    if (before) add(0, false);
    for (let i = 1; i <= n; i++) {
      const here = there(i / n);
      if (here !== before) {
        // the deck begins or ends in between, at the border of a mesh: the line goes right up to it, where the next one takes over
        let [yes, no] = here ? [i / n, (i - 1) / n] : [(i - 1) / n, i / n];
        for (let q = 0; q < 8; q++) {
          const half = (yes + no) / 2;
          if (there(half)) yes = half;
          else no = half;
        }
        add(yes, !here);
      }
      if (here) add(i / n, true);
      before = here;
    }
    yield;
  }
  return index!.length ? geometryOf({ position: [position!, 3], normal: [normal!, 3], uv: [uv!, 2], uv1: [uv1!, 2] }, index!) : null;
}

/** Takes the asphalt of a deck off its footways and gives back what is new: white lines along the lanes, paving where it is missing. */
export function* deckLanes(tile: string, asphalt: THREE.BufferGeometry, on = isOn('deckLanes')): Steps<Surface[]> {
  const out: Surface[] = [];
  const ways: Way[] = on ? data.bridges.filter((b) => b.tiles.includes(tile)).flatMap((b) => b.ways) : [];
  if (!ways.length || !asphalt.index) return out;
  asphalt.computeBoundingBox();
  const { min, max } = asphalt.boundingBox!;
  const here = (o: Outline): boolean => o.some(([x]) => x > min.x) && o.some(([x]) => x < max.x) && o.some(([, z]) => z > min.z) && o.some(([, z]) => z < max.z);
  const deck = new LyingOn();
  yield* deck.adding(asphalt);
  const lines = yield* painted(ways.flatMap((w) => [-LINE, LINE].flatMap((v) => strips(w, w.paint, v - WIDE / 2, v + WIDE / 2))).filter(here), deck.at);
  if (lines) out.push({ geometry: lines, kind: 'mark_line' });
  for (const w of ways) for (const o of strips(w, w.paved, w.right * EDGE, w.right * FOOTWAY).filter(here)) {
    const geometry = partInside(asphalt, o);
    if (geometry) out.push({ geometry, kind: 'path_concrete' });
    yield;
  }
  cutGeometry(asphalt, ways.flatMap((w) => strips(w, [...w.footway, ...w.paved], w.right * EDGE, w.right * FOOTWAY)).filter(here));
  return out;
}

/** How a place beside a listed line moves: x, z along the line with the way each point goes; null = it is further off than `near`. */
export function moveAt(x: number, z: number, line: readonly number[], near: number): [number, number] | null {
  let [best, out]: [number, [number, number] | null] = [near, null];
  for (let i = 0; i + 7 < line.length; i += 4) {
    const [ax, az, mx, mz] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!];
    const [dx, dz] = [line[i + 4]! - ax, line[i + 5]! - az];
    const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - ax - dx * f, z - az - dz * f);
    if (d < best) [best, out] = [d, [mx + (line[i + 6]! - mx) * f, mz + (line[i + 7]! - mz) * f]];
  }
  return out;
}

/** Moves every corner of a mesh that lies on one of the lines; `heightAt`: how high it lies then, by its new place and its height before. */
function move(g: THREE.BufferGeometry, lines: readonly (readonly number[])[], near: number, heightAt: (x: number, z: number, was: number) => number): void {
  const all = lines.flatMap((l) => l.filter((_, i) => i % 4 === 0));
  const [x0, x1] = [Math.min(...all) - 1, Math.max(...all) + 1];
  const P = g.getAttribute('position');
  for (let v = 0; v < P.count; v++) {
    const [x, z] = [P.getX(v), P.getZ(v)];
    if (x < x0 || x > x1) continue;
    let to: [number, number] | null = null;
    for (const l of lines) to ??= moveAt(x, z, l, near);
    if (!to || (!to[0] && !to[1])) continue;
    const [nx, nz] = [x + to[0], z + to[1]];
    P.setXYZ(v, nx, heightAt(nx, nz, P.getY(v)), nz);
  }
  P.needsUpdate = true;
}

/** Moves the edge of the asphalt and the painted lines on the way up to a bridge. `heightAt`: the open ground. */
export function* moveApproach(tile: string, roads: readonly Surface[], marks: readonly Surface[], heightAt: ((x: number, z: number) => number | null) | null, on = isOn('deckLanes')): Steps<void> {
  for (const a of on ? data.approaches : []) {
    if (!a.tiles.includes(tile)) continue;
    const asphalt = new LyingOn();
    for (const { geometry, kind } of roads) if (kind === 'road_asphalt') {
      move(geometry, a.edge.map((l) => l.line), NEAR.edge, (x, z, was) => Math.max(was, (heightAt?.(x, z) ?? -Infinity) + ABOVE));
      yield;
      yield* asphalt.adding(geometry);
    }
    for (const { geometry, kind } of marks) if (kind === 'mark_line') {
      // the road slopes to its side: a line that moves up the slope would sink into it
      move(geometry, a.paint.map((l) => l.line), NEAR.paint, (x, z, was) => Math.max(was, asphalt.at(x, z) + LIFT));
      yield;
    }
  }
}
