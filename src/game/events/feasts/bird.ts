// Shooting the wooden bird: who shoots in turn at which piece, how the sight moves, and when a piece comes down. Pure rules;
// lengths in metres in the plane of the bird, its middle at (0, 0), x to the right, y up, as the shooter sees it.
import { dice } from './pieces';

export type Piece = 'head' | 'right' | 'left' | 'tail' | 'body';
/** In this order; only the piece whose turn it is comes down. Whoever takes the body is king. */
export const ORDER: readonly Piece[] = ['head', 'right', 'left', 'tail', 'body'];
interface Target {
  /** Where it is fastened, how far beside that a shot still tells, and what it bears. */
  at: readonly [number, number];
  reach: number;
  holds: number;
}
export const PIECES: Readonly<Record<Piece, Target>> = {
  head: { at: [0, 0.4], reach: 0.1, holds: 4 },
  right: { at: [0.3, 0.1], reach: 0.13, holds: 5 },
  left: { at: [-0.3, 0.1], reach: 0.13, holds: 5 },
  tail: { at: [0, -0.4], reach: 0.12, holds: 5 },
  body: { at: [0, 0], reach: 0.15, holds: 9 },
};
/** Metres the wind carries a shot at full strength. */
export const DRIFT = 0.11;
/** Seconds one can hold one's breath, and until it is back. */
const HOLDS = 3.5;
const RESTS = 4;

export interface Shot {
  by: number;
  piece: Piece;
  at: readonly [number, number];
  /** 0 = beside it, 1 = it tells, 2 = right on the pin. */
  worth: 0 | 1 | 2;
  /** The piece comes down. */
  falls: boolean;
}

/** What a shot at this place does to a piece. */
export function worth(piece: Piece, x: number, y: number): 0 | 1 | 2 {
  const { at, reach } = PIECES[piece];
  const off = Math.hypot(x - at[0], y - at[1]);
  return off < reach * 0.38 ? 2 : off < reach ? 1 : 0;
}

export class BirdShoot {
  /** Whose turn it is; 0 = the player. */
  turn = 0;
  /** What the piece still bears. */
  left = PIECES.head.holds;
  private step = 0;
  /** Who has which piece. */
  readonly taken: Partial<Record<Piece, number>> = {};
  shots = 0;
  private random: () => number;

  /** `skill` 0..1 per rival. */
  constructor(readonly rivals: readonly number[], seed = 7) {
    this.random = dice(seed);
  }

  /** The piece that is shot at now; null = the bird is down. */
  get piece(): Piece | null {
    return ORDER[this.step] ?? null;
  }
  get king(): number | null {
    return this.taken.body ?? null;
  }

  /** Whoever's turn it is shoots; then it is the next one's. Null = the bird is down. */
  shoot(x: number, y: number): Shot | null {
    const { piece, turn: by } = this;
    if (!piece) return null;
    const w = worth(piece, x, y);
    this.shots++;
    this.left -= w;
    const falls = this.left <= 0;
    if (falls) {
      this.taken[piece] = by;
      this.step++;
      const next = this.piece;
      this.left = next ? PIECES[next].holds : 0;
    }
    this.turn = (by + 1) % (this.rivals.length + 1);
    return { by, piece, at: [x, y], worth: w, falls };
  }

  /** A rival's shot: round the pin, wider the less he can. */
  rival(): Shot | null {
    const { piece, turn } = this;
    if (!piece || turn === 0) return null;
    const { at, reach } = PIECES[piece];
    const wide = reach * (2.5 - 1.5 * this.rivals[turn - 1]!);
    const [a, r] = [this.random() * Math.PI * 2, wide * Math.sqrt(this.random())];
    return this.shoot(at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r);
  }
}

/** The rifle lies on a rest, but breath and pulse still move the sight. */
export class Sight {
  x = 0;
  y = -0.1;
  /** 1 = full of air, 0 = he has to breathe. */
  air = 1;
  private spent = false;
  private calm = 0;
  private t = 0;

  /** `dx`, `dy` = metres the hand moves it; `hold` = he holds his breath. */
  step(dt: number, dx: number, dy: number, hold: boolean): void {
    this.t += dt;
    const holds = hold && !this.spent;
    this.air = Math.max(0, Math.min(1, this.air + (holds ? -dt / HOLDS : dt / RESTS)));
    if (this.air <= 0) this.spent = true;
    else if (!hold) this.spent = false;
    this.calm += ((holds ? 1 : 0) - this.calm) * Math.min(1, dt * 5);
    this.x = Math.max(-0.8, Math.min(0.8, this.x + dx));
    this.y = Math.max(-0.8, Math.min(0.8, this.y + dy));
  }

  /** Where it points: the hand's place and the sway. Out of breath it is worse. */
  get aim(): [number, number] {
    const { t } = this;
    const k = (this.spent ? 1.7 : 1) * (1 - 0.82 * this.calm);
    return [this.x + k * (0.05 * Math.sin(t * 0.9) + 0.022 * Math.sin(t * 2.3 + 1)) + 0.004 * Math.sin(t * 7.1), this.y + k * (0.085 * Math.sin(t * 1.55) + 0.02 * Math.sin(t * 3.1 + 2)) + 0.004 * Math.sin(t * 7.1 + 1)];
  }
}

/** Wind at the bird, −1 (to the left) .. 1: it turns slowly, the flag shows it. */
export const wind = (t: number): number => Math.max(-1, Math.min(1, 0.75 * Math.sin(t * 0.13 + 1) + 0.35 * Math.sin(t * 0.31)));
