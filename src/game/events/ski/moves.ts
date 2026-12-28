// What people at the ski race do beside the movements of the shared crowd. No arm is ever stretched out: raised elbows stay bent
// (`wrongMoments`, `straightViews` in tests/unit/ski/moves.test.ts).
import type { Move } from '../shared/crowd/moves';

export const MOVES = {
  /** Both fists pumped beside the chin, elbows low enough that no arm looks straight from any side (`straightViews`). */
  skiCheer: {
    clip: 'idle', seconds: 1.2,
    arms: (aim, t) => {
      for (const k of [-1, 1]) {
        const side = k < 0 ? 'L' : 'R';
        aim(`${side}_UpperArm`, k * 0.6, -0.68 + 0.08 * Math.sin(t * 4 * Math.PI), -0.3);
        aim(`${side}_Forearm`, k * (-0.12 + 0.08 * Math.sin(t * 4 * Math.PI)), 1, -0.1);
      }
    },
    up: (t) => 0.04 * Math.abs(Math.sin(t * 2 * Math.PI)),
  },
  /** A cloth held out before the chest with both hands. */
  skiCloth: {
    clip: 'idle', seconds: 1.6,
    arms: (aim, t) => {
      for (const k of [-1, 1]) {
        const side = k < 0 ? 'L' : 'R';
        aim(`${side}_UpperArm`, k * 0.36, -0.85, -0.35);
        aim(`${side}_Forearm`, k * 0.1, 0.62 + 0.05 * Math.sin(t * 2 * Math.PI), -0.7);
      }
    },
  },
  /** Hands in the pockets of the jacket. */
  skiPockets: {
    clip: 'idle', seconds: 2, there: true,
    arms: (aim) => {
      for (const k of [-1, 1]) {
        const side = k < 0 ? 'L' : 'R';
        aim(`${side}_UpperArm`, k * 0.3, -1, 0.16);
        aim(`${side}_Forearm`, k * -0.34, -0.85, -0.42);
      }
    },
  },
  /** Arms folded, one over the other. */
  skiFolded: {
    clip: 'idle', seconds: 2, there: true,
    arms: (aim) => {
      aim('L_UpperArm', -0.24, -1, -0.26);
      aim('L_Forearm', 0.9, 0.06, -0.42);
      aim('R_UpperArm', 0.24, -1, -0.3);
      aim('R_Forearm', -0.88, 0.2, -0.52);
    },
  },
  /** A hot mug in one hand before the belly, the other hand in the pocket. */
  skiMug: {
    clip: 'idle', seconds: 2, there: true,
    arms: (aim) => {
      aim('R_UpperArm', 0.2, -1, -0.12);
      aim('R_Forearm', -0.32, 0.08, -0.9);
      aim('L_UpperArm', -0.3, -1, 0.16);
      aim('L_Forearm', 0.34, -0.85, -0.42);
    },
  },
  /** A small bell rung at the height of the belly. */
  skiBell: {
    clip: 'idle', seconds: 1,
    arms: (aim, t) => {
      aim('R_UpperArm', 0.32, -1, -0.12);
      aim('R_Forearm', 0.05 + 0.22 * Math.sin(t * 4 * Math.PI), -0.05 + 0.12 * Math.cos(t * 4 * Math.PI), -1);
      aim('L_UpperArm', -0.16, -1, 0.02);
      aim('L_Forearm', -0.02, -1, -0.14);
    },
  },
} satisfies Record<string, Move>;
