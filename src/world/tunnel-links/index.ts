// The two links of the tunnel under the bank of the Rhine up to Ernst-Gnoß-Straße (switch `tunnelLinks`): raised kerbs along both walls, arrows
// and a waiting line before the junction, lamp boxes in a row under the ceiling, brackets along one wall, tie holes and joints of
// the shuttering. The structure itself is baked (`bridges.glb`); walls, ceiling and carriageway are measured in it when the tile is
// built, so a kerb ends where a wall ends. Only drawn: nothing here is solid, and the lamps glow without lighting anything.
import type * as THREE from 'three';
import { layArrows, type ArrowRow, type Surface } from '../lane-arrows';
import { LyingOn } from '../lying-on';
import { geometryOf } from '../meshes';
import { paced } from '../tiles/pace';

interface Link {
  tile: string;
  /** Middle of the carriageway in the direction of travel: x, z. */
  line: readonly (readonly [number, number])[];
  /** Arrows of the lanes from the left, as in lane-arrows. */
  words: string;
  /** Metres along the line: the waiting line, and the rows of arrows. */
  wait: number;
  arrows: readonly number[];
  /** The wall with the brackets, seen in the direction of travel. */
  brackets: -1 | 1;
}

const LINKS: readonly Link[] = [
  { tile: '-15_-15', line: [[-7360.6, -7090.8], [-7350.4, -7127.8], [-7341.2, -7163.1], [-7336.3, -7182.7], [-7333.1, -7188.4], [-7326.8, -7197.2]], words: 'l|lr', wait: 108, arrows: [98, 68], brackets: 1 },
  { tile: '-15_-15', line: [[-7259.2, -7368.2], [-7279.6, -7348.7], [-7302.3, -7321.3], [-7331.1, -7278.7], [-7347.5, -7267.9], [-7356, -7262.5]], words: 'lr|r', wait: 143, arrows: [133, 103], brackets: -1 },
];

/** Walls of a link stand this close to its middle, where it ends as well. */
const BESIDE = 12;
/** Is a place beside a link of this tile? Null for a tile without one. */
export function besideLinks(tile: string): ((x: number, z: number) => boolean) | null {
  const lines = LINKS.filter((l) => l.tile === tile).map((l) => l.line);
  if (!lines.length) return null;
  return (x, z) => lines.some((line) => line.some(([bx, bz], i) => {
    const [ax, az] = line[Math.max(0, i - 1)]!;
    const [dx, dz] = [bx - ax, bz - az];
    const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - ax - dx * f, z - az - dz * f) < BESIDE;
  }));
}

/** Metres between two cross sections. */
const STEP = 1;
/** Inside of the kerb, metres from the middle, and how high it stands. */
const KERB = 3.5;
const RISE = 0.12;
/** A wall further away than this is that of another lane. */
const WALL = 5;
/** Lamps, brackets, tie holes, joints: metres from one to the next. */
const LAMPS = 11;
const BRACKETS = 0.9;
const HOLES = 1.25;
const JOINTS = 5;
/** Tie holes so far over the kerb. */
const ROWS = [0.7, 1.9, 3.1];
/** Width of the carriageway from kerb to kerb. */
const ROAD = 2 * KERB;
/** Waiting line: dashes of this length and depth, and the gap between two. */
const DASH = [1.1, 0.5, 0.55] as const;

type Point = readonly [x: number, y: number, z: number];
/** A place on the line: direction of travel `u`, to the right `n`, longer in a bend so that bands keep their width. */
interface Section {
  s: number;
  x: number;
  z: number;
  u: readonly [number, number];
  n: readonly [number, number];
}

/** Cross sections every STEP metres. */
export function sections(line: Link['line']): Section[] {
  const out: Section[] = [];
  const way = line.slice(1).map(([x, z], i) => {
    const [dx, dz] = [x - line[i]![0], z - line[i]![1]];
    const l = Math.hypot(dx, dz);
    return { l, u: [dx / l, dz / l] as const };
  });
  let before = 0;
  way.forEach(({ l, u }, i) => {
    const last = i === way.length - 1;
    const count = Math.round(l / STEP);
    for (let k = 0; k < count + (last ? 1 : 0); k++) {
      const d = (l * k) / count;
      const from = way[k ? i : Math.max(0, i - 1)]!.u;
      const [tx, tz] = [from[0] + u[0], from[1] + u[1]];
      const t = Math.hypot(tx, tz);
      const along = [tx / t, tz / t] as const;
      const wide = 1 / (along[0] * u[0] + along[1] * u[1]);
      out.push({ s: before + d, x: line[i]![0] + u[0] * d, z: line[i]![1] + u[1] * d, u: along, n: [-along[1] * wide, along[0] * wide] });
    }
    before += l;
  });
  return out;
}

/** Metres from a place to the nearest upright face in a direction, at one height; Infinity = none. */
class Walls {
  private t: number[] = [];
  constructor(list: readonly THREE.BufferGeometry[], [x0, z0, x1, z1]: readonly [number, number, number, number]) {
    for (const g of list) {
      const [P, I] = [g.getAttribute('position'), g.index!];
      for (let k = 0; k < I.count; k += 3) {
        const c = [0, 1, 2].map((i) => I.getX(k + i));
        const [X, Z] = [c.map((i) => P.getX(i)), c.map((i) => P.getZ(i))];
        if (Math.max(...X) < x0 || Math.min(...X) > x1 || Math.max(...Z) < z0 || Math.min(...Z) > z1) continue;
        this.t.push(...c.flatMap((i) => [P.getX(i), P.getY(i), P.getZ(i)]));
      }
    }
  }

  to(x: number, y: number, z: number, dx: number, dz: number): number {
    let best = Infinity;
    const t = this.t;
    for (let k = 0; k < t.length; k += 9) {
      const [ay, by, cy] = [t[k + 1]! - y, t[k + 4]! - y, t[k + 7]! - y];
      if ((ay > 0 && by > 0 && cy > 0) || (ay < 0 && by < 0 && cy < 0)) continue;
      // where the face is cut at this height, then where that line is met
      const cut: number[] = [];
      for (const [i, j, p, q] of [[0, 3, ay, by], [3, 6, by, cy], [6, 0, cy, ay]] as const) {
        if (p > 0 === q > 0) continue;
        const f = p / (p - q);
        cut.push(t[k + i]! + (t[k + j]! - t[k + i]!) * f - x, t[k + i + 2]! + (t[k + j + 2]! - t[k + i + 2]!) * f - z);
      }
      if (cut.length < 4) continue;
      const [a, b] = [cut[0]! * dz - cut[1]! * dx, cut[2]! * dz - cut[3]! * dx];
      if (a > 0 === b > 0) continue;
      const f = a / (a - b);
      const far = (cut[0]! + (cut[2]! - cut[0]!) * f) * dx + (cut[1]! + (cut[3]! - cut[1]!) * f) * dz;
      if (far > 0.05 && far < best) best = far;
    }
    return best;
  }
}

/** Flat faces of one kind. `uv` in metres, as the structures have it: up a wall, then along. */
class Faces {
  private lists = { position: [] as number[], normal: [] as number[], uv: [] as number[], uv1: [] as number[] };
  private index: number[] = [];
  /** Corners against the clock seen from the front; `dirt` 0 … 1, for paint how much of it is left. */
  quad(a: Point, b: Point, c: Point, d: Point, uv: readonly (readonly [number, number])[], dirt: readonly [number, number] = [0, 1]): void {
    const [p, q] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]] as [number[], number[]];
    const n = [p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!];
    const l = Math.hypot(...n) || 1;
    const at = this.lists.position.length / 3;
    [a, b, c, d].forEach((v, i) => {
      this.lists.position.push(...v);
      this.lists.normal.push(...n.map((w) => w / l));
      this.lists.uv.push(...uv[i]!);
      this.lists.uv1.push(...dirt);
    });
    this.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }

  /** A box on four corners (seen from above against the clock), from `low` to `high`; without its top. */
  box(foot: readonly (readonly [number, number])[], low: number, high: number, bottom: Faces = this): void {
    const flat = (k: number, y: number): Point => [foot[k]![0], y, foot[k]![1]];
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      const w = Math.hypot(foot[j]![0] - foot[k]![0], foot[j]![1] - foot[k]![1]);
      this.quad(flat(k, low), flat(j, low), flat(j, high), flat(k, high), [[0, 0], [0, w], [high - low, w], [high - low, 0]]);
    }
    bottom.quad(flat(3, low), flat(2, low), flat(1, low), flat(0, low), [[0, 0], [0, 1], [1, 1], [1, 0]]);
  }

  geometry(): THREE.BufferGeometry | null {
    const { position, normal, uv, uv1 } = this.lists;
    return this.index.length ? geometryOf({ position: [position, 3], normal: [normal, 3], uv: [uv, 2], uv1: [uv1, 2] }, this.index) : null;
  }
}

/** What a tile's links get: `streets` in the kinds of the streets, `parts` in those of the structures. Null where there is no link. */
export async function dressLinks(tile: string, all: readonly Surface[], rest: () => Promise<void> | undefined = () => undefined): Promise<{ streets: Surface[]; parts: Surface[] } | null> {
  const links = LINKS.filter((l) => l.tile === tile);
  if (!links.length) return null;
  const of = (kind: RegExp): Surface[] => all.filter((s) => kind.test(s.kind));
  const [road, lid, lit] = [new LyingOn(), new LyingOn(), new LyingOn()];
  for (const s of of(/^road_/)) await paced(road.adding(s.geometry));
  for (const s of of(/^soffit$/)) await paced(lid.adding(s.geometry));
  for (const s of of(/^tunnel_lamp$/)) lit.add(s.geometry);
  const faces = new Map<string, Faces>();
  const on = (kind: string): Faces => faces.get(kind) ?? faces.set(kind, new Faces()).get(kind)!;
  const streets: Surface[] = [];
  const paint = new Faces();

  for (const link of links) {
    const cuts = sections(link.line);
    const [X, Z] = [cuts.map((c) => c.x), cuts.map((c) => c.z)];
    const walls = new Walls(of(/^concrete/).map((s) => s.geometry), [Math.min(...X) - WALL, Math.min(...Z) - WALL, Math.max(...X) + WALL, Math.max(...Z) + WALL]);
    await rest();
    const level = (x: number, z: number, else_: number): number => {
      const y = road.at(x, z);
      return Math.abs(y - else_) < 1 ? y : else_;
    };
    const places = cuts.flatMap((c) => {
      const y = road.at(c.x, c.z);
      const top = lid.at(c.x, c.z);
      return Number.isFinite(y) ? [{ ...c, y, ceiling: top > y + 2 ? top : null }] : [];
    });
    const near = (s: number): (typeof places)[number] => places.reduce((a, b) => (Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a));

    for (const side of [-1, 1] as const) {
      const rows = places.map((c) => {
        const l = Math.hypot(...c.n);
        const far = walls.to(c.x, c.y + 1.2, c.z, (c.n[0] / l) * side, (c.n[1] / l) * side) / l;
        const at = (o: number, up: number): Point => [c.x + c.n[0] * o * side, up, c.z + c.n[1] * o * side];
        const foot = level(c.x + c.n[0] * KERB * side, c.z + c.n[1] * KERB * side, c.y);
        return { c, at, foot, wall: far > KERB + 0.2 && far < WALL ? far : null };
      });
      await rest();
      const every = (metres: number, s: number): boolean => Math.floor(s / metres) !== Math.floor((s - STEP) / metres);
      rows.forEach((b, i) => {
        const a = rows[i - 1];
        if (!a || a.wall === null || b.wall === null) return;
        // the quads are given for the right-hand side; on the left they run the other way round
        const face = (kind: string, p: Point, q: Point, r: Point, t: Point, uv: [number, number][], dirt?: readonly [number, number]): void =>
          side > 0 ? on(kind).quad(p, q, r, t, uv, dirt) : on(kind).quad(q, p, t, r, [uv[1]!, uv[0]!, uv[3]!, uv[2]!], dirt);
        const [s, e] = [a.c.s, b.c.s];
        const [ya, yb] = [a.foot + RISE, b.foot + RISE];
        const back = [a.wall + 0.03, b.wall + 0.03] as const;
        face('concrete', b.at(KERB + 0.02, yb), a.at(KERB + 0.02, ya), a.at(back[0], ya), b.at(back[1], yb), [[0, e], [0, s], [back[0] - KERB, s], [back[1] - KERB, e]], [0.7, 1]);
        face('concrete_light', b.at(KERB, b.foot - 0.05), a.at(KERB, a.foot - 0.05), a.at(KERB + 0.02, ya), b.at(KERB + 0.02, yb), [[0, e], [0, s], [0.17, s], [0.17, e]], [0.5, 1]);
        /** A plate on the wall, `t` … `t + w` of the way from a to b. */
        const plate = (kind: string, t: number, w: number, low: number, high: number): void => {
          const spot = (f: number, up: number): Point => {
            const [p, q] = [a.at(a.wall! - 0.012, ya + up), b.at(b.wall! - 0.012, yb + up)];
            return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
          };
          face(kind, spot(t + w, low), spot(t, low), spot(t, high), spot(t + w, high), [[low, w], [low, 0], [high, 0], [high, w]]);
        };
        const free = (b.c.ceiling ?? b.foot + 4) - yb;
        if (every(HOLES, e)) for (const up of ROWS) if (up < free - 0.4) plate('joint', 0.4, 0.06, up, up + 0.06);
        if (every(JOINTS, e)) plate('joint', 0.9, 0.02, 0, free);
        if (side !== link.brackets || b.c.ceiling === null || !every(BRACKETS, e)) return;
        // a small gusset: upright on the wall, its slope to the lane
        const top = b.c.ceiling - 0.42;
        const [w, out] = [b.wall + 0.02, b.wall - 0.24];
        const shift = ([x, y, z]: Point, d: number): Point => [x + b.c.u[0] * d, y, z + b.c.u[1] * d];
        const [p, q, r] = [b.at(w, top - 0.26), b.at(w, top), b.at(out, top)];
        for (const d of [-0.02, 0.02]) face('galvanised', ...((d < 0 ? [p, q, r, r] : [r, r, q, p]).map((v) => shift(v, d)) as unknown as [Point, Point, Point, Point]), [[0, 0], [0.26, 0], [0.26, 0.26], [0.26, 0.26]]);
        face('galvanised', shift(p, 0.02), shift(p, -0.02), shift(r, -0.02), shift(r, 0.02), [[0, 0], [0, 0.04], [0.35, 0.04], [0.35, 0]]);
      });
      // the rail over the brackets
      if (side === link.brackets) rows.forEach((b, i) => {
        const a = rows[i - 1];
        if (!a || a.wall === null || b.wall === null || a.c.ceiling === null || b.c.ceiling === null) return;
        const o = [a.wall - 0.25, b.wall - 0.25] as const;
        const [p, q, r, t] = [b.at(o[1], b.c.ceiling - 0.42), a.at(o[0], a.c.ceiling - 0.42), a.at(o[0], a.c.ceiling - 0.34), b.at(o[1], b.c.ceiling - 0.34)];
        if (side > 0) on('galvanised').quad(p, q, r, t, [[0, 0], [0, 1], [0.08, 1], [0.08, 0]]);
        else on('galvanised').quad(q, p, t, r, [[0, 1], [0, 0], [0.08, 0], [0.08, 1]]);
      });
    }

    // lamps in a row along the middle, not where the structure brings its own
    const length = places.at(-1)!.s;
    for (let s = LAMPS / 2; s < length; s += LAMPS) {
      const c = near(s);
      if (c.ceiling === null || [-2, -1, 0, 1, 2].some((d) => Number.isFinite(lit.at(c.x + c.u[0] * d, c.z + c.u[1] * d)))) continue;
      const corner = (along: number, out: number): [number, number] => [c.x + c.u[0] * along - c.u[1] * out, c.z + c.u[1] * along + c.u[0] * out];
      const foot = (a: number, o: number): [number, number][] => [corner(-a, -o), corner(-a, o), corner(a, o), corner(a, -o)];
      const low = c.ceiling - 0.4;
      on('steel_dark').box(foot(0.24, 0.3), low, c.ceiling);
      on('tunnel_lamp').box(foot(0.19, 0.25), low - 0.02, low + 0.01);
    }

    // paint
    const rows = link.arrows.map((s): ArrowRow => {
      const c = near(s);
      return [c.x, c.z, ((Math.atan2(c.u[0], -c.u[1]) * 180) / Math.PI + 360) % 360, ROAD, 0, link.words];
    });
    streets.push(...(await layArrows(rows, of(/^(road_|mark_line$)/), rest)).pieces);
    const c = near(link.wait);
    const [dash, deep, gap] = DASH;
    for (let o = -KERB + 0.2; o + dash <= KERB; o += dash + gap) {
      const at = (along: number, out: number): Point => {
        const [x, z] = [c.x + c.u[0] * along - c.u[1] * out, c.z + c.u[1] * along + c.u[0] * out];
        return [x, level(x, z, c.y) + 0.006, z];
      };
      const corners = [at(0, o), at(0, o + dash), at(deep, o + dash), at(deep, o)] as const;
      paint.quad(...corners, corners.map(([x, , z]) => [x, z] as const), [0, 0.85]);
    }
    await rest();
  }
  const waiting = paint.geometry();
  if (waiting) streets.push({ kind: 'mark_area', geometry: waiting });
  return { streets, parts: [...faces].map(([kind, f]) => ({ kind, geometry: f.geometry()! })) };
}
