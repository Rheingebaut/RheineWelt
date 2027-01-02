// Speed cameras: whom one catches, and at what height it stands. Pure.
import { headingToDir } from '../../core/coords';
import type { RoadLine } from '../../core/types';

/** One entry of content/speed-cameras.json; the fields are explained in tools/traffic/speed_cameras.py. */
export interface SpeedCamera {
  id: string;
  x: number;
  z: number;
  road: string;
  kind: 'column' | 'box' | 'tunnel';
  watches: 'speed' | 'red' | 'both';
  /** Headings of the cars it catches. */
  catches: number[];
  /** Heading its front looks. */
  turn: number;
  /** km/h; missing where only the red light is watched. */
  limit?: number;
  bridge?: boolean;
}

export const TRAP = {
  /** Metres before the camera at which the speed is taken: the driver still has the flash in front of them. */
  before: 14,
  /** Metres to either side of the camera: the widest carriageway with its lanes. */
  aside: 22,
  /** Metres between the wheels and the foot of the camera: a street on another storey is farther away. */
  storey: 3,
  /** km/h that are let go, as real ones do. */
  grace: 3,
  /** The car runs within this angle (cosine) of the road. */
  along: 0.7,
  /** Seconds before the same camera flashes again. */
  rest: 6,
};

export interface Drive {
  x: number;
  /** Height of the wheels. */
  y: number;
  z: number;
  vx: number;
  vz: number;
}
export interface Shot {
  kmh: number;
  limit: number;
}

/** Was this car caught on its way from `a` to `b`, one step later? `foot` = height of the road at the camera. */
export function caught(c: SpeedCamera, foot: number, a: Drive, b: Drive): Shot | null {
  if (c.limit === undefined || c.watches === 'red' || Math.abs(b.y - foot) > TRAP.storey) return null;
  const speed = Math.hypot(b.vx, b.vz);
  const kmh = Math.round(speed * 3.6);
  if (kmh <= c.limit + TRAP.grace) return null;
  for (const heading of c.catches) {
    const d = headingToDir(heading);
    const on = (p: Drive): number => (p.x - c.x) * d.x + (p.z - c.z) * d.z + TRAP.before;
    if (on(a) > 0 || on(b) <= 0) continue;
    if ((b.vx * d.x + b.vz * d.z) / speed < TRAP.along) continue;
    if (Math.abs((b.x - c.x) * d.z - (b.z - c.z) * d.x) <= TRAP.aside) return { kmh, limit: c.limit };
  }
  return null;
}

/** What the heights are asked from: the terrain (dug out down to the floor of a tunnel), and the highest thing to stand on that is not a storey above `from`. */
export interface Heights {
  groundAt(x: number, z: number): number | null;
  standAt(x: number, z: number, from?: number): number | null;
  /** The highest solid thing (house, bridge, floor of a tunnel), or the highest lower than `below`. `standAt` does not know the decks. */
  solidTop(x: number, z: number, below?: number): number | null;
  /** The road whose carriageway is at this height. */
  roadAt(x: number, y: number, z: number): RoadLine | null;
}

/** Does this road, at the piece nearest to the camera, run the way of the cars it catches? */
function runsHere(c: SpeedCamera, r: RoadLine): boolean {
  let [best, cos] = [Infinity, 0];
  for (let i = 0; i + 3 < r.line.length; i += 2) {
    const [ax, az] = [r.line[i]!, r.line[i + 1]!];
    const [dx, dz] = [r.line[i + 2]! - ax, r.line[i + 3]! - az];
    const long = Math.hypot(dx, dz) || 1;
    const t = Math.min(1, Math.max(0, ((c.x - ax) * dx + (c.z - az) * dz) / (long * long)));
    const away = Math.hypot(ax + dx * t - c.x, az + dz * t - c.z);
    if (away >= best) continue;
    const d = headingToDir(c.catches[0]!);
    best = away;
    cos = ((dx * d.x + dz * d.z) / long) * (r.onewayReversed ? -1 : 1);
  }
  return cos > TRAP.along;
}

/** No road is laid higher than this above the terrain; a guard rail is. */
const LAID = 0.7;

/** Height of the road a camera belongs to: on a bridge the deck, otherwise what lies on the ground, also under a bridge. Tunnels can lie one over the other: there it is the one that runs the way of its cars. */
export function footOf(c: SpeedCamera, h: Heights): number | null {
  const ground = h.groundAt(c.x, c.z);
  if (ground === null) return null;
  if (c.bridge) {
    const deck = h.solidTop(c.x, c.z);
    return deck !== null && deck > ground + 2 ? deck : null; // not there (yet): better none than one in the water
  }
  if (c.kind !== 'tunnel') {
    // a road can be laid up to half a metre above the terrain: its surface is a solid of its own
    const stand = h.standAt(c.x, c.z, ground);
    const laid = h.solidTop(c.x, c.z, ground + LAID);
    return stand !== null && laid !== null && laid > stand && laid < ground + LAID - 0.01 ? laid : stand;
  }
  for (let y = h.solidTop(c.x, c.z); y !== null && y > ground - 1; y = h.solidTop(c.x, c.z, y - 0.05)) {
    const road = h.roadAt(c.x, y, c.z);
    if (road?.tunnel && runsHere(c, road)) return y;
  }
  return null;
}

/** The housing in a tunnel reaches this far down from its plate; below it a lorry (3.35 m) must fit. */
const HANGS = 1.21;
const ROOM = 3.75;
/** Height of its plate: at the ceiling, or a little into it where the tunnel is too low for the housing and a lorry. */
export const hangAt = (floor: number, ceiling: number): number => Math.max(ceiling, floor + ROOM + HANGS);

/** The burst that blinds whoever is flashed: seconds it stays full, seconds until nothing is left, how much of the picture it covers. */
export const BURST = { full: 0.08, over: 0.25, most: 0.96, behind: 0.45 };
/** In its place where the computer asks for reduced motion: a soft tint. */
export const TINT = { most: 0.16, over: 0.5 };

/** How much of the picture is covered `age` seconds after the flash. `facing` = cosine between the way one looks and the camera. */
export function blinded(age: number, facing: number, calm: boolean): number {
  if (calm) return TINT.most * Math.max(0, 1 - age / TINT.over);
  const t = Math.min(1, Math.max(0, (facing + 0.3) / 1.1));
  const most = BURST.behind + (BURST.most - BURST.behind) * t * t * (3 - 2 * t);
  const left = Math.min(1, Math.max(0, 1 - (age - BURST.full) / (BURST.over - BURST.full)));
  return most * left * left;
}
