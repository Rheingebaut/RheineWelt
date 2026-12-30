// Where driving should get to: typical figures of real compact cars, and the direction in which every other class differs.
// The ranges are ours, set round published single figures (sources beside each); no make is meant.
import type { numbers } from './bench';

export type Numbers = ReturnType<typeof numbers>;
export interface Target {
  what: string;
  range: [number, number];
  source: string;
  of(n: Numbers): number;
}

/** The compact cars of the game: the street's own, and the first proper car one buys. */
export const COMPACTS = ['car_hatch_b', 'hatch_2000'];

export const COMPACT: readonly Target[] = [
  { what: '0 to 100 km/h, seconds', range: [8, 14], source: 'data sheets of compact cars of 2004: 77 kW 11.0 s, 80 kW 10.0 s, 85 kW 10.8 s (ANWB, ADAC and dealer databases); wider for the two engines here', of: (n) => n.to100 },
  { what: 'top speed, km/h', range: [165, 225], source: 'the same data sheets: 186 to 200 km/h', of: (n) => n.top },
  { what: 'stopping from 50 km/h, metres', range: [8.5, 12.5], source: 'ADAC, compact car 23.2 m from 80 km/h, which is 9.1 m from 50; 12.5 m is the rule of thumb for an emergency stop', of: (n) => n.stop50 },
  { what: 'stopping from 100 km/h, metres', range: [35, 43], source: 'ADAC as above, 36 m from 100; Auto Bild brake test of 15 cars: small cars 40.5 and 42.3 m', of: (n) => n.stop100 },
  { what: 'wet against dry way to stop from 100 km/h', range: [1.2, 1.7], source: 'friction tables: dry asphalt 0.80 to 0.90, wet 0.50 to 0.70 (hpwizard.com)', of: (n) => n.wet100 / n.stop100 },
  { what: 'steady bend at 60 km/h, g', range: [0.75, 0.92], source: 'Wheels magazine, ring of 60 m: compact car 0.87 g; the friction table as above', of: (n) => n.b60!.g },
  { what: 'steady bend at 100 km/h, g', range: [0.7, 0.92], source: 'the same: a road car has no more grip when fast', of: (n) => n.b100!.g },
  { what: 'at the limit the nose pushes out, the tail stays: degrees of tail', range: [-6, 3], source: 'our judgement: ordinary cars are built to understeer', of: (n) => n.b80!.tail },
  { what: 'roll in that bend as seen, degrees to the outside for each g', range: [2.5, 7], source: 'our judgement for a soft road car; 1.0 to 1.8 is the aim for stiff saloons (Milliken, cited by the University of the Highlands)', of: (n) => (n.b60!.roll + n.b60!.drawn) / n.b60!.g },
  { what: 'nose down when braking as seen, degrees', range: [1.2, 4], source: 'our judgement: to be seen, not to be laughed at', of: (n) => n.dive + n.diveDrawn },
];

export interface ClassRule {
  id: string;
  what: string;
  holds(n: Numbers, compact: Numbers): boolean;
}
export const CLASSES: readonly ClassRule[] = [
  { id: 'bus_12m', what: 'slower away, longer to stop, less grip than the compact car', holds: (n, c) => n.to50 > c.to50 * 1.8 && n.stop50 > c.stop50 * 1.2 && n.b40!.g < c.b40!.g * 0.8 },
  { id: 'lorry', what: 'slower away, longer to stop, less grip', holds: (n, c) => n.to50 > c.to50 * 1.4 && n.stop50 > c.stop50 * 1.2 && n.b40!.g < c.b40!.g * 0.9 },
  { id: 'van', what: 'longer to stop, less grip, rolls more', holds: (n, c) => n.stop50 > c.stop50 * 1.05 && n.b60!.g < c.b60!.g && (n.b60!.roll + n.b60!.drawn) / n.b60!.g > (c.b60!.roll + c.b60!.drawn) / c.b60!.g },
  { id: 'offroad', what: 'rolls more, grips a little less', holds: (n, c) => n.b60!.g <= c.b60!.g * 1.02 && (n.b60!.roll + n.b60!.drawn) / n.b60!.g > (c.b60!.roll + c.b60!.drawn) / c.b60!.g },
  { id: 'sport', what: 'quicker, stops shorter, more grip, rolls less', holds: (n, c) => n.to100 < c.to100 * 0.75 && n.stop100 < c.stop100 && n.b60!.g > c.b60!.g * 1.08 && (n.b60!.roll + n.b60!.drawn) / n.b60!.g < 0.7 * ((c.b60!.roll + c.b60!.drawn) / c.b60!.g) },
];
