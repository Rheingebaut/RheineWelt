// The avenue with its moat, the department store at its north end and the house on the square beside it (switch
// `boulevard`): where the fronts stand, read from the region's content/boulevard/. Pure, no three.js.
//
// A front runs from a to b, x along it, y up, z out into the street.
import type { BoxCollision } from '../../core/types';
import { businessName } from '../../core/names';
import type { Carve } from '../passages';
import frontsFile from '@region/content/boulevard/fronts.json';
import storeFile from '@region/content/boulevard/store.json';

export type XZ = readonly [number, number];
export type StyleName = 'gruender' | 'gruender2' | 'palace' | 'arches' | 'arches2' | 'grid' | 'travertine' | 'limestone' | 'granite' | 'bands' | 'curtain' | 'brick' | 'pavilion' | 'sandstone';
export type Shop =
  | 'dress' | 'suit' | 'shoes' | 'bags' | 'jewels' | 'books' | 'sweets' | 'cafe' | 'perfume' | 'china' | 'art' | 'hats' | 'optic' | 'fur' | 'bank' | 'hotel' | 'passage' | 'flowers' | 'door';
export type Scene = 'railway' | 'wood' | 'bakery' | 'orchestra' | 'carousel' | 'bedroom';

export interface Unit {
  shop: Shop;
  name?: string;
  awning?: string;
}
export interface FrontData {
  id: string;
  side: 'east' | 'west' | 'square';
  a: XZ;
  b: XZ;
  /** Of the pavement at a and at b. */
  ground: XZ;
  /** Top of the wall. */
  top: number;
  style: StyleName;
  units: Unit[];
}
export interface Bay {
  from: number;
  to: number;
  shop: Shop;
  christmas?: Scene;
}

/** A wall seen from the street. */
export class Frame {
  readonly long: number;
  readonly u: XZ;
  readonly n: XZ;
  constructor(readonly a: XZ, readonly b: XZ) {
    this.long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.u = [(b[0] - a[0]) / this.long, (b[1] - a[1]) / this.long];
    this.n = [-this.u[1], this.u[0]];
  }
  at(t: number, out = 0): { x: number; z: number } {
    return { x: this.a[0] + this.u[0] * t + this.n[0] * out, z: this.a[1] + this.u[1] * t + this.n[1] * out };
  }
  /** Heading of somebody who looks at the wall. */
  get facing(): number {
    return Math.atan2(this.n[0], this.n[1]);
  }
  box(structure: string, t0: number, t1: number, out0: number, out1: number, y0: number, y1: number): Carve {
    const p = this.at((t0 + t1) / 2, (out0 + out1) / 2);
    return { structure, centre: [p.x, p.z], along: [...this.u] as [number, number], half: [(t1 - t0) / 2, (out1 - out0) / 2], y: [y0, y1] };
  }
}

export interface Front extends FrontData {
  frame: Frame;
  /** Height of the shops, the pavement's level taken off. */
  shopHigh: number;
}
const make = (f: FrontData): Front => ({ ...f, frame: new Frame(f.a, f.b), shopHigh: f.style === 'sandstone' ? 5.2 : f.style === 'pavilion' ? 4.2 : 4.7 });
export const FRONTS: readonly Front[] = [...(frontsFile.fronts as unknown as FrontData[]), ...(frontsFile.square as unknown as FrontData[])].map(make);
export const groundAt = (f: FrontData, t: number, long: number): number => f.ground[0] + ((f.ground[1] - f.ground[0]) * t) / long;

export const STORE = storeFile as unknown as { landmark: string; squareLandmark: string; names: Record<'store' | 'square', { invented: string; name: string }>; gone: { tile: string; walls: string[]; roofs: number[][] }; sill: number; head: number; glass: number; depth: number; fronts: { id: string; a: XZ; b: XZ; bays: Bay[] }[] };
export const STORE_FRONTS = STORE.fronts.map((f) => ({ ...f, frame: new Frame(f.a, f.b) }));
export const storeName = (which: 'store' | 'square'): string => businessName({ type: 'department_store', ...STORE.names[which] });

/** Depth of a shop's window and of the skin before the old wall. */
export const DEEP = 2.5;
export const SKIN = 0.32;
/** Middle of the letters on the store's roof, along its front to the avenue. */
export const ROOF_NAME = { t: 27.5, y: 74, out: -10.7, h: 1.9, w: 24 };

let modelled = false;
/** Told before a world is read: does it have a model of its own for the house on the square? Then our fronts there stay away. */
export function worldHas(landmarks: readonly { name: string }[]): void {
  modelled = landmarks.some((l) => l.name === STORE.squareLandmark);
}
export const stands = (f: Pick<Front, 'side'>): boolean => !(modelled && f.side === 'square');

/** What is not drawn of the walls that are there. */
export function carves(): Carve[] {
  return [
    ...FRONTS.filter(stands).map((f) => f.frame.box(`boulevard ${f.id}`, 0.3, f.frame.long - 0.3, -DEEP - 0.1, 0.25, Math.min(...f.ground) - 0.6, Math.min(...f.ground) + f.shopHigh - 0.15)),
    ...STORE_FRONTS.flatMap((f) => f.bays.map((b) => f.frame.box(`boulevard ${f.id}`, b.from, b.to, STORE.glass - STORE.depth - 0.05, STORE.glass + 0.01, STORE.sill + 0.02, STORE.head - 0.02))),
  ];
}

/** Is a fitting of the old front (window, door, sign, awning, balcony) covered by one of ours? */
export function covered(x: number, y: number, z: number): boolean {
  return FRONTS.some((f) => {
    if (!stands(f)) return false;
    const [dx, dz] = [x - f.a[0], z - f.a[1]];
    const out = dx * f.frame.n[0] + dz * f.frame.n[1];
    if (out < -0.75 || out > 2.4) return false;
    const t = dx * f.frame.u[0] + dz * f.frame.u[1];
    return t > -0.3 && t < f.frame.long + 0.3 && y < f.top + 0.6;
  });
}
/** Is it part of the baked letters on the store's roof? They are of the model's glass, which no carve reaches. */
export function roofLetter(x: number, y: number, z: number): boolean {
  const f = STORE_FRONTS.find((q) => q.id === 's-east')!.frame;
  const [dx, dz] = [x - f.a[0], z - f.a[1]];
  const [t, out] = [dx * f.u[0] + dz * f.u[1], dx * f.n[0] + dz * f.n[1]];
  return y > ROOF_NAME.y - 0.4 && y < ROOF_NAME.y + 3 && Math.abs(out - ROOF_NAME.out) < 0.3 && Math.abs(t - ROOF_NAME.t) < ROOF_NAME.w / 2 + 1.5;
}
/** Is a pane of the store one that ours takes the place of? */
export function paneGone(x: number, y: number, z: number): boolean {
  return y > STORE.sill - 0.1 && y < STORE.head + 0.1 && STORE_FRONTS.some((f) => {
    const [dx, dz] = [x - f.a[0], z - f.a[1]];
    const [t, out] = [dx * f.frame.u[0] + dz * f.frame.u[1], dx * f.frame.n[0] + dz * f.frame.n[1]];
    return Math.abs(out - STORE.glass) < 0.2 && f.bays.some((b) => t > b.from - 0.2 && t < b.to + 0.2);
  });
}

// ---------------------------------------------------------------- what stands in the street
export interface Thing {
  kind: 'table' | 'tub' | 'board' | 'stand';
  x: number;
  y: number;
  z: number;
  turn: number;
  /** The front it belongs to. */
  of: string;
  n: number;
}
/** Metres before the wall that belong to terraces and tubs. */
export const APRON = 3.6;

export function things(): Thing[] {
  const out: Thing[] = [];
  let n = 0;
  for (const f of FRONTS) {
    const wide = f.frame.long / f.units.length;
    f.units.forEach((u, i) => {
      const put = (kind: Thing['kind'], t: number, away: number, turn = 0): void => {
        const p = f.frame.at(t, away);
        out.push({ kind, x: p.x, z: p.z, y: groundAt(f, t, f.frame.long), turn: f.frame.facing + turn, of: f.id, n: n++ });
      };
      const from = i * wide;
      if (u.shop === 'cafe') for (let t = from + 1; t < from + wide - 0.7; t += 1.75) for (const d of [1.35, 2.95]) if (Math.abs(t - from - wide / 2) > 0.9) put('table', t, d, (t * 7) % 1);
      if (u.shop === 'hotel' || u.shop === 'bank' || u.shop === 'passage') for (const k of [-1, 1]) put('tub', from + wide / 2 + k * 1.75, 0.85);
      if (u.shop === 'flowers') for (const k of [-1, 1]) put('stand', from + wide / 2 + k * wide * 0.3, 0.85);
      if (u.shop === 'books' || u.shop === 'sweets') put('board', from + wide * 0.75, 1.5, 0.25);
    });
  }
  return out;
}

const SOLID: Record<Thing['kind'], [number, number, number]> = { table: [0.35, 0.35, 0.74], tub: [0.32, 0.32, 1.5], board: [0.32, 0.2, 1], stand: [0.9, 0.35, 0.9] };
export const solid = (o: Thing): BoxCollision => {
  const [hx, hz, h] = SOLID[o.kind];
  return { x: o.x, z: o.z, y0: o.y, y1: o.y + h, hx, hz, rotation: o.turn };
};

/** An event has these places for a while (`Boulevard.keepOff`). */
export type Taken = (x: number, z: number) => boolean;
export const left = (all: readonly Thing[], taken: Taken | null): Thing[] => all.filter((o) => !taken?.(o.x, o.z));
