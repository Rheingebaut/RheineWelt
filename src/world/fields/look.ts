// The colours of the fields in winter, shared by the painted ground picture, the ground's shader and the plants, so that
// all three agree. Linear light, before `winterGreen` (season.ts) dulls what is green.
import { KINDS, type Field, type Kind } from './data';

type Rgb = readonly [number, number, number];

export interface FieldLook {
  soil: Rgb;
  /** What stands or lies in the rows, and the share of the ground it covers. */
  leaf: Rgb;
  cover: number;
  /** Metres from row to row, and how strong their relief is. */
  row: number;
  relief: number;
  /** Wheel tracks show in it. */
  tracks: boolean;
}

const EARTH: Rgb = [0.118, 0.087, 0.06];
const times = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

export const FIELD_LOOK: Record<Kind, FieldLook> = {
  wheat: { soil: EARTH, leaf: [0.062, 0.14, 0.03], cover: 0.5, row: 0.125, relief: 0.12, tracks: true },
  barley: { soil: EARTH, leaf: [0.09, 0.165, 0.035], cover: 0.68, row: 0.125, relief: 0.1, tracks: true },
  rape: { soil: EARTH, leaf: [0.045, 0.11, 0.045], cover: 0.78, row: 0.25, relief: 0.15, tracks: true },
  plough: { soil: times(EARTH, 0.78), leaf: times(EARTH, 1.22), cover: 0.5, row: 0.45, relief: 0.75, tracks: false },
  stubble: { soil: times(EARTH, 1.1), leaf: [0.3, 0.245, 0.14], cover: 0.5, row: 0.125, relief: 0.1, tracks: true },
  maize_stubble: { soil: EARTH, leaf: [0.33, 0.27, 0.165], cover: 0.26, row: 0.75, relief: 0.22, tracks: false },
  catch_crop: { soil: times(EARTH, 0.9), leaf: [0.15, 0.142, 0.055], cover: 0.8, row: 0.25, relief: 0.1, tracks: false },
  greens: { soil: EARTH, leaf: [0.075, 0.14, 0.085], cover: 0.55, row: 0.6, relief: 0.2, tracks: false },
  bare: { soil: times(EARTH, 0.95), leaf: times(EARTH, 1.25), cover: 0.5, row: 3, relief: 0.05, tracks: true },
  ridges: { soil: times(EARTH, 1.05), leaf: [0.185, 0.142, 0.097], cover: 0.5, row: 1.8, relief: 0.6, tracks: false },
};

/** Every field is a little lighter or darker and warmer or cooler than the next. */
export const toneOf = (f: Pick<Field, 'seed'>): Rgb => {
  const light = 0.8 + 0.42 * f.seed;
  const warm = (((f.seed * 7.31) % 1) - 0.5) * 0.2;
  return [light * (1 + warm), light, light * (1 - warm)];
};

/** Sown early or late: 0 = has only just come up, 1 = thick. */
export const growthOf = (seed: number): number => (seed * 13.7) % 1;
/** The share of the ground its plants cover. GROWTH in the shader (ground.ts) is the same. */
export const GROWTH = { least: 0.5, more: 0.75, most: 0.94 } as const;
export const grows = (kind: Kind): boolean => ['wheat', 'barley', 'rape', 'catch_crop', 'greens', 'stubble'].includes(kind);
export const coverOf = (f: Pick<Field, 'seed' | 'kind'>): number => {
  const kind = KINDS[f.kind]!;
  const { cover } = FIELD_LOOK[kind];
  return grows(kind) ? Math.min(GROWTH.most, cover * (GROWTH.least + GROWTH.more * growthOf(f.seed))) : cover;
};

/** The colour of a whole field from afar. */
export function meanOf(f: Pick<Field, 'seed' | 'kind'>): Rgb {
  const { soil, leaf } = FIELD_LOOK[KINDS[f.kind]!];
  const cover = coverOf(f);
  const t = toneOf(f);
  return [0, 1, 2].map((i) => (soil[i]! + (leaf[i]! - soil[i]!) * cover) * t[i]!) as unknown as Rgb;
}
