// What Benrath station has beyond the plan of all stations (switch `stationBenrath`): canopies over the middle of both
// platforms with their columns, screens, clocks and lifts. Places in content/traffic/rails/benrath.json of the region, which
// the Blender scripts (tools/assets/station-benrath/) read too. Pure, no pictures in here.
import data from '@region/content/traffic/rails/benrath.json';
import type { BoxCollision, PostCollision } from '../../../core/types';
import { isOn } from '../../../core/switches';
import { headingOf, STATIONS, topAt, worldOf, type Kind, type P3, type Platform } from '../plan';

export interface Fit {
  /** Which of the models: `near34`, `far34` … */
  name: string;
  /** Start of the canopy, its left and right edge there, and the same at its end. */
  canopy: [number, number, number, number, number, number];
  /** Along the axis, and where its two columns stand if it has not the one in the middle. */
  frames: number[][];
  /** Glass screens: from, to. */
  screens: [number, number][];
  /** Hanging clocks: t, u, height of the middle over the platform. */
  clocks: [number, number, number][];
  /** Slanting white bars between the line and the edge. */
  hatched: boolean;
  /** Covers of cable shafts: t, u. */
  covers: [number, number][];
  /** Column to call for help: t, u. */
  help: [number, number];
  lift: { kind: string; t: number; u: number; half: [number, number]; high: number };
}
const FITS = data.platforms as unknown as Record<string, Fit>;

export const fitOf = (p: Platform): Fit | null => (isOn('stationBenrath') ? FITS[p.id] ?? null : null);
/** Outlines of the flat roofs of the baked world that the canopies stand for. */
export const goneRoofs = (): number[][] => (isOn('stationBenrath') ? data.gone : []);

/** The landmark for which the model of the station building stands. */
export const BUILDING = data.building;

/** Does the model of a lift stand here, so that only its lower door is left to draw? */
export const ownLift = (x: number, z: number): boolean => isOn('stationBenrath') && STATIONS.some((s) => s.platforms.some((p) => {
  const f = FITS[p.id];
  const at = f && worldOf(p, f.lift.t, f.lift.u);
  return at && Math.hypot(at.x - x, at.z - z) < 1;
}));

/** Heights of the boards over the platform, middle and edge: as in canopy.py. */
const LOW = 3.45;
const HIGH = 4.02;
const SCREEN = 2.25;
/** Height of the lamp masts on the open ends: as in openings.py. */
export const MAST = 5;
/** Furniture of the plan that is part of the models here. */
const OWN: ReadonlySet<Kind> = new Set(['low', 'lamp', 'clock']);
export const ownKind = (kind: Kind): boolean => OWN.has(kind);

/** Middle of the canopy at t, and half its width. */
export function wing(f: Fit, t: number): { mid: number; half: number } {
  const [t0, l0, r0, t1, l1, r1] = f.canopy;
  const k = (t - t0) / (t1 - t0);
  const [l, r] = [l0 + (l1 - l0) * k, r0 + (r1 - r0) * k];
  return { mid: (l + r) / 2, half: (r - l) / 2 };
}

/** Where the columns stand: t, u. */
export const columns = (f: Fit): [number, number][] => f.frames.flatMap(([t, ...us]) => (us.length ? us : [wing(f, t!).mid]).map((u): [number, number] => [t!, u]));

export interface Seat {
  /** Which model (seats.py): a row that looks one way, or two rows back to back. */
  model: 'seatrow' | 'seatpair' | 'slatpair';
  t: number;
  u: number;
  /** Turn of the model about the vertical in the frame of the platform; at 0 it looks along the axis. */
  turn: number;
}
/** Metres beyond the canopy up to which the seats are the new ones of steel; further out the old ones of wood are left. */
const RENEWED = 24;
/** How far a pair and a row reach from their middle: along, across. */
const SEATS = { pair: [1.0, 0.6], row: [1.12, 0.3] } as const;

/** Where one sits on a platform: behind the glass screens out of the wind, in the shelter, and back to back along the middle. */
export function seatsOf(p: Platform, f: Fit): Seat[] {
  const screens = f.screens.flatMap(([a, b]) => [[a, (a + b) / 2], [(a + b) / 2, b]].flatMap(([c, d], i) => [-1, 1].flatMap((side): Seat[] => {
    // the bay next to the lift stays empty: room for a wheelchair or a pram
    if (side > 0 && (i === 0) === (Math.abs(a - f.lift.t) < Math.abs(b - f.lift.t))) return [];
    const t = (c! + d!) / 2;
    return [{ model: 'seatrow', t, u: wing(f, t).mid + side * 0.08, turn: (-side * Math.PI) / 2 }];
  })));
  const items = p.items.flatMap(([kind, t, u, turn]): Seat[] => {
    const a = (-turn * Math.PI) / 180;
    if (kind === 'bench') return [{ model: t > f.canopy[0] - RENEWED && t < f.canopy[3] + RENEWED ? 'seatpair' : 'slatpair', t, u, turn: a }];
    // against its back wall
    return kind === 'shelter' ? [{ model: 'seatrow', t: t - Math.cos(a) * 0.68, u: u + Math.sin(a) * 0.68, turn: a }] : [];
  });
  return [...screens, ...items];
}

/** What stops him, in the world's frame; the roof is a surface: the camera stays below it. */
export function solidFit(p: Platform, f: Fit): { posts: PostCollision[]; boxes: BoxCollision[]; roof: [P3, P3, P3][] } {
  const rotation = headingOf(p);
  const box = (t: number, u: number, hx: number, hz: number, high: number): BoxCollision => ({ ...worldOf(p, t, u), y0: topAt(p, t) - 0.1, y1: topAt(p, t) + high, hx, hz, rotation });
  const boxes = f.screens.flatMap(([a, b]) => {
    const m = (a + b) / 2;
    const { mid } = wing(f, m);
    return [box(m, mid, 0.05, (b - a) / 2, SCREEN), ...[a, m, b].map((t) => box(t, mid, 1.38, 0.05, SCREEN))];
  });
  for (const s of seatsOf(p, f)) {
    const row = s.model === 'seatrow';
    const [long, deep] = SEATS[row ? 'row' : 'pair'];
    // the middle of a row lies before its back
    const off = row ? 0.28 : 0;
    boxes.push({ ...box(s.t + Math.cos(s.turn) * off, s.u - Math.sin(s.turn) * off, long, deep, 0.46), rotation: rotation + s.turn });
  }
  boxes.push(box(...f.help, 0.17, 0.12, 2.1));
  boxes.push(box(f.lift.t, f.lift.u, ...f.lift.half, f.lift.high));
  const [t0, , , t1] = f.canopy;
  const at = (t: number, side: number): P3 => {
    const { mid, half } = wing(f, t);
    return [t, topAt(p, t) + (side ? HIGH : LOW), mid + side * half];
  };
  return {
    posts: columns(f).map(([t, u]) => ({ ...worldOf(p, t, u), y0: topAt(p, t) - 0.2, y1: topAt(p, t) + LOW, radius: 0.17 })),
    boxes,
    roof: [-1, 1].flatMap((s): [P3, P3, P3][] => [[at(t0, 0), at(t0, s), at(t1, s)], [at(t0, 0), at(t1, s), at(t1, 0)]]),
  };
}

/** The hanging lamps: t, height over the platform, u. */
export const hanging = (f: Fit): P3[] => f.frames.flatMap(([t]) => [-0.52, 0.52].map((d): P3 => {
  const { mid, half } = wing(f, t!);
  return [t! + 0.16, LOW + (HIGH - LOW) * Math.abs(d) - 0.91, mid + d * half];
}));
