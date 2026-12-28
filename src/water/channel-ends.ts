// Where a small water goes into a pipe or comes out of one (switch `channelEnds`): a concrete wall across its end with dark
// openings, standing where the bank rises out of the water. Whether one fits is asked of the ground: where the hollow simply goes
// on over the mapped pipe there is none, it would look like a dam. Pure maths, no three.js.
import type { BoxCollision, GroundAt, WaterShape } from '../core/types';
import { causesOf } from './bank-causes';
import type { Cut } from './flat-water';

const FLOWS = new Set(['river', 'canal', 'stream', 'ditch', 'drain']);
/** Metres along the course in which the rising bank is looked for, from the open water to the land. */
const SEARCH = [-9, 6] as const;
const LOOK = 0.25;
/** The bank has to be this high over the water within so many metres behind the wall. */
const BANK = { up: 0.3, within: 2.5 };
/** Opening, wall top and thickness over the water's level, metres (draft 4 of the architect). */
export const WALL = { under: 0.45, top: 0.85, thick: 0.35, foot: -0.7, longest: 2.6, pier: 0.3 };
const WIDEST = 9;

export interface ChannelEnd {
  /** Middle of the wall's front at the water's level. */
  x: number;
  y: number;
  z: number;
  /** Into the bank, length 1. */
  fx: number;
  fz: number;
  /** The water runs into the pipe here (else out of it): it has a grating. */
  inlet: boolean;
  /** Of the water at the wall. */
  width: number;
  /** Wall ends left and right of the middle, its top, the underside of its openings, how far it goes back into the bank. */
  left: number;
  right: number;
  top: number;
  under: number;
  depth: number;
  /** Middle and width of each opening; `pipe`: one round pipe of that diameter instead. */
  openings: [number, number][];
  pipe: number;
}

/** The walls of the ends inside a square. */
export function channelEnds(shapes: readonly WaterShape[], cuts: readonly Cut[], groundAt: GroundAt, tile: { x0: number; z0: number; size: number }): ChannelEnd[] {
  const out: ChannelEnd[] = [];
  const open = shapes.filter((s) => !s.tunnel && !s.modelled && s.line && s.line.length >= 4 && FLOWS.has(s.kind));
  for (const c of causesOf(shapes, [])) {
    if (c.x < tile.x0 || c.z < tile.z0 || c.x >= tile.x0 + tile.size || c.z >= tile.z0 + tile.size) continue;
    let near: Cut | null = null;
    let d = 8;
    for (const k of cuts) {
      const r = Math.hypot(k.x - c.x, k.z - c.z);
      if (r < d) [near, d] = [k, r];
    }
    if (!near) continue;
    const y = near.level;
    // the open water lies on the side of its nearest cross-section
    const inlet = (near.x - c.x) * c.dx + (near.z - c.z) * c.dz < 0;
    const [fx, fz] = inlet ? [c.dx, c.dz] : [-c.dx, -c.dz];
    const up = (a: number, s: number): number => (groundAt(c.x + fx * s - fz * a, c.z + fz * s + fx * a) ?? y - 9) - y;
    const low = (s: number): number => Math.min(up(-0.5, s), up(0, s), up(0.5, s));
    let at = NaN;
    for (let s: number = SEARCH[0]; s < SEARCH[1]; s += LOOK) {
      if (low(s) < -0.05 && low(s + LOOK) >= -0.05 && low(s + BANK.within) > BANK.up && low(s + 4) > BANK.up) at = s;
    }
    if (Number.isNaN(at)) continue;
    // how wide the water is just before the wall
    const side = (way: number): number => {
      let a = 0;
      while (a < WIDEST / 2 && up(way * a, at - 0.8) < 0) a += LOOK;
      return a;
    };
    const mapped = open.reduce((best, s) => {
      const l = s.line!;
      const r = Math.min(Math.hypot(l[0]! - c.x, l[1]! - c.z), Math.hypot(l.at(-2)! - c.x, l.at(-1)! - c.z));
      return r < best.r ? { r, w: s.width ?? 2 } : best;
    }, { r: 1, w: 2 }).w;
    const [l, r] = [side(-1), side(1)];
    const middle = (r - l) / 2;
    const width = Math.max(1, l + r);
    const [mx, mz] = [c.x + fx * at - fz * middle, c.z + fz * at + fx * middle];
    const over = (a: number, s: number): number => (groundAt(mx + fx * s - fz * a, mz + fz * s + fx * a) ?? y - 9) - y;
    const small = mapped < 3 || width < 2.4;
    const land = Math.min(over(0, 2.5), over(0, 4));
    const top = land < 0.75 ? Math.max(0.5, land + 0.1) : small ? 0.75 : WALL.top;
    const under = Math.max(0.15, small ? 0.25 : Math.min(WALL.under, top - 0.35));
    // sideways into the banks, back until the slope has reached its top
    const reach = (way: number): number => {
      const least = width / 2 + 0.3;
      let a = least;
      while (a < least + 1.5 && over(way * a, 0.2) < top - 0.05) a += LOOK;
      return a + 0.2;
    };
    let depth = WALL.thick;
    while (depth < WALL.longest && over(0, depth) < top - 0.04) depth += LOOK;
    const count = small ? 0 : width < 3.8 ? 1 : width <= 6.6 ? 2 : 3;
    const each = count ? (width - WALL.pier * (count - 1)) / count : 0;
    out.push({
      x: mx, y, z: mz, fx, fz, inlet, width, top, under, depth,
      left: reach(-1),
      right: reach(1),
      openings: Array.from({ length: count }, (_, i) => [-width / 2 + each / 2 + i * (each + WALL.pier), each]),
      pipe: small ? (mapped < 1.5 ? 0.6 : 0.8) : 0,
    });
  }
  return out;
}

/** What one bumps into: the wall. */
export const wallOf = (e: ChannelEnd): BoxCollision => {
  const [a, d] = [(e.right - e.left) / 2, e.depth / 2];
  return { x: e.x - e.fz * a + e.fx * d, z: e.z + e.fx * a + e.fz * d, y0: e.y + WALL.foot, y1: e.y + e.top, hx: (e.left + e.right) / 2, hz: d, rotation: Math.atan2(e.fx, e.fz), sort: 'wall' };
};
