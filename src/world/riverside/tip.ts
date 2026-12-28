// The point between river and harbour: loose stones on the slope of the surveyed ground, a kerb and a railing along its top.
// The ground stays as it is; only what lies on it is drawn.
import DATA from '@region/content/riverside/harbour-point.json';
import { isOn } from '../../core/switches';
import type { BoxCollision } from '../../core/types';
import { sampleTile, type HeightTile } from '../heightgrid';
import type { NearFiles } from '../tiles/near';
import { without } from './bank';
import { P, plain } from './build';
import { DECK, LANDING } from './marina';
import type { Shape, V } from './shape';
import { NO_LID } from './tube';

const ROWS = 16;
/** Metres the river falls at most below the survey. */
const LOWEST = -3.57;
/** Metres past the foot of the slope on which stones lie just over the water: the strip of shore there is under them. */
const SHELF = 5.5;
/** The rows past the foot of the slope: metres beyond it, and height over the surveyed water; the last lies under the lowest one. */
const OUTER = [[SHELF / 2, 0.14], [SHELF, 0.14], [SHELF + 1.5, -0.9], [SHELF + 2.6, -3.3], [SHELF + 4.2, -4.8]] as const;
const INNER = ROWS - OUTER.length;
/** Metres to either side of the gangway in which the stones lie lower, and what it needs over them. */
const [BESIDE, CLEAR] = [3, 0.4];

/** How high stones may lie at (x, z), so that the gangway rides over them with the river at its lowest. */
function under(x: number, z: number): number {
  const [dx, dz] = [x - LANDING.x, z - LANDING.z];
  if (Math.abs(dz * LANDING.ux - dx * LANDING.uz) > BESIDE) return Infinity;
  const s = Math.min(1, Math.max(0, (dx * LANDING.ux + dz * LANDING.uz) / LANDING.foot));
  return LANDING.quay + (DATA.level + LOWEST + DECK - LANDING.quay) * s - CLEAR;
}

export class Tip {
  before: HeightTile | null = null;
  readonly lid = NO_LID;
  constructor(readonly data: typeof DATA) {}

  edit(f: NearFiles, before: HeightTile): void {
    this.before = before;
    // the map's plants on the stones go
    const on = (r: { x: number; z: number }): boolean => this.data.crest.some(([x, z], i) => {
      const [fx, fz] = this.data.foot[i]!;
      const [dx, dz] = [fx! - x!, fz! - z!];
      const t = ((r.x - x!) * dx + (r.z - z!) * dz) / (dx * dx + dz * dz || 1);
      return t > -0.05 && t < 1.3 && Math.hypot(x! + dx * t - r.x, z! + dz * t - r.z) < 1.6;
    });
    if (f.road) f.road.solid = without(f.road.solid, [this.old]);
    if (f.walls) f.walls = without(f.walls, [this.old]);
    f.trees = f.trees.filter((r) => !on(r));
    f.shrubs = f.shrubs.filter((r) => !on(r));
  }

  private y(x: number, z: number): number {
    const y = this.before && sampleTile(this.before, x, z);
    return y !== null && Number.isFinite(y) ? y : this.data.level;
  }

  /** Corner of the stones that stay: under the gangway they lie lower. */
  stone(i: number, k: number): V {
    const [x, y, z] = this.whole(i, k);
    return [x, Math.min(y, under(x, z)), z];
  }

  /**
   * The stones that lie there with the river as surveyed, where the lasting ones are lower: they hide the strip of shore at the water, and
   * belong to the gangway's mesh, so that they sink out of its way when the river falls.
   */
  drawSinking(m: Shape, back: (v: V) => V): void {
    m.warp = back;
    for (let i = 0; i + 1 < this.data.crest.length; i++) for (let k = 0; k + 1 < ROWS; k++) {
      const at = [[i, k], [i, k + 1], [i + 1, k + 1], [i + 1, k]] as const;
      if (at.every(([a, b]) => this.stone(a, b)[1] === this.whole(a, b)[1])) continue;
      const q = at.map(([a, b]) => this.whole(a, b)) as [V, V, V, V];
      m.quad(q[0], q[1], q[2], q[3], P.rocks);
    }
    m.warp = (v) => v;
  }

  /** Corner of the slope: `i` along the crest, `k` rows down. */
  private whole(i: number, k: number): V {
    const [c, f] = [this.data.crest[i]!, this.data.foot[i]!];
    const long = Math.hypot(f[0]! - c[0]!, f[1]! - c[1]!) || 1;
    const out = OUTER[k - INNER];
    const t = out ? 1 + out[0] / long : k / (INNER - 1);
    const [x, z] = [c[0]! + (f[0]! - c[0]!) * t, c[1]! + (f[1]! - c[1]!) * t];
    if (out) return [x, this.data.level + out[1], z];
    const bump = k ? 0.12 * Math.sin(i * 2.7 + k * 1.9) * Math.sin(i * 1.1 - k * 3.1) : 0;
    // the ground round it as well: between two corners it may bulge
    let y = this.data.level;
    for (const [u, v] of k ? [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]] as const : [[0, 0]] as const) y = Math.max(y, this.y(x + u, z + v));
    return [x, y + 0.2 + bump, z];
  }

  /** The stones past the foot, `i` along the crest: where a place `d` metres beyond it is, and their heights over the water there. */
  outside(i: number): { at(d: number): [number, number]; stones: readonly (readonly [number, number])[] } {
    const [a, t] = [Math.min(Math.floor(i), this.data.crest.length - 2), i - Math.min(Math.floor(i), this.data.crest.length - 2)];
    const on = (line: number[][], k: 0 | 1): number => line[a]![k]! * (1 - t) + line[a + 1]![k]! * t;
    const [cx, cz, fx, fz] = [on(this.data.crest, 0), on(this.data.crest, 1), on(this.data.foot, 0), on(this.data.foot, 1)];
    const long = Math.hypot(fx - cx, fz - cz) || 1;
    return { at: (d) => [fx + ((fx - cx) / long) * d, fz + ((fz - cz) / long) * d], stones: OUTER.map(([d], k) => [d, this.stone(a, INNER + k)[1] * (1 - t) + this.stone(a + 1, INNER + k)[1] * t - this.data.level] as const) };
  }

  draw(m: Shape, back: (v: V) => V): void {
    m.warp = back;
    const n = this.data.crest.length;
    for (let i = 0; i + 1 < n; i++) {
      for (let k = 0; k + 1 < ROWS; k++) {
        const q = [this.stone(i, k), this.stone(i, k + 1), this.stone(i + 1, k + 1), this.stone(i + 1, k)] as const;
        m.quad(q[0], q[1], q[2], q[3], P.rocks);
      }
      const inward = (j: number, by: number, h: number): V => {
        const [c, f] = [this.data.crest[j]!, this.data.foot[j]!];
        const l = Math.hypot(f[0]! - c[0]!, f[1]! - c[1]!) || 1;
        const [x, z] = [c[0]! - ((f[0]! - c[0]!) / l) * by, c[1]! - ((f[1]! - c[1]!) / l) * by];
        return [x, this.top(j) + h, z];
      };
      const [a, b] = [i, i + 1];
      m.quad(inward(a, 0.5, 0.12), inward(a, -0.05, 0.12), inward(b, -0.05, 0.12), inward(b, 0.5, 0.12), P.pale);
      m.quad(inward(a, -0.05, -0.5), inward(b, -0.05, -0.5), inward(b, -0.05, 0.12), inward(a, -0.05, 0.12), P.pale);
      m.quad(inward(b, 0.5, -0.4), inward(a, 0.5, -0.4), inward(a, 0.5, 0.12), inward(b, 0.5, 0.12), P.pale);
      if (!this.gap(i)) for (const h of [0.45, 0.75, 1.1]) m.rod(inward(a, 0.22, h), inward(b, 0.22, h), h > 1 ? 0.03 : 0.018, plain('#767d80'), h > 1 ? 6 : 4);
      m.rod(inward(a, 0.22, 0.1), inward(a, 0.22, 1.1), 0.026, plain('#767d80'), 5);
    }
    m.warp = (v) => v;
  }

  /** Height of the kerb's ground: the higher one of the slope's edge and a step behind it. */
  private top(i: number): number {
    const [c, f] = [this.data.crest[i]!, this.data.foot[i]!];
    const l = Math.hypot(f[0]! - c[0]!, f[1]! - c[1]!) || 1;
    return Math.max(this.y(c[0]!, c[1]!), this.y(c[0]! - ((f[0]! - c[0]!) / l) * 0.6, c[1]! - ((f[1]! - c[1]!) / l) * 0.6));
  }

  /** Here the gangway begins. */
  private gap(i: number): boolean {
    const [a, b] = [this.data.crest[i]!, this.data.crest[i + 1]!];
    return Math.hypot((a[0]! + b[0]!) / 2 - LANDING.x, (a[1]! + b[1]!) / 2 - LANDING.z) < 0.6;
  }

  /** The map's own gangway goes, which stood fixed over the water: its outline. */
  readonly old: [number, number][] = ([[-2, -2.3], [LANDING.foot + 3, -2.3], [LANDING.foot + 3, 2.3], [-2, 2.3]] as const).map(([s, d]) => [LANDING.x + LANDING.ux * s - LANDING.uz * d, LANDING.z + LANDING.uz * s + LANDING.ux * d]);

  /** The strip along the foot of the slope in which the map's band of gravel at the water lies: under our stones it goes. */
  get shore(): [number, number][] {
    const n = this.data.crest.length;
    const line = (d: number): [number, number][] => Array.from({ length: n }, (_, i) => this.outside(i).at(d));
    return [...line(-3), ...line(SHELF).reverse()];
  }

  things(): BoxCollision[] {
    return this.data.crest.slice(1).flatMap((b, i) => {
      if (this.gap(i)) return [];
      const a = this.data.crest[i]!;
      const y = Math.min(this.top(i), this.top(i + 1));
      return { x: (a[0]! + b[0]!) / 2, z: (a[1]! + b[1]!) / 2, y0: y - 0.3, y1: y + 1.1, hx: Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) / 2, hz: 0.1, rotation: Math.atan2(a[1]! - b[1]!, b[0]! - a[0]!) };
    });
  }
}

let made: Tip | null = null;
export const tips = (): readonly Tip[] => (isOn('riverside') ? [(made ??= new Tip(DATA))] : []);
export const tipsIn = (tile: string): readonly Tip[] => tips().filter((o) => o.data.tile === tile);
