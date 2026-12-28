// The department store at the north end of the avenue. Its walls are the world's own model (landmark `kaufhof`); here are
// the rooms behind its windows, what lies in them, doors, awnings and the letters. At Christmas toy animals (toys.ts).
// Frame of a front: x along it from its beginning, y above the sea, z out into the street.
import { rnd } from '../riverside/look';
import type { V } from '../riverside/shape';
import type { Form } from './form';
import { display, letters } from './goods';
import { paint, POLISHED } from './look';
import { STORE, storeName, type Bay } from './plan';
import { parcel, scene, star, tree } from './toys';

const { sill, head, glass, depth } = STORE;
const BRASS = '#c9a052';

/** Rooms, frames, awnings and doors: drawn as far as the store is. `ground` = the pavement's height before a bay. */
export function buildRooms(f: Form, bays: readonly Bay[], christmas: boolean, ground: (t: number) => number): void {
  bays.forEach((b, i) => {
    const [x0, x1, z1, z0] = [b.from, b.to, glass, glass - depth];
    const mid = (x0 + x1) / 2;
    const plush = christmas && !!b.christmas;
    const shine = plush ? 0.3 : 0.5;
    const back = (christmas ? ['#8c2733', '#24563f', '#2d3c66', '#94692f'] : ['#c39a72', '#6f9590', '#bd7f74', '#8780ab'])[i % 4]!;
    const side = paint('stucco', plush || b.shop === 'door' ? '#e9dfcf' : back);
    const door = b.shop === 'door';
    const wall = door ? paint('shelves', '#ffffff', 2.2) : paint(plush ? 'stucco' : i % 2 ? 'drape' : 'stucco', plush ? '#2a3558' : back);
    f.quad([x0, sill, z0], [x1, sill, z0], [x1, head, z0], [x0, head, z0], wall, door ? 0.8 : shine);
    f.quad([x0, sill, z1], [x0, sill, z0], [x0, head, z0], [x0, head, z1], side, shine * 0.8);
    f.quad([x1, sill, z0], [x1, sill, z1], [x1, head, z1], [x1, head, z0], side, shine * 0.8);
    f.quad([x0, sill + 0.03, z1], [x1, sill + 0.03, z1], [x1, sill + 0.03, z0], [x0, sill + 0.03, z0], door ? paint('marble', '#d8cdb8') : paint('wood', '#c9a679'), 0.3);
    f.quad([x0, head - 0.03, z0], [x1, head - 0.03, z0], [x1, head - 0.03, z1], [x0, head - 0.03, z1], paint('stucco', '#fff6e2'), plush ? 0.7 : 1.4);
    // brass frame
    const metal = paint('brushed', BRASS);
    for (const x of [x0 + 0.03, x1 - 0.03]) f.box(x, sill, z1 + 0.02, 0.09, head - sill, 0.12, metal, 'ut', POLISHED);
    for (const y of [sill, head - 0.1]) f.block(x0, x1, z1 - 0.04, z1 + 0.09, [y, y], [y + 0.1, y + 0.1], metal, 'b', POLISHED);
    if (door) {
      // three pairs of doors with long handles, and a step down to the pavement
      for (let k = 0; k <= 6; k++) f.box(x0 + 0.1 + ((x1 - x0 - 0.2) * k) / 6, sill, z1, k % 2 ? 0.05 : 0.1, 2.35, 0.08, metal, 'ut', POLISHED);
      f.block(x0, x1, z1 - 0.04, z1 + 0.06, [sill + 2.35, sill + 2.35], [sill + 2.47, sill + 2.47], metal, 'b', POLISHED);
      for (let k = 1; k < 6; k += 2) for (const e of [-0.1, 0.1]) f.rod([x0 + 0.1 + ((x1 - x0 - 0.2) * k) / 6 + e, sill + 0.8, z1 + 0.1], [x0 + 0.1 + ((x1 - x0 - 0.2) * k) / 6 + e, sill + 1.5, z1 + 0.1], 0.02, metal, 6, POLISHED);
      const g = ground(mid);
      const steps = Math.max(1, Math.ceil((sill - g) / 0.17));
      for (let k = 0; k < steps; k++) f.block(x0, x1, z1, 0.15 + k * 0.32, [g - 0.4, g - 0.4], [sill - k * ((sill - g) / steps), sill - k * ((sill - g) / steps)], paint('granite', '#8d8983'), 'bu');
      letters(f, storeName('store'), mid, 39.78, 0.06, 0.5, x1 - x0 + 0.4, '#f2dca0', 1.9);
    }
    canopy(f, x0 - 0.35, x1 + 0.35);
    // warm lamps under the canopy
    for (let x = x0 + 0.6; x < x1; x += 1.25) f.ball(x, 40.02, 0.75, 0.06, paint('plain', '#fff0cc'), 2, [1.2, 0.5, 1.2], 6);
    // over the doors it would hide the name
    if (christmas && !door) garland(f, x0 - 0.15, x1 + 0.15, head + 0.32, 0.3, i);
  });
}

/** Dark slats on iron ribs, over the thin sheet of the model. */
function canopy(f: Form, x0: number, x1: number): void {
  const p = paint('brushed', '#33453f');
  const [y0, y1, z0, z1] = [40.06, 41.02, 0.02, 2.3];
  f.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z0], [x0, y1, z0], p, -0.25);
  f.quad([x1, y0 - 0.02, z1 - 0.02], [x0, y0 - 0.02, z1 - 0.02], [x0, y1 - 0.05, z0], [x1, y1 - 0.05, z0], paint('stucco', '#cfc4ae'), 0.1);
  const n = Math.round((x1 - x0) / 0.42);
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n;
    f.rod([x, y0 + 0.03, z1], [x, y1 + 0.03, z0], 0.025, p, 4);
  }
  f.block(x0, x1, z1 - 0.05, z1 + 0.02, [y0 - 0.16, y0 - 0.16], [y0 + 0.05, y0 + 0.05], p, '', -0.3);
  for (const x of [x0 + 0.05, x1 - 0.05]) f.tri([x, y0, z1], [x, y1, z0], [x, y0, z0], p);
}

/** Fir twigs in bows with lights and red ribbons. */
function garland(f: Form, x0: number, x1: number, y: number, z: number, seed: number): void {
  const [n, bows] = [Math.round((x1 - x0) / 0.13), 2];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const sag = 0.34 * Math.abs(Math.sin(t * Math.PI * bows)) ** 0.8;
    const [x, h] = [x0 + (x1 - x0) * t, y + 0.12 - sag];
    f.ball(x, h, z, 0.105 + 0.03 * rnd(i, seed, 3), paint('leaf', '#2c5a37', 0.13), 0.02, [1.2, 0.9, 0.85], 6);
    if (i % 2) f.ball(x + 0.03, h - 0.04 + 0.09 * rnd(i, seed, 5), z + 0.1, 0.02, paint('plain', '#ffdf9c'), 3.6, [1, 1, 1], 4);
    if (i % 5 === 2) f.ball(x, h - 0.09, z + 0.07, 0.045, paint('brushed', i % 2 ? '#b3202c' : '#d9ae55'), -0.8, [1, 1, 1], 7);
  }
  for (let k = 0; k <= bows; k++) {
    const x = x0 + ((x1 - x0) * k) / bows;
    for (const e of [-1, 1]) f.ball(x + e * 0.13, y + 0.16, z + 0.1, 0.12, paint('drape', '#b3202c', 0.3), 0.08, [1.1, 0.7, 0.45], 8), f.quad([x + e * 0.02, y + 0.13, z + 0.12], [x + e * 0.13, y - 0.28, z + 0.1], [x + e * 0.22, y - 0.24, z + 0.1], [x + e * 0.08, y + 0.14, z + 0.12], paint('drape', '#b3202c', 0.3), 0.08);
    f.ball(x, y + 0.16, z + 0.13, 0.05, paint('drape', '#8f1822', 0.3), 0.08, [1, 1, 0.7], 6);
  }
  star(f, (x0 + x1) / 2, y + 0.02, z + 0.24, 0.17, 2.6);
}

const SMALL: readonly Bay['shop'][] = ['hats', 'bags', 'shoes', 'sweets', 'perfume', 'china', 'jewels'];
/** Christmas in a window with goods: a tree in each corner, parcels under it, baubles and stars from the ceiling. */
function dressed(f: Form, w: number, i: number): void {
  const top = head - sill - 0.08;
  for (const e of [-1, 1]) {
    tree(f, e * (w / 2 - 0.55), -depth + 0.62, 2.15 - 0.3 * rnd(i, e, 5), true);
    parcel(f, e * (w / 2 - 0.5), 0, -0.62, 0.42, 0.34, e > 0 ? '#b3262c' : '#d9ae55', 0.25 * e);
    parcel(f, e * (w / 2 - 0.42), 0.34, -0.62, 0.26, 0.18, e > 0 ? '#f1ece0' : '#24563f', -0.3 * e);
  }
  const n = Math.round(w / 0.75);
  for (let k = 0; k < n; k++) {
    const [x, z, y] = [((k + 0.5) / n - 0.5) * (w - 0.7), -0.4 - 0.5 * (k % 2), top - 0.35 - 0.3 * rnd(i, k, 6)];
    f.rod([x, y, z], [x, top, z], 0.005, paint('plain', '#e8c878'), 3, 0.4);
    if (k % 3 === 1) star(f, x, y - 0.12, z, 0.15, 2);
    else f.ball(x, y - 0.1, z, 0.11, paint('brushed', ['#c22a35', '#e0b04a', '#e9ecef'][k % 3 === 0 ? 0 : 1 + (i % 2)]!), 0.12, [1, 1, 1], 10);
  }
}

/** What lies in one window. */
export function buildWindow(f: Form, b: Bay, i: number, christmas: boolean): void {
  const w = b.to - b.from;
  f.at((b.from + b.to) / 2, sill + 0.03, glass, 0, () => {
    if (christmas && b.christmas) scene(f, b.christmas, w, head - sill - 0.06, depth, i * 13 + Math.round(b.from));
    else {
      // small goods stand larger, or the window looks empty from the street
      const k = SMALL.includes(b.shop) ? 1.35 : 1;
      f.at(0, 0, 0, 0, () => display(f, b.shop, w / k, depth / k, i * 11 + 3), k);
      for (let x = -w / 2 + 0.5; x < w / 2; x += 0.9) f.ball(x, head - sill - 0.1, -0.5, 0.05, paint('plain', '#fff4da'), 2.6, [1, 0.6, 1], 6);
      if (christmas && b.shop !== 'door') dressed(f, w, i);
    }
  });
}

export const panesOf = (f: Form, bays: readonly Bay[]): void => bays.forEach((b) => {
  const at = (x: number, y: number): V => [x, y, glass + 0.02];
  f.quad(at(b.from, sill), at(b.to, sill), at(b.to, head), at(b.from, head), paint('plain'));
});
