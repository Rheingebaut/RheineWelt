// What grows and lies on the floor of a wood: by the trees that stand there, and by the season. Pure; shapes: shapes.ts, laid
// out round the camera by ../scatter.ts.
import type { BoxCollision } from '../../../core/types';
import { DECIDUOUS, leaf, winter } from '../../season';

/** Wet: beside water, where alders and willows would stand. */
export type Wood = 'beech' | 'oak' | 'conifer' | 'wet';
const ORDER: readonly Wood[] = ['beech', 'oak', 'conifer', 'wet'];

/** Kind, per square metre at most, how strongly in patches (0 even … 1), how much of it in each wood [beech, oak, conifer, wet]. */
type Sow = readonly [kind: string, per: number, patchy: number, share: readonly [number, number, number, number]];
export const FLOOR_SOW: readonly Sow[] = [
  // from the picture of the ground plants
  ['litter_a', 1.65, 0, [1, 0.85, 0.2, 0.55]],
  ['litter_b', 1.6, 0, [1, 0.85, 0.15, 0.5]],
  ['ivy_a', 2.4, 1, [0.55, 1, 0.1, 0.8]],
  ['fern_a', 0.5, 0.8, [0.25, 0.6, 0.8, 1]],
  ['fern_b', 0.55, 0.8, [0.25, 0.6, 0.8, 1]],
  // made in code
  ['needles', 2.0, 0, [0.02, 0.02, 1, 0]],
  ['moss', 0.45, 0.6, [0.35, 0.3, 1, 0.8]],
  ['sorrel', 0.9, 0.9, [1, 0.45, 0.7, 0.35]],
  ['bramble', 0.32, 0.9, [0.15, 1, 0.55, 0.7]],
  ['sedge', 0.6, 0.8, [0.12, 0.3, 0.2, 1]],
  ['sapling', 0.12, 0.6, [1, 0.8, 0.15, 0.4]],
  ['spruceling', 0.05, 0.5, [0.05, 0.1, 1, 0]],
  ['twigs', 0.3, 0, [0.8, 1, 0.9, 0.7]],
  ['log', 0.008, 0, [0.8, 1, 0.8, 1]],
  ['stump', 0.006, 0, [0.6, 0.7, 1, 0.4]],
  ['mushrooms', 0.16, 0.7, [1, 0.9, 0.8, 0.5]],
  ['agarics', 0.03, 0.9, [0.1, 0.2, 1, 0.1]],
];
export const FLOOR_REACH: Readonly<Record<string, number>> = { litter_a: 34, litter_b: 34, ivy_a: 52, fern_a: 60, fern_b: 60, needles: 32, moss: 44, sorrel: 34, bramble: 60, sedge: 48, sapling: 60, spruceling: 60, twigs: 34, log: 60, stump: 60, mushrooms: 24, agarics: 28 };
/** With distance they get fewer, not all at once: each copy has its own reach, from this share of the kind's on. */
export const FIRST_GONE = 0.55;
/** Logs and stumps are thick enough to meet the body of a car, which begins some 35 cm above the ground: factors on their shapes along x, y, z. */
export const STOUT: Readonly<Record<string, readonly [number, number, number]>> = { log: [1, 1.6, 1.6], stump: [1.35, 1.35, 1.35] };
/** Metres round the eye where logs and stumps are solid. */
export const SOLID = 30;
/** These keep clear of the trunks, metres. */
export const CLEAR: Readonly<Record<string, number>> = { log: 1.1, stump: 1.5, sapling: 0.9, spruceling: 1.1, bramble: 0.7 };
export const shareOf = (sow: Sow, wood: Wood): number => sow[3][ORDER.indexOf(wood)]!;

export interface Trunk {
  species: string;
  x: number;
  z: number;
}

/** Which wood this is, by the trees within sight of the spot; null when none stand there (yet). */
export function woodOf(trees: readonly Trunk[], wet: boolean): Wood | null {
  if (wet) return 'wet';
  let [broad, oak, needle] = [0, 0, 0];
  for (const t of trees) {
    if (t.species === 'pine' || t.species === 'spruce') needle++;
    else if (DECIDUOUS.has(t.species)) broad++;
    if (t.species === 'oak') oak++;
  }
  if (!(broad + needle)) return null;
  if (needle >= broad) return 'conifer';
  return oak >= broad * 0.22 ? 'oak' : 'beech';
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
/** Colour factors on the pictures' green: bracken and young beeches keep their brown leaves through the winter. */
const DRY = { fern_a: [2.5, 0.78, 2.7], fern_b: [2.5, 0.78, 2.7], sapling: [1.9, 0.62, 1.4], bramble: [1.3, 0.62, 1.4], sedge: [1.8, 0.9, 2] } as Readonly<Record<string, readonly [number, number, number]>>;
const NONE: readonly [number, number, number] = [1, 1, 1];

/**
 * Is it there today, and in which colour? `rank`: 0 … 1, its place in the row of those that come and go; `code`: its own pace.
 * Follows `leaf` and `winter` of season.ts: brown from October, fresh green in April and May, mushrooms only in autumn.
 */
export function today(kind: string, rank: number, code: number): readonly [number, number, number] | null {
  const [autumn, spring] = leaf.value;
  const bare = winter.value > 0;
  switch (kind) {
    case 'mushrooms':
    case 'agarics':
      // autumn runs from 20 September to 20 November and fades out by Christmas; the first frosts end it
      return !bare && autumn > 0.02 && rank < Math.min(1, autumn * 4) ? NONE : null;
    case 'sorrel':
      return bare || rank < autumn * 0.7 ? null : [1 + 0.25 * spring, 1 + 0.25 * spring, 1];
    case 'litter_a':
    case 'litter_b': {
      // thick from November to spring, half gone by late summer
      if (rank > (bare ? 1 : 0.75 + 0.25 * Math.max(autumn, spring * 0.8))) return null;
      const fresh = autumn * (bare ? 0.3 : 1);
      return [1.4 + 0.5 * fresh, 1.3 + 0.1 * fresh, 1.15 - 0.15 * fresh];
    }
  }
  const dry = DRY[kind];
  if (!dry) return NONE;
  const turned = bare ? 1 : clamp(autumn * 2.2 - 0.9 * code);
  const some = kind === 'bramble' ? turned * 0.65 : turned; // half its leaves stay green
  const light = 1 + 0.3 * spring * (1 - some);
  return [light + (dry[0] - light) * some, light + (dry[1] - light) * some, 1 + (dry[2] - 1) * some];
}

/** Low solid boxes for a log or a stump, by the matrix it is drawn with; a log in pieces, so that they follow a slope. Nothing for other kinds. */
export function solidsOf(kind: string, m: ArrayLike<number>): BoxCollision[] {
  if (kind !== 'log' && kind !== 'stump') return [];
  const s = Math.hypot(m[0]!, m[1]!, m[2]!);
  if (!(s > 0) || !Number.isFinite(s + m[12]! + m[13]! + m[14]!)) return [];
  const rotation = Math.atan2(-m[2]!, m[0]!);
  const box = (x: number, long: number, wide: number, high: number): BoxCollision => {
    const y = m[13]! + m[1]! * x;
    return { x: m[12]! + m[0]! * x, z: m[14]! + m[2]! * x, y0: y - 0.2, y1: y + high * s, hx: long * s, hz: wide * s, rotation };
  };
  return kind === 'stump' ? [box(0, 0.32, 0.32, 0.51)] : [-1.2, -0.4, 0.4, 1.15].map((x) => box(x, 0.4, 0.25, 0.5));
}
