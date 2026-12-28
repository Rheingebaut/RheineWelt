// The three hybrid prototypes: one dark screen on the steering wheel each. Revs in the middle with the gear and the speed; on the left what is in the
// store, on the right what the electric motor does: right of nought it pushes, left of it (green) it recovers. The small figure
// is what may still leave the store in this minute, in megajoules.
import type { Cluster, Dial, Field } from '../format';
import { AMBER, GREEN, RED, dial, needle, row } from './parts';

interface Look {
  size: readonly [number, number];
  round: number;
  ink: string;
  accent: string;
  hand: string;
  /** Revs: thousands at the end of the scale, and where red begins. */
  revs: readonly [most: number, red: number];
  /** Axle and reach of the revs' arc, and the angles it runs between. */
  arc: Pick<Dial, 'y' | 'r' | 'from' | 'to'>;
  /** Axles of the two small scales. */
  side: { x: number; y: number; r: number };
  /** Kilowatts at both ends of the motor's scale. */
  kw: number;
  /** How far up the arc the gear and the speed stand, as a part of its reach. */
  lift: number;
  idle: number;
  thirst: number;
}

const GROUND = '#0a0c0f';
function screen(l: Look): Cluster {
  const ink = { figures: l.ink, ticks: l.ink };
  const small = { ...ink, y: l.side.y, r: l.side.r, size: 0.24, out: 0.6, long: 0.8, short: 0.88, edge: 0.97, bold: [0.05, 0.025], line: 0.97, needle: needle(l.hand, { long: 0.95, tail: -0.3, wide: 0.07, tip: 0.05, cap: 0 }) } as const;
  const figures = (f: Pick<Field, 'shows' | 'x' | 'y' | 'wide' | 'high' | 'places'>): Field => ({ ...f, kind: 'crystal', ground: GROUND, figures: l.ink });
  const below = l.side.y - l.side.r * 0.62;
  return {
    size: l.size,
    outline: { kind: 'box', round: l.round },
    plate: '#15171a',
    patches: [{ x: 0, y: 0, wide: l.size[0] - 0.012, high: l.size[1] - 0.012, colour: GROUND, round: 0.004 }],
    discs: [],
    dials: [
      dial({ shows: 'revs', x: 0, ...l.arc, ...ink, most: l.revs[0], step: 1, fine: 2, size: 0.085, out: 0.8, long: 0.9, short: 0.94, edge: 0.99, bold: [0.02, 0.01], line: 0.99, bands: [{ from: l.revs[1], to: l.revs[0], colour: RED, in: 0.92, out: 0.99 }], needle: needle(l.hand, { long: 0.99, tail: -0.72, wide: 0.03, tip: 0.022, cap: 0 }) }),
      dial({ shows: 'charge', x: -l.side.x, ...small, from: 225, to: -45, most: 100, step: 50, fine: 5, bands: [{ from: 0, to: 15, colour: AMBER, in: 0.8, out: 0.95 }, { from: 15, to: 100, colour: l.accent, in: 0.88, out: 0.95 }], prints: [{ text: '%', x: 0, y: 0, high: 0.0065, colour: l.accent }] }),
      dial({ shows: 'electric', x: l.side.x, ...small, from: 225, to: -45, least: -l.kw, most: l.kw, step: l.kw, fine: 4, labels: [[-l.kw, '-'], [0, '0'], [l.kw, '+']], bands: [{ from: -l.kw, to: 0, colour: GREEN, in: 0.88, out: 0.95 }, { from: 0, to: l.kw, colour: l.accent, in: 0.88, out: 0.95 }], prints: [{ text: 'kW', x: 0, y: 0, high: 0.0065, colour: l.accent }] }),
    ],
    lamps: row(['left', 'right'], -l.side.x - 0.008, l.size[1] / 2 - 0.0125, l.side.x * 2 + 0.016, 0.007).concat(row(['brake', 'engine'], -l.side.x + 0.012, l.size[1] / 2 - 0.0125, l.side.x * 2 - 0.024, 0.007)),
    fields: [
      figures({ shows: 'gear', x: 0, y: l.arc.y + l.arc.r * l.lift, wide: 0.026, high: 0.03, places: 1 }),
      figures({ shows: 'speed', x: 0, y: l.arc.y + l.arc.r * l.lift - 0.026, wide: 0.036, high: 0.016, places: 3 }),
      figures({ shows: 'allowance', x: -l.side.x - 0.005, y: below - 0.006, wide: 0.018, high: 0.0105, places: 1 }),
    ],
    prints: [{ text: 'MJ', x: -l.side.x + 0.0105, y: below - 0.006, high: 0.005, colour: l.accent }],
    type: 'narrow',
    night: { figures: l.ink, needles: l.hand, fields: l.ink, lit: 'figures' },
    idle: l.idle, thirst: l.thirst, tank: 65,
  };
}

export const proto_hybrid_v4 = screen({
  size: [0.24, 0.12], round: 0.014, ink: '#f2f4f5', accent: '#ff5a3c', hand: '#ff3b2a', revs: [9, 8.2], kw: 300,
  arc: { y: -0.014, r: 0.058, from: 200, to: -20 }, side: { x: 0.086, y: -0.004, r: 0.028 }, lift: 0.3, idle: 1.8, thirst: 38,
});
export const proto_hybrid_v6 = screen({
  size: [0.25, 0.112], round: 0.022, ink: '#d9ecff', accent: '#46a8ff', hand: '#ffffff', revs: [9, 7.8], kw: 350,
  arc: { y: -0.016, r: 0.056, from: 180, to: 0 }, side: { x: 0.089, y: -0.006, r: 0.028 }, lift: 0.3, idle: 1.6, thirst: 40,
});
export const proto_hybrid_v8 = screen({
  size: [0.256, 0.118], round: 0.006, ink: '#f4efe4', accent: '#8f9bff', hand: '#ffb02a', revs: [9, 8], kw: 140,
  arc: { y: -0.05, r: 0.092, from: 142, to: 38 }, side: { x: 0.094, y: -0.01, r: 0.027 }, lift: 0.4, idle: 1.3, thirst: 46,
});
