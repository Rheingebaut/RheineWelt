// Who takes part in the St Martin's procession and who looks on: clothes, movements, places.
import DEF from '@region/content/feasts/martin.json';
import { compassToHeading } from '../../../core/coords';
import type { CrowdOptions, Reveller } from '../shared/crowd';
import { costume } from '../shared/crowd/costumes';
import type { Move } from '../shared/crowd/moves';
import { CLOTHES } from './clothes';
import type { Marcher } from './march';
import { dice } from './pieces';

interface Row {
  from: number[];
  to: number[];
  count: number;
  /** Compass degrees they look to. */
  look: number;
  /** Share of children. */
  children?: number;
  /** Everybody has a lantern. */
  lanterns?: boolean;
}
export const KIDS = ['teen_kira', 'teen_fips', 'teen_juno', 'teen_kira', 'teen_fips', 'teen_juno', 'teen_mo'] as const;
export const GROWN = ['man_jacket', 'man_senior', 'man_sweater', 'man_denim', 'woman_leather', 'woman_senior', 'woman_blazer', 'woman_cardigan', 'man_vest'] as const;
const COLOURS = [['#b3262a', '#e9e2d2'], ['#22447c', '#d8b13a'], ['#2c6b45', '#c43a2c'], ['#c9862a', '#38405c'], ['#6a3568', '#d9d0c0'], ['#2b7f8c', '#c7432f'], ['#c04a7a', '#e8e0d4'], ['#3a4152', '#b3262a']] as const;
const COATS = [['#2b2f3a', '#8a2a26'], ['#4a3a2c', '#c2a878'], ['#5a2526', '#d8cdb8'], ['#2f4436', '#b58a3a'], ['#37393d', '#5a6f96']] as const;
const DARK = [['#262b38', '#000000'], ['#3a3128', '#000000'], ['#2b2d31', '#000000'], ['#31425e', '#000000']] as const;
const BAND = [['#1e2740', '#d8a531'], 'plain', ['#1b1d24', '#000000'], 'plain'] as const;
const UNIFORM = ['bandcap', 'epaulettes', 'scorelight', 'gloves'] as const;
/** The right arm holds the stick of the lantern out in front (lanterns.ts, `HAND`). */
const holds: Move['arms'] = (aim) => {
  aim('R_UpperArm', 0.12, -0.85, -0.5);
  aim('R_Forearm', -0.35, 0.05, -0.93);
};
/** Hands in the coat pockets. */
const pockets: Move['arms'] = (aim) => {
  for (const [side, k] of [['L', -1], ['R', 1]] as const) {
    aim(`${side}_UpperArm`, k * 0.3, -0.95, 0.12);
    aim(`${side}_Forearm`, k * -0.28, -0.9, -0.34);
  }
};
/** A small camera held before the face with both hands, elbows at the body. */
const films: Move['arms'] = (aim) => {
  for (const [side, k] of [['L', -1], ['R', 1]] as const) {
    aim(`${side}_UpperArm`, k * 0.3, -0.8, -0.5);
    aim(`${side}_Forearm`, k * -0.42, 0.75, -0.5);
  }
};
/** Both hands on the handle of a pram. */
const pushes: Move['arms'] = (aim) => {
  for (const [side, k] of [['L', -1], ['R', 1]] as const) {
    aim(`${side}_UpperArm`, k * 0.16, -0.94, -0.3);
    aim(`${side}_Forearm`, k * -0.04, -0.4, -0.9);
  }
};
/**
 * Seconds of a movement on the spot. Short on purpose: all movements of all kinds of figures share one table on the graphics
 * chip, which ends at 16,384 rows; one row too many and nobody is drawn, without a word.
 */
const STILL = 1;
/** What the procession brings along beside the shared crowd's own. */
export const OWN: CrowdOptions = {
  kinds: [...new Set<string>([...KIDS, ...GROWN])],
  wear: CLOTHES,
  moves: { push: { clip: 'walk', seconds: 'clip', arms: pushes }, pushStand: { clip: 'idle', seconds: STILL, there: true, arms: pushes }, lantern: { clip: 'walk', seconds: 'clip', arms: holds }, lanternStand: { clip: 'idle', seconds: STILL, there: true, arms: holds }, pockets: { clip: 'idle', seconds: STILL, there: true, arms: pockets }, film: { clip: 'idle', seconds: STILL, there: true, arms: films } },
  costumes: {
    child: costume(COLOURS, 'plain', DARK, 'plain', ['cap', 'scarfA', 'mittens', 'jacket']),
    child2: costume(COLOURS, 'stripes', DARK, 'plain', ['cap', 'collar', 'mittens'], { perhaps: ['satchel'] }),
    child3: costume(COLOURS, 'plain', DARK, 'plain', ['beanie', 'collar', 'jacket', 'mittens']),
    grown: costume(COATS, 'plain', DARK, 'plain', ['scarfB'], { perhaps: ['cap', 'overcoat', 'overcoat', 'handbag'] }),
    grown2: costume(COATS, 'plain', DARK, 'plain', ['overcoat', 'collar'], { perhaps: ['beanie', 'rucksack', 'gloves'] }),
    marshal: costume(COATS, 'plain', DARK, 'plain', ['vest', 'beanie', 'gloves']),
    filming: costume(COATS, 'plain', DARK, 'plain', ['camera', 'scarfB'], { perhaps: ['cap', 'overcoat'] }),
    pram: costume(COATS, 'plain', DARK, 'plain', ['scarfB', 'beanie', 'overcoat', 'gloves']),
    torch: costume(COATS, 'plain', DARK, 'plain', ['vest', 'beanie', 'gloves', 'torch']),
    brass: costume(...BAND, ['trumpet', ...UNIFORM]),
    tuba: costume(...BAND, ['tuba', ...UNIFORM]),
    drummer: costume(...BAND, ['drumhip', 'sticks', ...UNIFORM]),
  },
};

const FILES = 6;
/** Rows of children before and behind the band, metres from row to row, and where the first one walks. */
const ROWS = { front: 15, behind: 15, gap: 1.2, first: 2.9 };
export const CHILDREN = (ROWS.front + ROWS.behind) * FILES;
export const BAND_AT = ROWS.first + ROWS.front * ROWS.gap + 1.2;
const BEHIND_AT = BAND_AT + 4 * 1.6 + 1.2;
export function ranks(): Marcher[] {
  const random = dice(1110);
  const any = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const list: Marcher[] = [];
  // children first: number i has lantern i
  for (let i = 0; i < CHILDREN; i++) {
    const [row, file] = [Math.floor(i / FILES), i % FILES];
    const back = row < ROWS.front ? ROWS.first + row * ROWS.gap : BEHIND_AT + (row - ROWS.front) * ROWS.gap;
    list.push({ back: back + (random() - 0.5) * 0.75, side: (file - (FILES - 1) / 2) * 0.78 + (random() - 0.5) * 0.36, kind: any(KIDS), costume: any(['child', 'child2', 'child3']), move: 'lantern', rest: 'lanternStand', size: 0.64 + 0.18 * random(), chance: random() });
  }
  for (let r = 0; r < 4; r++) for (let f = 0; f < 4; f++) {
    const drums = r === 3 && f % 3 > 0;
    list.push({ back: BAND_AT + r * 1.6, side: (f - 1.5) * 1.05, kind: GROWN[(r * 3 + f) % 4]!, costume: drums ? 'drummer' : r === 2 && f % 3 ? 'tuba' : 'brass', move: drums ? 'drum' : 'horn', rest: drums ? 'drum' : 'horn', chance: 0.5, step: 'band' });
  }
  const long = BEHIND_AT + ROWS.behind * ROWS.gap;
  for (let i = 0; i < 64; i++) {
    const k = i % 2 ? 1 : -1;
    // a torch every few steps, now and then a pram, a marshal in his vest, and parents
    const role = i % 8 < 2 ? 'torch' : i % 16 === 5 || i % 16 === 10 ? 'pram' : i % 16 === 12 ? 'marshal' : any(['grown', 'grown2']);
    const [move, rest] = role === 'torch' ? ['lantern', 'lanternStand'] : role === 'pram' ? ['push', 'pushStand'] : ['walk', 'idle'];
    list.push({ back: 4.6 + (Math.floor(i / 2) / 32) * (long - 4) + random(), side: k * (2.65 + 0.55 * random() + (role === 'pram' ? 0.35 : 0)), kind: any(GROWN), costume: role, move, rest, size: 0.95 + 0.08 * random(), chance: random() });
  }
  return list;
}

/** Those who wait on the steps, in loose rows. */
export function onlookers(height: (x: number, z: number) => number): Reveller[] {
  const random = dice(77);
  const any = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  return (DEF.onlookers as Row[]).flatMap((row) => Array.from({ length: row.count }, (_, i): Reveller => {
    const t = (i + 0.2 + 0.6 * random()) / row.count;
    const [x, z] = [row.from[0]! + (row.to[0]! - row.from[0]!) * t, row.from[1]! + (row.to[1]! - row.from[1]!) * t + (random() - 0.5) * 0.25];
    const child = random() < (row.children ?? 0.24);
    // nobody cheers at this procession, and no movement with a raised arm may come in here (tests/unit/feasts/folk.test.ts)
    const move = row.lanterns ? 'lanternStand' : child ? any(['lanternStand', 'lanternStand', 'pockets']) : any(['idle', 'pockets', 'pockets', 'pockets', 'film']);
    return { x, z, y: height(x, z), heading: compassToHeading(row.look) + (random() - 0.5) * 0.7, kind: any(child ? KIDS : GROWN), costume: child ? any(['child', 'child2', 'child3']) : move === 'film' ? 'filming' : any(['grown', 'grown', 'grown2', 'grown2', 'marshal']), move, size: child ? 0.64 + 0.18 * random() : 0.95 + 0.08 * random(), pace: 0.8 + 0.3 * random(), chance: random() };
  }));
}
