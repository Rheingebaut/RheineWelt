// Who takes part in the marksmen's fair: companies in their hats, flag bearers, a band, guests; their places in the parade.
import DEF from '@region/content/feasts/fair.json';
import { costume, type Costume } from '../shared/crowd/costumes';
import type { Reveller } from '../shared/crowd';
import { ball, box, drape, lathe, Sewing, tube, type Paint } from '../shared/crowd/wear';
import * as THREE from 'three';
import { GROWN, KIDS } from './folk';
import type { Marcher } from './march';
import { dice } from './pieces';

const GOLD = '#d8a531';
const WHITE = '#f1eee4';

/** A felt hat with a cord and a feather. */
const felt = (feather: Paint): Sewing => new Sewing('head').add(lathe([[0.001, 0.315], [0.06, 0.325], [0.092, 0.29], [0.108, 0.2], [0.172, 0.182], [0.178, 0.196]], 20), 'A', [0, 0, 0.012], [-0.04, 0, 0.05], [0.96, 1, 1.08])
  .add(lathe([[0.109, 0.198], [0.105, 0.228]], 20), 'B', [0, 0, 0.012], [-0.04, 0, 0.05], [0.97, 1, 1.09])
  .add(tube([[0.108, 0.22, 0.03], [0.14, 0.33, 0.09], [0.13, 0.42, 0.18]], 0.016, 8, 5), feather);

export const FAIR_CLOTHES: Record<string, () => Sewing> = {
  felthat: () => felt(WHITE),
  /** The skirts of a uniform jacket, its buttons, and a flower at the collar. */
  tunic: () => {
    const s = new Sewing('hip').add(drape([[0.2, 0.17, 0], [0.222, 0.02, 0], [0.24, -0.19, 0.004]], 0.96, 0.04), 'A', [0, 0, 0], [0, 0, 0], [1, 1, 1.06]).on('chest');
    for (let i = 0; i < 5; i++) s.add(ball(0.011, 6), GOLD, [0, 0.03 - i * 0.075, -0.152 - 0.003 * i]);
    return s.add(ball(0.026, 7), '#c9281f', [-0.095, 0.04, -0.14], [0, 0, 0], [1, 1, 0.6]).add(box(0.05, 0.014, 0.01), '#2f7a3a', [-0.095, 0.012, -0.142]);
  },
  /** An officer's sash from shoulder to hip. */
  sash: () => new Sewing('chest').add(tube([[0.14, 0.13, -0.03], [0.07, 0.0, -0.155], [-0.06, -0.2, -0.165], [-0.17, -0.36, -0.05], [-0.1, -0.2, 0.15], [0.08, 0.03, 0.14], [0.14, 0.13, 0.0]], 0.03, 22, 5), WHITE, [0, 0, 0], [0, 0, 0], [1, 1, 1]).add(box(0.05, 0.12, 0.02), GOLD, [-0.19, -0.42, -0.02]),
  whitegloves: () => {
    const s = new Sewing('left');
    for (const k of ['left', 'right'] as const) s.on(k).add(ball(0.042, 8), WHITE, [0, 0, -0.045], [0, 0, 0], [0.8, 0.7, 1.4]);
    return s;
  },
  /** A wooden parade rifle over the shoulder, a flower in its mouth. */
  woodrifle: () => new Sewing('chest').add(tube([[0.13, -0.32, -0.2], [0.135, -0.05, -0.16]], 0.024, 3, 6), '#6b4526').add(tube([[0.135, -0.08, -0.165], [0.15, 0.62, 0.02]], 0.013, 3, 6), '#7d5430').add(ball(0.035, 8), '#c9281f', [0.151, 0.65, 0.026]).add(ball(0.018, 6), '#2f7a3a', [0.15, 0.615, 0.02]),
  /** The company's flag on its staff; a plain cloth in two colours with a fringe, no emblem. */
  banner: () => {
    const s = new Sewing('right').add(tube([[0, -0.5, 0.04], [0, 1.75, -0.42]], 0.014, 2, 7), '#8a6236').add(ball(0.03, 8), GOLD, [0, 1.79, -0.43]);
    // it hangs from the upper end of the staff: held along it, the free corner sinks, and it falls in folds
    const strip = (v0: number, v1: number, back: boolean): THREE.BufferGeometry => {
      const g = new THREE.PlaneGeometry(1, 1, 12, 5);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const [u, v] = [p.getX(i) + 0.5, v0 + (0.5 - p.getY(i)) * (v1 - v0)];
        const y = 1.7 - 1.0 * v;
        p.setXYZ(i, 0.015 + 0.74 * u - 0.12 * u * v, y - 0.62 * u ** 1.35, 0.04 - 0.204 * (y + 0.5) + 0.075 * Math.sqrt(u) * Math.sin(u * 13 + v * 2.2));
      }
      if (back) g.setIndex([...g.index!.array].reverse());
      g.computeVertexNormals();
      return g;
    };
    for (const back of [false, true]) s.add(strip(0, 0.34, back), 'A').add(strip(0.34, 0.66, back), 'B').add(strip(0.66, 1, back), 'A');
    return s;
  },
  /** The coachman's top hat. */
  tophat: () => new Sewing('head').add(lathe([[0.001, 0.4], [0.108, 0.4], [0.1, 0.3], [0.104, 0.2], [0.162, 0.198], [0.17, 0.212]], 20), '#17161a', [0, -0.01, 0.012]).add(lathe([[0.105, 0.2], [0.103, 0.235]], 20), '#8a8d92', [0, -0.01, 0.012]),
};

const LIGHT = [['#e9e4d6', '#000000'], ['#2d3340', '#000000']] as const;
const own = (more: Partial<Costume> = {}): Costume => costume(['#000000', '#000000'], 'own', ['#000000', '#000000'], 'own', [], more);
export const FAIR_COSTUMES: Record<string, Costume> = {
  green: costume(['#2c5a38', '#d8b13a'], 'plain', ['#ece8dc', '#000000'], 'plain', ['felthat', 'tunic', 'whitegloves', 'woodrifle']),
  blue: costume(['#24365e', '#d9d3c0'], 'plain', ['#ece8dc', '#000000'], 'plain', ['felthat', 'tunic', 'whitegloves', 'woodrifle']),
  grey: costume(['#4c534d', '#3f7a48'], 'plain', ['#1d1e22', '#000000'], 'plain', ['felthat', 'tunic', 'whitegloves', 'woodrifle']),
  officer: costume(['#2c5a38', '#d8b13a'], 'plain', ['#ece8dc', '#000000'], 'plain', ['felthat', 'tunic', 'whitegloves', 'sash']),
  bearer: costume([['#2c5a38', '#f1eee4'], ['#24365e', '#d8b13a'], ['#8a1f24', '#f1eee4']], 'plain', ['#ece8dc', '#000000'], 'plain', ['felthat', 'tunic', 'whitegloves', 'banner']),
  coachman: costume(['#1d2430', '#8a8d92'], 'plain', ['#e9e4d6', '#000000'], 'plain', ['tophat', 'overcoat', 'gloves']),
  queen: costume(['#8fb7dc', '#ffffff'], 'plain', ['#8fb7dc', '#ffffff'], 'plain', ['skirt', 'whitegloves']),
  fairbrass: costume(['#1e2740', '#d8a531'], 'plain', LIGHT[0], 'plain', ['trumpet', 'bandcap', 'epaulettes']),
  fairtuba: costume(['#1e2740', '#d8a531'], 'plain', LIGHT[0], 'plain', ['tuba', 'bandcap', 'epaulettes']),
  fairdrum: costume(['#1e2740', '#d8a531'], 'plain', LIGHT[0], 'plain', ['drumhip', 'sticks', 'bandcap', 'epaulettes']),
  guest: own({ perhaps: ['handbag'] }),
  guestHat: own({ wear: ['straw'] }),
  guestCam: own({ wear: ['camera'] }),
};

/** Metres behind the head of the parade: the noses of the coach's horses come after the first company. */
export const COACH = { horses: 24.5, coach: 28.6 };
const REST = 'guard';
export function parade(): Marcher[] {
  const random = dice(702);
  const any = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const list: Marcher[] = [];
  const one = (back: number, side: number, dress: string, move: string, rest: string, step: string): void => void list.push({ back, side, kind: any(GROWN), costume: dress, move, rest, step, size: 0.97 + 0.05 * random(), chance: random() } as Marcher);
  one(0, 0, 'officer', 'march', REST, 'front');
  for (const k of [-1, 0, 1]) one(2.2 + Math.abs(k) * 0.3, k * 1.7, 'bearer', 'lantern', 'lanternStand', 'front');
  for (let r = 0; r < 4; r++) for (let f = 0; f < 4; f++) {
    const drum = r === 3 && f % 3 > 0;
    one(5.2 + r * 1.55, (f - 1.5) * 1.1, drum ? 'fairdrum' : r === 2 && f % 3 ? 'fairtuba' : 'fairbrass', drum ? 'drum' : 'horn', drum ? 'drum' : 'horn', 'band');
  }
  const company = (from: number, dress: string, rows: number): void => {
    one(from, 0, 'officer', 'march', REST, dress);
    for (let r = 0; r < rows; r++) for (let f = 0; f < 5; f++) one(from + 1.7 + r * 1.35, (f - 2) * 0.86, dress, 'march', REST, dress);
  };
  company(12.6, 'green', 6);
  company(33.6, 'blue', 6);
  company(45, 'grey', 6);
  return list;
}
export const PARADE_BAND = 7.5;

/** Guests on the fairground, in loose groups; `height` = where they stand. */
export function guests(height: (x: number, z: number) => number): Reveller[] {
  const random = dice(703);
  const any = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  return DEF.guests.flatMap((g) => Array.from({ length: g.count }, (): Reveller => {
    const t = random();
    const [x, z] = [g.from[0]! + (g.to[0]! - g.from[0]!) * t + (random() - 0.5) * 3, g.from[1]! + (g.to[1]! - g.from[1]!) * t + (random() - 0.5) * 3];
    const child = random() < 0.22;
    const move = child ? 'idle' : any(['idle', 'idle', 'pockets', 'film']);
    return { x, z, y: height(x, z), heading: random() * 6.283, kind: any(child ? KIDS : GROWN), costume: child ? 'guest' : move === 'film' ? 'guestCam' : any(['guest', 'guest', 'guestHat', 'green', 'blue']), move, size: child ? 0.66 + 0.16 * random() : 0.95 + 0.08 * random(), pace: 0.8 + 0.3 * random(), chance: random() };
  }));
}

/** People at both kerbs of the way, looking at the street. */
export function kerbs(spot: (s: number, side: number) => { x: number; z: number; heading: number }, from: number, to: number, height: (x: number, z: number) => number): Reveller[] {
  const random = dice(704);
  const any = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const out: Reveller[] = [];
  for (let s = from; s < to; s += 1.1 + 2.6 * random()) for (const side of [-1, 1]) {
    if (random() < 0.25) continue;
    const at = spot(s + random(), side * (5.6 + 1.1 * random()));
    const child = random() < 0.3;
    const move = child ? any(['idle', 'clap']) : any(['idle', 'pockets', 'film', 'clap', 'clap']);
    out.push({ x: at.x, z: at.z, y: height(at.x, at.z), heading: at.heading + side * (Math.PI / 2) + (random() - 0.5) * 0.7, kind: any(child ? KIDS : GROWN), costume: move === 'film' ? 'guestCam' : child || random() < 0.7 ? 'guest' : 'guestHat', move, size: child ? 0.66 + 0.16 * random() : 0.95 + 0.08 * random(), pace: 0.8 + 0.3 * random(), chance: random() });
  }
  return out;
}
