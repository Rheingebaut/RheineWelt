// Where a car's lane lies in the track of trams that come towards it: where two carriageways join, the left lane crosses
// over to the other side for a few metres. Whoever stops there stands nose to nose with the tram, and neither gets away.
import type { RailPath } from './path';

const CELL = 4;
const STEP = 1;
/** Metres of height between a track and a lane on another floor. */
const FLOOR = 2.5;
const key = (i: number, j: number): number => i * 1000003 + j;

interface Point {
  x: number;
  z: number;
  y: number;
  ux: number;
  uz: number;
}

export class Oncoming {
  private cells = new Map<number, Point[]>();

  constructor(tracks: readonly RailPath[]) {
    for (const t of tracks) for (let s = 0; s + 1 < t.length; s += STEP) {
      const [p, q] = [t.spot(s), t.spot(s + 1)];
      const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
      const list = this.cells.get(k);
      const at = { x: p.x, z: p.z, y: p.y!, ux: (q.x - p.x) / len, uz: (q.z - p.z) / len };
      if (list) list.push(at);
      else this.cells.set(k, [at]);
    }
  }

  /** Does a tram come towards one who drives here in this direction, with its middle nearer than `room` metres? At most 4. */
  at(x: number, z: number, y: number, ux: number, uz: number, room: number): boolean {
    const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const near = this.cells.get(key(a, b));
      if (near?.some((p) => p.ux * ux + p.uz * uz < -0.85 && Math.hypot(p.x - x, p.z - z) < room && Math.abs(p.y - y) < FLOOR)) return true;
    }
    return false;
  }
}
