// What each kind of rail vehicle sounds like, in numbers of its machinery: from them voice.ts works out every pitch by the speed.
// Which drive the real ones had, and what is only concluded: regions/de-0211-duesseldorf/docs/trains-2005.md, "How they sound".

/** Up to so many hertz of the motor's current the inverter chops `n` times a turn; `n` = 0: at a fixed pace, `hz`. */
export type Chop = readonly [to: number, n: number, hz?: number];

export interface RailKind {
  /** Wheel, metres across. */
  wheel: number;
  /** Teeth that meet for one turn of the wheel: the whine of the gears; and how loud. */
  teeth: number;
  whine: number;
  /** Turns of the motor for one of the wheel; `growl` = how loud a motor with brushes hums and growls, by its current. */
  gear: number;
  growl: number;
  /** An inverter: turns of the current for one of the motor, how it chops, and how loud it sings. */
  inverter?: { poles: number; chop: readonly Chop[]; loud: number };
  /** A motor for railway current pulls 33 times a second; the transformer hums with it. */
  pulses?: number;
  /** The switch that takes one step after another as it pulls away: seconds between two, and how loud. */
  steps?: { every: number; loud: number };
  /** At rest: a machine that makes the current for lamps and brakes (hertz, how loud), the fans, and the compressor (strokes a second, how loud). */
  hum: readonly [number, number];
  fans: { hz: number; idle: number; full: number };
  pump: readonly [number, number];
  /** Rolling over all, and how far a flat place on the wheels is heard. */
  roll: number;
  flat: number;
  /** Joints: every so many metres a weld, and how loud against a real joint. */
  weld: readonly [number, number];
  /** Squeals in curves tighter than `bend` metres, and how high. */
  squeal: { bend: number; hz: number; loud: number };
  /** Brakes: blocks or discs rub, and squeal just before it stands; air that goes out when they let go. */
  rub: number;
  brakeSqueal: number;
  air: number;
  /** m/s² at which its motors do all they can. */
  most: number;
  /** All of it. */
  loud: number;
}

/** The high-floor cars of the U lines: three-phase motors of the early eighties. Their inverter changes its pace step by step as they pull away. */
const LIGHT_RAIL: RailKind = {
  wheel: 0.74, teeth: 74, whine: 0.3, gear: 5.7, growl: 0,
  inverter: { poles: 2, loud: 0.28, chop: [[7, 0, 230], [13, 27], [23, 15], [38, 9], [60, 5], [92, 3], [Infinity, 1]] },
  hum: [100, 0.05], fans: { hz: 410, idle: 0.05, full: 0.16 }, pump: [21, 0.16],
  roll: 1, flat: 0.25, weld: [18, 0.12], squeal: { bend: 130, hz: 1480, loud: 0.5 }, rub: 0.3, brakeSqueal: 0.12, air: 0.35, most: 1.1, loud: 1,
};
/** The long low-floor tram of 2000: fast transistors, a clear high note with two others that glide away from it. */
const LOW_FLOOR: RailKind = {
  wheel: 0.6, teeth: 92, whine: 0.26, gear: 6.2, growl: 0,
  inverter: { poles: 2, loud: 0.15, chop: [[95, 0, 1000], [Infinity, 11]] },
  hum: [300, 0.022], fans: { hz: 620, idle: 0.05, full: 0.12 }, pump: [0, 0],
  roll: 0.85, flat: 0.2, weld: [18, 0.14], squeal: { bend: 60, hz: 1960, loud: 0.5 }, rub: 0.25, brakeSqueal: 0.06, air: 0, most: 1.2, loud: 0.9,
};
/** The one from after 2005: the same, finer and quieter. */
const NEWER: RailKind = { ...LOW_FLOOR, inverter: { poles: 2, loud: 0.11, chop: [[95, 0, 1500], [Infinity, 15]] }, whine: 0.2, roll: 0.75, flat: 0.08, loud: 0.85 };
/** The articulated tram of the seventies: motors with brushes, a drum that switches resistors step by step, a machine set that whirs at rest. */
const SEVENTIES: RailKind = {
  wheel: 0.66, teeth: 78, whine: 0.62, gear: 6, growl: 0.38,
  steps: { every: 0.42, loud: 0.35 },
  hum: [292, 0.07], fans: { hz: 240, idle: 0.03, full: 0.08 }, pump: [0, 0],
  roll: 1, flat: 0.45, weld: [18, 0.2], squeal: { bend: 60, hz: 1620, loud: 0.6 }, rub: 0.45, brakeSqueal: 0.3, air: 0, most: 1, loud: 1,
};
/** The S-Bahn: an engine for 16.7 hertz with a step switch and big fans, and coaches that only roll. */
const ENGINE: RailKind = {
  wheel: 1.25, teeth: 96, whine: 0.3, gear: 3, growl: 0.13, pulses: 0.2,
  steps: { every: 0.55, loud: 0.3 },
  hum: [100, 0.05], fans: { hz: 285, idle: 0.1, full: 0.42 }, pump: [13, 0.2],
  roll: 1.1, flat: 0.3, weld: [30, 0.22], squeal: { bend: 0, hz: 0, loud: 0 }, rub: 0.5, brakeSqueal: 0.42, air: 1, most: 0.7, loud: 1,
};

/** By the ids of src/traffic/rails/train.ts. */
export const RAIL_KINDS: Readonly<Record<string, RailKind>> = { tram_pair: LIGHT_RAIL, tram_low: LOW_FLOOR, tram_new: NEWER, tram_old: SEVENTIES, sbahn: ENGINE };
