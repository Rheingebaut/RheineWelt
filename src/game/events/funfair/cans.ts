// Knocking down cans: six of them in a pyramid, three balls. Pure rules; metres in the plane of the cans, x to the right of whoever
// throws, y up from the shelf, x = 0 in their middle.
import { BALL } from './booths-size';

export const CAN = { r: 0.055, h: 0.13 };
export const BALLS = 3;
/** Three below, two on them, one on top. */
export const CANS: readonly { x: number; y: number; on: readonly number[] }[] = [
  { x: -0.115, y: 0.065, on: [] }, { x: 0, y: 0.065, on: [] }, { x: 0.115, y: 0.065, on: [] },
  { x: -0.0575, y: 0.195, on: [0, 1] }, { x: 0.0575, y: 0.195, on: [1, 2] },
  { x: 0, y: 0.325, on: [3, 4] },
];
/** The middle of the pyramid: what one aims at first. */
export const MIDDLE = 0.195;

export class Cans {
  readonly standing = new Set(CANS.map((_, i) => i));
  left = BALLS;

  get fallen(): number {
    return CANS.length - this.standing.size;
  }
  get done(): boolean {
    return this.left === 0 || this.standing.size === 0;
  }

  /** A ball at this place; the cans that come down: those it touches, and whatever stood on them. */
  throw(x: number, y: number): number[] {
    if (this.done) return [];
    this.left--;
    const down = new Set([...this.standing].filter((i) => touches(CANS[i]!, x, y)));
    // from below upwards, so that one pass is enough
    if (down.size) CANS.forEach((c, i) => void (this.standing.has(i) && c.on.some((k) => down.has(k)) && down.add(i)));
    for (const i of down) this.standing.delete(i);
    return [...down];
  }
}

function touches(c: { x: number; y: number }, x: number, y: number): boolean {
  const [dx, dy] = [Math.max(0, Math.abs(x - c.x) - CAN.r), Math.max(0, Math.abs(y - c.y) - CAN.h / 2)];
  return Math.hypot(dx, dy) < BALL;
}

export interface Prices {
  /** Euros: for three balls, for the first clean shelf of a day, and for every further one of that day. */
  price: number;
  prize: number;
  again: number;
}
/** What the showman pays, in euros. Only a clean shelf counts, and the large prize is paid once a day. */
export const payOut = (fallen: number, wonToday: boolean, p: Prices): number => (fallen < CANS.length ? 0 : wonToday ? p.again : p.prize);
