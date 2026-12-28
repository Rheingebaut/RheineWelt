// What stands on the posts of the cycle network (switch `cycleSigns`): red on white, as the Radverkehrsnetz NRW signs it,
// drawn by the game. Which post shows what comes from the map (regions/<id>/content/cycle.json, made by
// tools/signs/cycle.py). Pure: the plates of a post and where each word is on the picture; cycle-atlas.ts draws it.
import type { Placed } from './catalogue';
import type { SignCell } from './sign-facts';

/** A direction: degrees from east towards south, its destinations (name, kilometres) nearest first, junction numbers that way. */
type Arm = [number, [string, number][], string[]?];
export interface CyclePost {
  /** A small route plate between the signposts, without destinations. */
  marker?: number;
  /** A signpost for walkers only: no cycle boards. */
  walkers?: number;
  /** Number of the junction of the node network where the post stands. */
  number?: string;
  arms?: Arm[];
  /** Names of themed routes through here. */
  routes?: string[];
}
export interface CycleData {
  /** Day of the newest thing in the map extract. */
  extract: string;
  posts: Record<string, CyclePost>;
}
export interface CycleBook {
  posts: CycleData['posts'];
  /** As the other signs: metres, then the place on the picture. */
  cells: Record<string, SignCell>;
  /** The picture, in pixels. */
  size: [number, number];
}

/** Metres: a board is a name, the distance and the pointed end. */
const NAME = 0.6;
const KM = 0.22;
const END = 0.18;
const ROW = 0.125;
const WIDE = NAME + KM + END;
/** From the middle of the post to where a board begins, and between two boards. */
const FROM = 0.05;
const GAP = 0.04;
/** Upper edge of the highest board. */
const TOP = 2.85;
const POST = 0.03;
/** Pixels per metre of the picture, and between two cells. */
export const PX = 320;
const PAD = 4;

export const kilometres = (km: number): string => `${km.toFixed(1).replace('.', ',')} km`;

/** Width and height of a cell in metres, by its name (`cyc:<kind>:<words>`). */
function sizeOf(cell: string): [number, number] {
  const kind = cell.split(':')[1];
  if (kind === 'name') return [NAME, ROW];
  if (kind === 'km') return [KM, ROW];
  if (kind === 'route') return [0.6, 0.09];
  if (kind === 'red') return [WIDE, 0.01];
  if (kind === 'node' || kind === 'way' || kind === 'bike') return [0.3, 0.3];
  return [END, ROW]; // arrow, small bicycle, number beside a board, blank
}

/** Every cell there is a post for, in rows of one height, the highest first. Same content, same picture. */
export function cycleBook(data: CycleData): CycleBook {
  const names = new Set<string>(['cyc:red', 'cyc:blank', 'cyc:small', 'cyc:arrow:l', 'cyc:arrow:r', 'cyc:bike', 'cyc:way:up', 'cyc:way:left', 'cyc:way:right']);
  for (const post of Object.values(data.posts)) {
    for (const [, rows, numbers] of post.arms ?? []) {
      for (const [name, km] of rows) names.add(`cyc:name:${name}`).add(`cyc:km:${kilometres(km)}`);
      for (const n of numbers ?? []) names.add(`cyc:number:${n}`);
    }
    for (const r of post.routes ?? []) names.add(`cyc:route:${r}`);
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
  return { posts: data.posts, cells, size: [width, height] };
}

type Faces = NonNullable<Placed['signs']>['faces'];

/** The plates of one post that stands turned by `rotation`. */
export function postSigns(post: CyclePost, rotation: number): NonNullable<Placed['signs']> {
  const faces: Faces = [];
  /** A plate that looks towards (nx, nz), `aside` metres to its own +x, `off` metres in front of the post's middle. */
  const plate = (cell: string, nx: number, nz: number, y: number, aside: number, off: number): void =>
    void faces.push({ cell, y, aside, off: -off, turn: Math.atan2(-nx, -nz) - rotation, go: [-nx, -nz] });
  /** The same plate seen from both sides. */
  const both = (cell: string, y: number, off: number): void => {
    for (const s of [1, -1]) plate(cell, -Math.sin(rotation) * s, -Math.cos(rotation) * s, y, 0, off);
  };
  const arms = post.arms ?? [];
  const unit = (degrees: number): [number, number] => [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  let top = 2.5;
  /** Where the plates of the route names begin, under all else. */
  let below = 2.15;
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
      plate(`cyc:way:${way}`, x, z, y, 0, POST + 0.006);
      below = Math.min(below, y - 0.15);
    }
  } else if (arms.some(([, rows]) => rows.length)) {
    let high = TOP;
    for (const [degrees, rows, numbers = []] of arms) {
      if (!rows.length) continue;
      const [x, z] = unit(degrees);
      // the two sides of one board: the first shows the arm to the left, the second to the right
      for (const [nx, nz, left] of [[z, -x, true], [-z, x, false]] as const) {
        const s = left ? 1 : -1;
        // metres along the arm from the post: the pointed end is at the far end on both sides
        const [name, km, end] = [left ? FROM + KM + NAME / 2 : FROM + NAME / 2, left ? FROM + KM / 2 : FROM + NAME + KM / 2, FROM + NAME + KM + END / 2];
        const ends = [`cyc:arrow:${left ? 'l' : 'r'}`, ...(numbers.length ? numbers.map((n) => `cyc:number:${n}`) : ['cyc:small'])];
        const lines = Math.max(rows.length, ends.length);
        for (let i = 0; i < lines; i++) {
          const y = high - ROW * (i + 0.5);
          const row = rows[i];
          plate(row ? `cyc:name:${row[0]}` : 'cyc:blank', nx, nz, y, s * name, 0.006);
          plate(row ? `cyc:km:${kilometres(row[1])}` : 'cyc:blank', nx, nz, y, s * km, 0.006);
          plate(ends[i] ?? 'cyc:blank', nx, nz, y, s * end, 0.006);
        }
        for (const y of [high - 0.005, high - ROW * lines + 0.005]) plate('cyc:red', nx, nz, y, s * (FROM + WIDE / 2), 0.008);
      }
      high -= ROW * Math.max(rows.length, 1 + Math.max(1, numbers.length)) + GAP;
    }
    top = TOP;
    below = high;
    if (post.number) {
      both(`cyc:node:${post.number}`, TOP + 0.17, POST + 0.006);
      top = TOP + 0.32;
    }
  } else {
    // nothing is mapped to go from here: the plate of the network and no words
    both(post.number ? `cyc:node:${post.number}` : 'cyc:bike', 2.3, POST + 0.006);
    below = 2.14;
  }
  for (const [i, r] of (post.routes ?? []).entries()) both(`cyc:route:${r}`, below - 0.05 - i * 0.095, POST + 0.008);
  return { faces, posts: [0], height: top, radius: POST };
}
