// What the campers wear, carry and do, for the crowd that events share (docs/dev/event-crowd.md). Hands stay below the shoulder.
import type { CrowdOptions } from '../../game/events/shared/crowd';
import { costume, type Costume } from '../../game/events/shared/crowd/costumes';
import { cone, lathe, Sewing, tube } from '../../game/events/shared/crowd/wear';
import type { Move } from '../../game/events/shared/crowd/moves';
import { MOVES as BANK } from '../riverside/guests';
import { CHILDREN, KINDS } from './rules';

const TAU = 2 * Math.PI;
export const MOVES: Record<string, Move> = {
  atTable: BANK.atTable!, tells: BANK.tells!, drinks: BANK.drinks!, talks: BANK.talks!, listens: BANK.listens!,
  /** Turns a sausage with the tongs, the other hand on the hip. */
  grills: {
    clip: 'idle', seconds: 2.6,
    arms: (aim, t) => {
      const turn = Math.max(0, Math.sin(t * TAU));
      aim('R_UpperArm', 0.3, -0.85, -0.42), aim('R_Forearm', -0.18 + 0.2 * Math.sin(t * TAU), -0.05 + 0.18 * turn, -0.95);
      aim('L_UpperArm', -0.62, -0.75, 0.1), aim('L_Forearm', 0.7, -0.45, -0.35);
    },
  },
  /** Walks the can along the bed without taking a step. */
  waters: {
    clip: 'idle', seconds: 3.4,
    arms: (aim, t) => {
      const sway = Math.sin(t * TAU);
      aim('R_UpperArm', 0.25 + 0.15 * sway, -0.85, -0.45), aim('R_Forearm', 0.25 * sway, -0.12, -0.95);
      aim('L_UpperArm', -0.25, -0.95, -0.1), aim('L_Forearm', 0.12, -0.8, -0.5);
    },
  },
  /** Badminton, from below: the shuttle is only thought of. */
  plays: {
    clip: 'idle', seconds: 1.5,
    arms: (aim, t) => {
      const hit = Math.max(0, Math.sin(t * TAU)) ** 2;
      aim('R_UpperArm', 0.45 - 0.2 * hit, -0.85 + 0.1 * hit, -0.15 - 0.4 * hit), aim('R_Forearm', 0.5 - 0.6 * hit, -0.35 + 0.5 * hit, -0.75);
      aim('L_UpperArm', -0.5, -0.8, -0.2), aim('L_Forearm', -0.05, -0.2, -0.9);
    },
  },
};

const TOPS: [string, string][] = [['#f1efe9', '#ffffff'], ['#7fa3c7', '#ffffff'], ['#a8322b', '#ffffff'], ['#d9b45a', '#ffffff'], ['#6f8c62', '#ffffff'], ['#d98f9c', '#ffffff'], ['#3d6f8f', '#ffffff'], ['#c9793f', '#ffffff']];
const LEGS: [string, string][] = [['#3d516e', '#ffffff'], ['#8a7a5e', '#ffffff'], ['#5a6a7d', '#ffffff'], ['#b8a888', '#ffffff']];
const plain = (wear: string[]): Costume => costume(TOPS, 'plain', LEGS, 'plain', wear);
const own = (wear: string[]): Costume => costume(['#000000', '#000000'], 'own', ['#000000', '#000000'], 'own', wear);
export const COSTUMES: Record<string, Costume> = {
  own: own([]), ownGlass: own(['beerR']), summer: plain([]), summerGlass: plain(['beerR']), sunhat: plain(['straw']), sunhatGlass: plain(['straw', 'beerR']),
  griller: plain(['tongs', 'apron']), waterer: plain(['can']), racket: plain(['racket']), seller: plain(['apron']),
};
export const WEAR = {
  tongs: (): Sewing => new Sewing('right').add(tube([[0, 0, 0.04], [0.012, -0.03, -0.2], [0, -0.06, -0.34]], 0.006, 4, 4), '#b8bec0').add(tube([[0, 0, 0.04], [-0.012, -0.03, -0.2], [0, -0.06, -0.34]], 0.006, 4, 4), '#b8bec0'),
  apron: (): Sewing => new Sewing('hip').add(lathe([[0.2, -0.36], [0.185, -0.1], [0.165, 0.1]], 14), '#b5332a', [0, 0, 0], [0, 0, 0], [1, 1, 0.86]),
  can: (): Sewing => new Sewing('right').add(cone(0.1, 0.22, 10, 0.09), '#3f7a45', [0, -0.18, 0]).add(tube([[0, -0.24, -0.08], [0, -0.14, -0.26], [0, -0.09, -0.36]], 0.014, 5, 5), '#3f7a45').add(cone(0.045, 0.05, 8, 0.02), '#3f7a45', [0, -0.08, -0.38], [1.1, 0, 0]).add(tube([[0, -0.09, -0.07], [0, 0, 0], [0, -0.09, 0.07]], 0.01, 6, 5), '#3f7a45'),
  racket: (): Sewing => new Sewing('right').add(tube([[0, 0, 0.05], [0, 0, -0.3]], 0.009, 2, 5), '#2b2d30').add(tube(Array.from({ length: 13 }, (_, i) => [Math.sin((i / 12) * TAU) * 0.095, 0, -0.41 - Math.cos((i / 12) * TAU) * 0.115]), 0.007, 16, 4), '#c8322a'),
};
export const CROWD: CrowdOptions = { kinds: [...KINDS, ...CHILDREN], only: ['idle', 'sit', 'walk'], moves: MOVES, costumes: COSTUMES, wear: WEAR };
