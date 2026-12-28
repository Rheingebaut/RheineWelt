// The fire as rules, without a picture: ten roof sectors with heat and timber, the tower and the houses beside them,
// and the water. Pure, so that a test can fight it.
import { BAYS, SECTORS } from './place';

export interface Side {
  /** 0 = untouched, 1 = lost. */
  harm: number;
  /** 1 = soaked: nothing catches. Dries by itself. */
  wet: number;
}
const side = (): Side => ({ harm: 0, wet: 0 });

/** How strongly the bays next to each other, and the two slopes of one bay, light one another, per second. */
const ALONG = 0.008;
const ACROSS = 0.012;
/** A burning sector grows, and eats its timber, per second. */
const GROWS = 0.02;
const EATS = 0.0021;
/** One second of the full jet on one sector. */
const COOLS = 0.3;
const SOAKS = 0.5;
/** What is wet dries, per second; faster beside a fire. */
const DRIES = 0.005;
/** Harm a second to the tower from the two bays beside it, and to a row of houses from its side of the roof. */
const TOWER = 0.0042;
const ROW = 0.0022;
/** Less timber than this and the sector falls in: the vault below takes it. */
export const FALLEN = 0.12;
/** Colder than this counts as out. */
export const OUT = 0.06;

/** Seconds of the full jet in one bit of water (monitor.ts). */
export const FULL = 0.06;

/** Where water goes: a roof sector, the tower, one of the two rows of houses, or nothing useful. */
export type Hit = { sector: number } | { tower: true } | { row: 0 | 1 } | null;

export class RoofFire {
  readonly heat = new Float32Array(SECTORS);
  /** Timber that is left. */
  readonly wood = new Float32Array(SECTORS).fill(1);
  readonly wet = new Float32Array(SECTORS);
  readonly tower = side();
  /** The houses to the west and to the east. */
  readonly rows = [side(), side()] as const;
  time = 0;

  constructor() {
    // it begins in the ridge of the nave, on the western side
    this.heat[2] = 0.5;
    this.heat[3] = 0.25;
    this.heat[4] = 0.2;
  }

  /** `jets`: what each jet does this moment, 1 = the full stream of a monitor. */
  step(dt: number, jets: readonly { on: Hit; power: number }[] = []): void {
    const { heat, wood, wet } = this;
    this.time += dt;
    const before = Float32Array.from(heat);
    for (let i = 0; i < SECTORS; i++) {
      const bay = i >> 1;
      const from = (n: number, k: number): number => (n >= 0 && n < SECTORS ? Math.max(0, before[n]! - 0.25) * k : 0);
      const lit = from(i - 2, bay > 0 ? ALONG : 0) + from(i + 2, bay < BAYS - 1 ? ALONG : 0) + from(i ^ 1, ACROSS);
      const h = before[i]!;
      const dry = 1 - wet[i]!;
      const left = Math.min(1, wood[i]! * 3);
      heat[i] = Math.max(0, Math.min(left, h + dt * dry * left * (lit + (h > OUT ? GROWS * (0.3 + h) : lit > 0 ? 0 : -0.01))));
      wood[i] = Math.max(0, wood[i]! - dt * EATS * h * (0.6 + 0.8 * h));
      wet[i] = Math.max(0, wet[i]! - dt * DRIES * (1 + h));
    }
    const near = (heat[0]! + heat[1]!) / 2;
    const { tower } = this;
    tower.harm = Math.min(1, tower.harm + dt * TOWER * near * (1 - tower.wet));
    tower.wet = Math.max(0, tower.wet - dt * DRIES * (1 + near));
    for (const [n, r] of this.rows.entries()) {
      let hot = 0;
      for (let b = 0; b < BAYS; b++) hot += heat[b * 2 + n]! / BAYS;
      r.harm = Math.min(1, r.harm + dt * ROW * hot * (1 - r.wet));
      r.wet = Math.max(0, r.wet - dt * DRIES);
    }
    for (const { on, power } of jets) this.water(on, power * dt);
  }

  /** Water arrives: `amount` = seconds of the full jet. */
  water(on: Hit, amount: number): void {
    if (!on || amount <= 0) return;
    if ('sector' in on) {
      const i = on.sector;
      this.heat[i] = Math.max(0, this.heat[i]! - COOLS * amount);
      this.wet[i] = Math.min(1, this.wet[i]! + SOAKS * amount * 0.4);
      return;
    }
    const s = 'tower' in on ? this.tower : this.rows[on.row];
    s.wet = Math.min(1, s.wet + SOAKS * amount);
  }

  /** The hottest sector of one side, for the crew that stands there. */
  hottest(east: boolean): number {
    let best = east ? 1 : 0;
    for (let i = best; i < SECTORS; i += 2) if (this.heat[i]! > this.heat[best]!) best = i;
    return best;
  }

  get out(): boolean {
    return this.heat.every((h) => h < OUT);
  }

  /** Shares 0 … 1 of what still stands. */
  saved(): { roof: number; tower: number; vaults: number; rows: number } {
    const roof = this.wood.reduce((a, b) => a + b, 0) / SECTORS;
    const fallen = this.wood.reduce((n, w) => n + (w < FALLEN ? 1 : 0), 0) / SECTORS;
    return { roof, tower: 1 - this.tower.harm, vaults: 1 - fallen, rows: 1 - (this.rows[0].harm + this.rows[1].harm) / 2 };
  }

  /** Points out of 100: the tower counts most, the roof was nearly lost before anybody came. */
  points(): number {
    const s = this.saved();
    return Math.round(35 * s.tower + 25 * s.roof + 20 * s.vaults + 20 * s.rows);
  }
}
