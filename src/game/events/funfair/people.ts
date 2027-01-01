// Who is at the fair: sellers and customers at the booths, those who wait and look at the rides, and the tables of the beer tent.
import type { Reveller } from '../shared/crowd';
import { atStalls, KINDS } from '../fishmarket/people';
import type { Stall } from '../fishmarket/stalls';
import { dice } from './booths';
import { at, isBooth, STANDS, TABLES, WHEEL, type Stand } from './plan';

/** Height of the hips in the sitting movement, and of a bench. */
const HIPS = 0.47;
const BENCH = 0.46;

const somebody = (i: number): Pick<Reveller, 'kind' | 'size' | 'pace' | 'chance'> => ({ kind: KINDS[Math.floor(dice(i, 11) * KINDS.length)]!, size: 0.94 + dice(i, 12) * 0.1, pace: 0.8 + dice(i, 13) * 0.4, chance: dice(i, 14) });
const wear = (i: number): string => (dice(i, 15) < 0.45 ? 'own' : dice(i, 15) < 0.85 ? 'summer' : 'shopping');

/** `can`: the booth whose counter stays free for the player. */
export function visitors(ground: (x: number, z: number) => number, can: string): Reveller[] {
  const out: Reveller[] = atStalls(STANDS.filter((q) => isBooth(q.kind) && q.id !== can).map((q): Stall => ({ kind: 'van', x: q.x, z: q.z, heading: q.heading })), ground);
  const put = (q: Stand, n: number, u: number, w: number, turn: number, more: Partial<Reveller> = {}): void => {
    const p = at(q, u, w);
    out.push({ ...somebody(n), ...p, y: ground(p.x, p.z), heading: q.heading + turn, costume: wear(n), move: dice(n, 16) < 0.35 ? 'talks' : dice(n, 16) < 0.55 ? 'eats' : 'idle', ...more });
  };
  STANDS.forEach((q, i) => {
    const n = 2000 + i * 100;
    if (q.id === can) {
      // the showman beside his cans, lookers-on at the corners
      put(q, n, -1.35, -0.75, -0.3, { y: ground(q.x, q.z) + 0.5, costume: 'seller', move: 'sells' });
      for (const [k, [u, w]] of [[-2.5, 1.7], [-3.1, 2.3], [2.4, 1.6], [3, 2.2]].entries()) put(q, n + 1 + k, u!, w!, Math.PI + (u! < 0 ? -0.5 : 0.5), { move: k % 2 ? 'clap' : 'idle' });
    } else if (q.kind === 'tent') {
      TABLES.forEach(([u, w], t) => {
        for (const e of [-1, 1]) for (const a of [-0.45, 0.45]) {
          const k = n + t * 4 + (e + 1) + (a > 0 ? 1 : 0);
          const p = at(q, u + a, w + e * 0.66);
          // they look at each other over the table
          if (dice(k, 17) < 0.72) out.push({ ...somebody(k), ...p, y: ground(p.x, p.z) + BENCH - HIPS, heading: q.heading + (e > 0 ? Math.PI : 0), costume: wear(k), move: 'sit' });
        }
      });
    } else if (!isBooth(q.kind)) {
      // rows that wait or look up; at the wheel beside the way to its steps
      const wide = q.kind === 'wheel' ? 4 : 3;
      for (let k = 0; k < 9; k++) {
        const u = q.kind === 'wheel' ? 2.6 + (k % 4) * 0.75 : -wide + dice(n + k, 1) * 2 * wide;
        put(q, n + k, u, q.kind === 'wheel' ? -1.2 - Math.floor(k / 4) * 0.8 : 0.9 + dice(n + k, 2) * 1.6, Math.PI + (dice(n + k, 3) - 0.5) * 0.8);
      }
    }
  });
  return out;
}

/** Where one gets on the wheel: before the steps, in its frame. */
export const STEPS = { u: 0, w: -WHEEL.back + 6.9 };
