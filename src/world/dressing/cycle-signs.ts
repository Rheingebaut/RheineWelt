// What stands on the posts of the cycle network (switch `cycleSigns`): red on white, as the Radverkehrsnetz NRW signs it
// (HBR NRW): boards of 1000 x 250 mm with the far place above the near one, small square plates slid in under them
// for the next junction and the themed routes. Drawn by the game. Which post shows what comes from the map (regions/<id>/content/cycle.json, made by
// tools/signs/cycle.py). Pure: the plates of a post and where each word is on the picture; cycle-atlas.ts draws it.
import type { Placed } from './catalogue';
import type { SignCell } from './sign-facts';

/** A direction: degrees from east towards south, its destinations (name, kilometres) nearest first, junction numbers and themed routes that way. */
type Arm = [number, [string, number][], string[]?, string[]?];
export interface CyclePost {
  /** A small route plate between the signposts, without destinations. */
  marker?: number;
  /** A signpost for walkers only: no cycle boards. */
  walkers?: number;
  /** Number of the junction of the node network where the post stands. */
  number?: string;
  arms?: Arm[];
}
export interface CycleData {
  /** Day of the newest thing in the map extract. */
  extract: string;
  posts: Record<string, CyclePost>;
}
/** What the square plate of a themed route shows (regions/<id>/content/cycle-routes.json): words, `\n` between lines, and the colour of its field. */
export type RouteInserts = Record<string, [string, string]>;
export interface CycleBook {
  posts: CycleData['posts'];
  /** As the other signs: metres, then the place on the picture. */
  cells: Record<string, SignCell>;
  /** The picture, in pixels. */
  size: [number, number];
  inserts: RouteInserts;
}

/** Metres. A board: the pointed end with its bicycle, the names, the distances; two lines high. */
const END = 0.2;
const NAME = 0.65;
const KM = 0.15;
const WIDE = END + NAME + KM;
const ROW = 0.125;
const HIGH = 2 * ROW;
/** How thick a board is, and a route plate between the signposts. */
const THICK = 0.028;
const SHEET = 0.012;
/** A square plate under a board; a board carries six at most. */
const INSERT = 0.15;
const INSERTS = 6;
/** From the middle of the post to where a board begins, and between two boards. */
const FROM = 0.05;
const GAP = 0.02;
/** Upper edge of the highest board, and the least height of anything that hangs: the post grows if it must. */
const TOP = 2.85;
const LOW = 2.25;
/** Boards closer together than this, in degrees, cannot hang at the same height. */
const APART = 50;
const POST = 0.03;
/** Pixels per metre of the picture, and between two cells. */
export const PX = 320;
const PAD = 4;

/** As on the boards: one decimal below ten kilometres, whole ones from there, no unit. */
export const kilometres = (km: number): string => (km < 9.95 ? km.toFixed(1).replace('.', ',') : String(Math.round(km)));

/** Width and height of a cell in metres, by its name (`cyc:<kind>:<words>`). */
function sizeOf(cell: string): [number, number] {
  const kind = cell.split(':')[1];
  if (kind === 'name') return [NAME, ROW];
  if (kind === 'km') return [KM, ROW];
  if (kind === 'blank') return [cell.endsWith('km') ? KM : NAME, ROW];
  if (kind === 'end') return [END, HIGH];
  if (kind === 'frame') return [WIDE, HIGH];
  if (kind === 'next' || kind === 'route') return [INSERT, INSERT];
  if (kind === 'clamp') return [0.108, 0.025];
  return [0.3, 0.3]; // node, way, bike, and what the edges of a board and of a route plate are cut from
}

/** Every cell there is a post for, in rows of one height, the highest first. Same content, same picture. */
export function cycleBook(data: CycleData, inserts: RouteInserts = {}): CycleBook {
  const names = new Set<string>(['cyc:frame', 'cyc:rim', 'cyc:clamp', 'cyc:blank', 'cyc:blank:km', 'cyc:end:l', 'cyc:end:r', 'cyc:bike', 'cyc:way:up', 'cyc:way:left', 'cyc:way:right']);
  for (const post of Object.values(data.posts)) {
    for (const [, rows, numbers, routes] of post.arms ?? []) {
      for (const [name, km] of rows) names.add(`cyc:name:${name}`).add(`cyc:km:${kilometres(km)}`);
      for (const n of numbers ?? []) names.add(`cyc:next:${n}`);
      for (const r of routes ?? []) names.add(`cyc:route:${r}`);
    }
    if (post.number) names.add(`cyc:node:${post.number}`);
  }
  const list = [...names].sort((a, b) => sizeOf(b)[1] - sizeOf(a)[1] || (a < b ? -1 : 1));
  const width = 2048;
  const spots: [string, number, number, number, number][] = [];
  let [x, y, high] = [0, 0, 0];
  for (const cell of list) {
    const [w, h] = sizeOf(cell).map((m) => Math.round(m * PX)) as [number, number];
    if (x + w + 2 * PAD > width) [x, y, high] = [0, y + high, 0];
    spots.push([cell, x + PAD, y + PAD, w, h]);
    x += w + 2 * PAD;
    high = Math.max(high, h + 2 * PAD);
  }
  const height = 2 ** Math.ceil(Math.log2(y + high));
  const cells = Object.fromEntries(spots.map(([cell, px, py, w, h]): [string, SignCell] => [cell, [...sizeOf(cell), px / width, py / height, (px + w) / width, (py + h) / height]]));
  return { posts: data.posts, cells, size: [width, height], inserts };
}

type Faces = NonNullable<Placed['signs']>['faces'];

/** The boards of one direction: the furthest places first, two to a board; a single one stands on the upper line. */
export function boards(rows: readonly [string, number][]): [string, number][][] {
  const far = [...rows].sort((a, b) => b[1] - a[1]);
  return Array.from({ length: Math.ceil(far.length / 2) }, (_, i) => far.slice(2 * i, 2 * i + 2));
}

/** The plates of one post that stands turned by `rotation`. */
export function postSigns(post: CyclePost, rotation: number): NonNullable<Placed['signs']> {
  const faces: Faces = [];
  /** A plate that looks towards (nx, nz), `aside` metres to its own +x, `off` metres in front of the post's middle. */
  const plate = (cell: string, nx: number, nz: number, y: number, aside: number, off: number, more: Partial<Faces[number]> = {}): void =>
    void faces.push({ cell, y, aside, off: -off, turn: Math.atan2(-nx, -nz) - rotation, go: [-nx, -nz], ...more });
  /** The same plate seen from both sides. */
  const both = (cell: string, y: number, off: number): void => {
    for (const s of [1, -1]) plate(cell, -Math.sin(rotation) * s, -Math.cos(rotation) * s, y, 0, off);
  };
  const arms = post.arms ?? [];
  const unit = (degrees: number): [number, number] => [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  let top = 2.5;
  if (post.walkers) return { faces, posts: [0], height: top, radius: POST };
  if (post.marker && arms.length) {
    // one little plate for whoever comes along each arm, with the way the route goes on from here
    for (const [i, [degrees]] of arms.slice(0, 3).entries()) {
      const [x, z] = unit(degrees);
      const [hx, hz] = [-x, -z];
      const ahead = arms.filter((_, j) => j !== i).map(([d]) => unit(d)).map(([u, v]) => ({ on: u * hx + v * hz, right: v * hx - u * hz })).sort((a, b) => b.on - a.on)[0];
      const way = !ahead || ahead.on > 0.82 ? 'up' : ahead.right > 0 ? 'right' : 'left';
      // two that look in opposite directions hang back to back
      const [fx, fz] = unit(arms[0]![0]);
      const y = 2.3 - (i === 1 && x * fx + z * fz < -0.82 ? 0 : i) * 0.31;
      plate('cyc:rim', x, z, y, 0, POST + SHEET / 2, { model: 'box', deep: SHEET });
      plate(`cyc:way:${way}`, x, z, y, 0, POST + SHEET + 0.001, { model: 'front' });
    }
  } else if (arms.some(([, rows]) => rows.length)) {
    // hung from zero downwards first, each direction as high as those near it leave room; then lifted as a whole
    const hung: { degrees: number; upper: number; lower: number; arm: Arm }[] = [];
    for (const arm of arms) {
      const [degrees, rows, numbers = [], routes = []] = arm;
      if (!rows.length) continue;
      const n = boards(rows).length;
      const tall = n * HIGH + (n - 1) * GAP + (numbers.length + routes.length ? INSERT : 0);
      let upper = 0;
      for (const o of [...hung].sort((a, b) => b.upper - a.upper)) {
        const near = Math.abs(((((o.degrees - degrees) % 360) + 540) % 360) - 180) < APART;
        if (near && upper > o.lower && upper - tall < o.upper) upper = o.lower - GAP;
      }
      hung.push({ degrees, upper, lower: upper - tall, arm });
    }
    top = Math.max(TOP, LOW - Math.min(...hung.map((h) => h.lower)));
    for (const { degrees, upper, arm: [, rows, numbers = [], routes = []] } of hung) {
      const [x, z] = unit(degrees);
      /** Its two sides: the first shows the arm to the left, the second to the right. */
      const sides = [[z, -x, 1], [-z, x, -1]] as const;
      const list = boards(rows);
      let high = top + upper;
      for (const lines of list) {
        const middle = high - ROW;
        plate('cyc:rim', z, -x, middle, FROM + WIDE / 2, 0, { model: 'box', deep: THICK, wide: WIDE, tall: HIGH });
        // two clamps round the post that hold the board's end
        for (const y of [high - 0.035, high - HIGH + 0.035]) plate('cyc:clamp', z, -x, y, 0.016, 0, { model: 'box', deep: 0.078 });
        for (const [nx, nz, s] of sides) {
          const off = THICK / 2 + 0.001;
          // metres along the arm from the post: the pointed end is at the far end on both sides
          const [name, km] = s > 0 ? [FROM + KM + NAME / 2, FROM + KM / 2] : [FROM + NAME / 2, FROM + NAME + KM / 2];
          for (const i of [0, 1]) {
            const y = high - ROW * (i + 0.5);
            const row = lines[i];
            plate(row ? `cyc:name:${row[0]}` : 'cyc:blank', nx, nz, y, s * name, off, { model: 'front' });
            plate(row ? `cyc:km:${kilometres(row[1])}` : 'cyc:blank:km', nx, nz, y, s * km, off, { model: 'front' });
          }
          plate(`cyc:end:${s > 0 ? 'l' : 'r'}`, nx, nz, middle, s * (FROM + NAME + KM + END / 2), off, { model: 'front' });
          plate('cyc:frame', nx, nz, middle, s * (FROM + WIDE / 2), off + 0.002, { model: 'front' });
        }
        high -= HIGH + GAP;
      }
      // slid in under the lowest board from its pointed end: the next junction first, then the themed routes
      const under = [...numbers.map((n) => `cyc:next:${n}`), ...routes.map((r) => `cyc:route:${r}`)].slice(0, INSERTS);
      for (const [i, cell] of under.entries()) {
        for (const [nx, nz, s] of sides) plate(cell, nx, nz, high + GAP - INSERT / 2, s * (FROM + WIDE - INSERT * (i + 0.5)), 0.004, { model: 'front' });
      }
    }
    if (post.number) {
      both(`cyc:node:${post.number}`, top + 0.17, POST + 0.006);
      top += 0.32;
    }
  } else {
    // nothing is mapped to go from here: the plate of the network and no words
    both(post.number ? `cyc:node:${post.number}` : 'cyc:bike', 2.3, POST + 0.006);
  }
  return { faces, posts: [0], height: top, radius: POST };
}
