// People of the avenue: children and parents before the Christmas windows, and shoppers who walk up and down the
// pavement. They come from the crowd that events share (docs/dev/event-crowd.md), in winter coats or summer clothes.
import type * as THREE from 'three';
import { Crowds, type Lot, type Reveller } from '../../game/events/shared/crowd';
import { costume, type Costume } from '../../game/events/shared/crowd/costumes';
import type { Move } from '../../game/events/shared/crowd/moves';
import type { FigureLibrary } from '../../people/library';
import { rnd } from '../riverside/look';
import { strolling, Strollers, type Stroll } from '../riverside/strollers';
import { FRONTS, STORE_FRONTS, type Taken } from './plan';

const KINDS = ['man_office', 'man_jacket', 'man_senior', 'man_sweater', 'teen_schulle', 'teen_mo', 'woman_leather', 'woman_cardigan', 'woman_senior', 'woman_blazer'] as const;
const TAU = 2 * Math.PI;
const both = (aim: Parameters<NonNullable<Move['arms']>>[0], upper: readonly [number, number, number], fore: readonly [number, number, number]): void => {
  for (const k of [-1, 1]) aim(`${k < 0 ? 'L' : 'R'}_UpperArm`, k * upper[0], upper[1], upper[2]), aim(`${k < 0 ? 'L' : 'R'}_Forearm`, k * fore[0], fore[1], fore[2]);
};
/** No arm is ever stretched: `wrongMoments` in the tests. */
export const MOVES: Record<string, Move> = {
  /** Both palms on the pane before the chest, elbows low. */
  atPane: { clip: 'idle', seconds: 2.4, there: true, arms: (aim, t) => both(aim, [0.42, -0.86, -0.28], [-0.12, 0.62 + 0.08 * Math.sin(t * TAU), -0.62]) },
  /** Hands together for joy. */
  marvels: { clip: 'idle', seconds: 1.8, arms: (aim, t) => both(aim, [0.3, -0.92, -0.2], [-0.62, 0.55 + 0.1 * Math.sin(t * TAU), -0.5]), up: (t) => 0.025 * Math.abs(Math.sin(t * TAU)) },
  /** Shows something in the window, the elbow at the side; the forearm goes to and fro. */
  shows: {
    clip: 'idle', seconds: 2.6,
    arms: (aim, t) => {
      aim('R_UpperArm', 0.35, -0.9, -0.22), aim('R_Forearm', 0.1 + 0.25 * Math.sin(t * TAU), 0.25, -0.9);
      aim('L_UpperArm', -0.16, -1, 0.02), aim('L_Forearm', -0.02, -1, -0.12);
    },
  },
};
type Pair = [string, string];
// the second colour is the band of a hat
const COATS: Pair[] = [['#23262e', '#14161b'], ['#5a2430', '#2b1016'], ['#7a6547', '#3b2f20'], ['#2f4a63', '#16222e'], ['#8a8378', '#4a463f'], ['#3f4a3a', '#1c221a'], ['#a5402f', '#4a1c14'], ['#c9b48f', '#6b5a3c']];
const BRIGHT: Pair[] = [['#c5303a', '#f0d9a0'], ['#2f6fb0', '#e8eef5'], ['#e8a02e', '#7a3a1c'], ['#3f8a5a', '#f0e6c8'], ['#d9709a', '#6a2a4a'], ['#7a5fae', '#e9d25a']];
const LEGS: Pair[] = [['#2a2b31', '#ffffff'], ['#33456a', '#ffffff'], ['#4a4038', '#ffffff']];
const LIGHT: Pair[] = [['#f1efe9', '#ffffff'], ['#7fa3c7', '#ffffff'], ['#d9b45a', '#ffffff'], ['#d98f9c', '#ffffff'], ['#6f8c62', '#ffffff']];
const COSTUMES: Record<string, Costume> = {
  coat: costume(COATS, 'plain', LEGS, 'plain', []), coatHat: costume(COATS, 'plain', LEGS, 'plain', ['bucket']), coatBag: costume(COATS, 'plain', LEGS, 'plain', ['bag']),
  child: costume(BRIGHT, 'plain', LEGS, 'plain', ['bucket']), childBare: costume(BRIGHT, 'plain', LEGS, 'plain', []),
  light: costume(LIGHT, 'plain', LEGS, 'plain', []), lightBag: costume(LIGHT, 'plain', LEGS, 'plain', ['bag']),
};

/** Share of the places before the windows that are taken. */
export const looking = (now: { hour: number; rain: boolean }): number => (now.hour < 9 || now.hour >= 22 ? 0 : now.hour < 11 ? 0.45 : now.hour < 20 ? 1 : 0.55) * (now.rain ? 0.5 : 1);

/** Children right at the glass, parents behind them. */
export function atWindows(share: number, ground: (x: number, z: number) => number, taken: Taken | null): Reveller[] {
  const out: Reveller[] = [];
  let i = 0;
  for (const f of STORE_FRONTS) for (const b of f.bays) {
    if (!b.christmas) continue;
    const add = (t: number, away: number, child: boolean): void => {
      const r = (k: number): number => rnd(i, k, 31);
      i++;
      const p = f.frame.at(t, away);
      if (r(0) > share || taken?.(p.x, p.z)) return;
      out.push({
        x: p.x, z: p.z, y: ground(p.x, p.z), heading: f.frame.facing + (r(1) - 0.5) * 0.5, kind: KINDS[Math.floor(r(2) * KINDS.length)]!,
        costume: child ? (r(3) < 0.7 ? 'child' : 'childBare') : r(3) < 0.4 ? 'coatHat' : r(3) < 0.65 ? 'coatBag' : 'coat',
        move: child ? (away < 0.5 ? (r(4) < 0.7 ? 'atPane' : 'marvels') : r(4) < 0.5 ? 'marvels' : 'idle') : r(4) < 0.22 ? 'shows' : 'idle',
        size: child ? 0.56 + 0.16 * r(5) : 0.95 + 0.09 * r(5), pace: 0.8 + 0.4 * r(6), chance: r(7),
      });
    };
    const w = b.to - b.from;
    const n = Math.floor((w - 0.3) / 0.62);
    // a gap here and there, so that one can see in from behind
    for (let k = 0; k < n; k++) if ((k * 7 + i) % 5 !== 3) add(b.from + 0.4 + ((w - 0.8) * k) / (n - 1), 0.24 + 0.1 * ((k * 3) % 4), true);
    for (let k = 0; k < 4; k++) add(b.from + 0.6 + (k * (w - 1.2)) / 3, 1.0 + 0.35 * (k % 2), k === 2);
    add(b.from + w * 0.3, 1.95, false), add(b.from + w * 0.3 + 0.62, 2.0, true);
  }
  return out;
}

/** The pavement on the east side, along the windows, and the one before the store. */
export function ways(): Stroll[] {
  const east = FRONTS.filter((f) => f.side === 'east');
  const line = east.map((f) => f.frame.at(f.frame.long / 2, 5.4)).map((p): [number, number] => [p.x, p.z]);
  const cut = line.findIndex((p) => p[1] > -7970);
  return [{ line: line.slice(0, cut), half: 0.8, people: 34 }, { line: line.slice(cut), half: 0.8, people: 30 }, { line: STORE_FRONTS.map((f) => f.frame).flatMap((f, i) => (i === 0 ? [f.at(8, 4), f.at(f.long - 6, 4)] : [])).map((p): [number, number] => [p.x, p.z]), half: 0.7, people: 14 }];
}

export class People {
  private crowds: Crowds | null = null;
  private strollers: { winter: Strollers; summer: Strollers } | null = null;
  private lot: Lot | null = null;
  private share = -1;
  private taken: Taken | null = null;

  constructor(library: FigureLibrary, private scene: THREE.Object3D, private ground: (x: number, z: number) => number) {
    void Crowds.make(library, { kinds: KINDS, only: ['idle', 'walk'], moves: MOVES, costumes: COSTUMES }).then((c) => {
      this.crowds = c;
      const walkers = KINDS.slice(0, 8);
      this.strollers = { winter: new Strollers(c, ways(), walkers, ground, ['coat', 'coatBag', 'coatHat', 'coatBag']), summer: new Strollers(c, ways(), walkers, ground, ['light', 'lightBag', 'light']) };
      scene.add(this.strollers.winter.root, this.strollers.summer.root, c.warm());
      this.keepOff(this.taken);
    });
  }

  keepOff(taken: Taken | null): void {
    this.taken = taken;
    this.strollers?.winter.keepOff(taken);
    this.strollers?.summer.keepOff(taken);
    this.share = -1;
  }

  /** `windows` = somebody can see the Christmas windows now. */
  update(dt: number, windows: boolean, now: { month: number; hour: number; rain: boolean }, camera: THREE.PerspectiveCamera): void {
    if (!this.crowds || !this.strollers) return;
    const share = windows ? looking(now) : 0;
    if (share !== this.share) {
      this.lot?.drop();
      this.lot = null;
      this.share = share;
      const list = share > 0 ? atWindows(share, this.ground, this.taken) : [];
      if (list.length) this.scene.add((this.lot = this.crowds.lot('boulevard windows', list)).root);
    }
    const cold = now.month < 4 || now.month > 10;
    // the shops shut at eight in the evening
    const out = Math.min(1, strolling(now) * (cold ? 2 : 1)) * (now.hour > 21 ? 0.4 : 1);
    this.strollers.winter.update(dt, cold ? out : 0, camera.position);
    this.strollers.summer.update(dt, cold ? 0 : out, camera.position);
    this.crowds.update(dt, camera);
  }

  get count(): number {
    return (this.lot?.list.length ?? 0) + (this.strollers ? this.strollers.winter.count + this.strollers.summer.count : 0);
  }
}
