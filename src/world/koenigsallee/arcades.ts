// The arcades: two wings of reddish granite with a row of pillars, and in the notch between them a round glass tower that
// hangs over the entrance and ends below in a cone of glass. After photographs (the region's docs/koenigsallee.md).
import type { BoxCollision } from '../../core/types';
import type { Form } from '../boulevard/form';
import { letters } from '../boulevard/goods';
import { paint, POLISHED, quarter } from '../boulevard/look';
import { rnd } from '../riverside/look';
import type { Paint, V } from '../riverside/shape';
import { ARCADE_FRONTS, ARCADES, arcadesName, OUT } from './walls';

const GRANITE = paint('granite', '#b7a598');
const SMOOTH = paint('granite', '#c3b1a4');
const SHADE = paint('granite', '#82736a');
const PANEL = paint('granite', '#7d6262');
const FRAME = paint('plain', '#2c3532');
const METAL = paint('brushed', '#c3c8ca');
const DARK = paint('plain', '#26282c');
const COPPER = paint('brushed', '#6f8f84');
const PANE = '#a9d6cb';

/** A window: glass that mirrors, with a frame and bars. */
function glass(f: Form, x0: number, x1: number, y0: number, y1: number, z: number, n: number, bars: number, cross = 0): void {
  const lit = rnd(n, 3, 7) > 0.82;
  f.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], paint('panes', PANE), lit ? 0.5 : POLISHED, quarter(Math.floor(rnd(n, 1, 5) * 4)));
  const bar = (a: number, b: number, c: number, d: number): void => f.quad([a, c, z + 0.05], [b, c, z + 0.05], [b, d, z + 0.05], [a, d, z + 0.05], FRAME);
  bar(x0, x0 + 0.08, y0, y1), bar(x1 - 0.08, x1, y0, y1), bar(x0, x1, y0, y0 + 0.08), bar(x0, x1, y1 - 0.08, y1);
  for (let k = 1; k <= bars; k++) bar(x0 + ((x1 - x0) * k) / (bars + 1) - 0.04, x0 + ((x1 - x0) * k) / (bars + 1) + 0.04, y0, y1);
  if (cross) bar(x0, x1, y0 + (y1 - y0) * cross - 0.04, y0 + (y1 - y0) * cross + 0.04);
}
const flat = (f: Form, x0: number, x1: number, y0: number, y1: number, z: number, p: Paint): void => f.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], p);
/** A slanting roof of ribbed metal over a window: `out` metres wide, `fall` lower at its edge. */
function visor(f: Form, x0: number, x1: number, y: number, z: number, out: number, fall: number): void {
  f.quad([x0, y - fall, z + out], [x1, y - fall, z + out], [x1, y, z], [x0, y, z], COPPER);
  f.block(x0, x1, z + out - 0.04, z + out + 0.02, [y - fall - 0.09, y - fall - 0.09], [y - fall + 0.02, y - fall + 0.02], METAL, '');
  for (const x of [x0 + 0.15, x1 - 0.15]) f.rod([x, y - fall - 0.05, z], [x, y - fall, z + out], 0.022, METAL, 4);
}

/** A wing in its own frame: x from its middle, y above the pavement, z out into the street. */
function wing(f: Form, w: number, bays: number, high: number, seed: number): void {
  const bay = w / bays;
  const [back, wall, front] = [0.14, 0.72, OUT];
  const beam = 13.9;
  const upper: [number, number] = [15.3, 18.0];
  for (let i = 0; i < bays; i++) {
    const [x0, x1] = [-w / 2 + i * bay, -w / 2 + (i + 1) * bay];
    const [a, b] = [x0 + 0.42, x1 - 0.42];
    const n = seed + i * 11;
    // shop window, panel, window of the first floor, panel, window of the second floor
    flat(f, a, b, 0, 0.45, back + 0.06, SHADE);
    f.quad([a, 0.45, back], [b, 0.45, back], [b, 4.3, back], [a, 4.3, back], paint(i % 3 === 1 ? 'shelves' : 'scenes', '#e8dcc6'), 0.35, quarter(n % 4));
    glassBars(f, a, b, 0.45, 4.3, back);
    flat(f, a, b, 4.3, 5.3, back + 0.05, DARK);
    glass(f, a + 0.1, b - 0.1, 5.3, 8.7, back, n + 1, 1, 0.3);
    flat(f, a, b, 8.7, 10.1, back + 0.05, SHADE);
    glass(f, a + 0.25, b - 0.25, 10.1, 13.1, back, n + 2, 1, 0.3);
    flat(f, a, b, 13.1, beam, back + 0.05, SHADE);
    for (const y of [5.3, 10.1]) f.box((a + b) / 2, y - 0.1, back + 0.12, b - a, 0.12, 0.26, SMOOTH, '');
    visor(f, x0 + 0.38, x1 - 0.38, 5.35, back, 2.3, 1.45);
    visor(f, x0 + 0.42, x1 - 0.42, 9.35, back, 1.1, 0.55);
    // pillar, with a joint every three metres
    for (const x of i === bays - 1 ? [x0, x1] : [x0]) {
      const half = x === x0 && i > 0 ? 0.42 : 0.62;
      f.block(x - half, x + half, 0, front, [0, 0], [beam, beam], GRANITE, 'ub');
      f.block(x - half - 0.05, x + half + 0.05, 0, front + 0.05, [0, 0], [0.7, 0.7], DARK, 'ub');
      for (const y of [4.4, 9.2]) f.block(x - half - 0.005, x + half + 0.005, 0, front + 0.005, [y, y], [y + 0.03, y + 0.03], SHADE, 'ubt');
      // a lamp on every pillar
      f.turned(x, front + 0.16, [[0.07, beam - 1.1], [0.09, beam - 1.05], [0.09, beam - 0.75], [0.07, beam - 0.7]], 6, METAL, 0.25);
    }
    // upper storey: wall with a window in a deep hole
    const mid = (x0 + x1) / 2;
    const h = bay * 0.27;
    flat(f, x0, mid - h, beam + 0.5, high - 2.5, wall, SMOOTH), flat(f, mid + h, x1, beam + 0.5, high - 2.5, wall, SMOOTH);
    flat(f, mid - h, mid + h, beam + 0.5, upper[0], wall, SMOOTH), flat(f, mid - h, mid + h, upper[1], high - 2.5, wall, SMOOTH);
    const inner = wall - 0.42;
    f.quad([mid - h, upper[0], wall], [mid - h, upper[0], inner], [mid - h, upper[1], inner], [mid - h, upper[1], wall], GRANITE);
    f.quad([mid + h, upper[0], inner], [mid + h, upper[0], wall], [mid + h, upper[1], wall], [mid + h, upper[1], inner], GRANITE);
    f.quad([mid - h, upper[0], wall], [mid + h, upper[0], wall], [mid + h, upper[0], inner], [mid - h, upper[0], inner], SMOOTH);
    f.quad([mid - h, upper[1], inner], [mid + h, upper[1], inner], [mid + h, upper[1], wall], [mid - h, upper[1], wall], SHADE);
    glass(f, mid - h, mid + h, upper[0], upper[1], inner, n + 3, 1, 0.3);
  }
  // beam over the pillars, a cornice that leans out, a coping of metal
  f.block(-w / 2 - 0.62, w / 2 + 0.62, 0, front + 0.04, [beam, beam], [beam + 0.38, beam + 0.38], GRANITE, '');
  f.quad([-w / 2, beam + 0.38, front + 0.04], [w / 2, beam + 0.38, front + 0.04], [w / 2, beam + 0.6, wall], [-w / 2, beam + 0.6, wall], SMOOTH);
  const lean = high - 2.5;
  f.quad([-w / 2, lean, wall], [w / 2, lean, wall], [w / 2, high - 0.7, wall + 0.55], [-w / 2, high - 0.7, wall + 0.55], GRANITE);
  flat(f, -w / 2, w / 2, high - 0.7, high, wall + 0.55, SMOOTH);
  f.quad([-w / 2, high, wall + 0.6], [w / 2, high, wall + 0.6], [w / 2, high, -0.7], [-w / 2, high, -0.7], DARK);
  for (const e of [-1, 1]) {
    const x = (e * w) / 2;
    f.quad([x, beam + 0.3, -0.4], [x, beam + 0.3, wall], [x, lean, wall], [x, lean, -0.4], SMOOTH);
    f.quad([x, lean, -0.4], [x, lean, wall], [x, high - 0.7, wall + 0.55], [x, high - 0.7, -0.4], GRANITE);
    f.quad([x, high - 0.7, -0.4], [x, high - 0.7, wall + 0.55], [x, high, wall + 0.55], [x, high, -0.4], SMOOTH);
  }
}
function glassBars(f: Form, x0: number, x1: number, y0: number, y1: number, z: number): void {
  for (let k = 0; k <= 2; k++) f.box(x0 + 0.05 + ((x1 - x0 - 0.1) * k) / 2, y0, z + 0.05, 0.08, y1 - y0, 0.08, FRAME, 'ubt');
  f.box((x0 + x1) / 2, 3.3, z + 0.06, x1 - x0, 0.09, 0.09, FRAME, '');
}

const SIDES = 20;
/** A ring of panes between two heights; `r0`, `r1` = its radius below and above. */
function panes(f: Form, r0: number, y0: number, r1: number, y1: number, tint: string | null, bar: Paint, thick: number, seed: number): void {
  for (let k = 0; k < SIDES; k++) {
    const [s, c] = [0, 1].map((e) => ((k + e) / SIDES) * 2 * Math.PI) as [number, number];
    const v = (t: number, r: number, y: number): V => [Math.sin(t) * r, y, Math.cos(t) * r];
    const own = tint === null ? DARK : paint('panes', tint);
    f.quad(v(s, r0, y0), v(c, r0, y0), v(c, r1, y1), v(s, r1, y1), own, tint === null ? 0 : rnd(k, seed) > 0.85 ? 0.4 : POLISHED, tint === null ? undefined : quarter(Math.floor(rnd(k, seed, 2) * 4)));
    f.rod(v(s, r0 + 0.03, y0), v(s, r1 + 0.03, y1), thick, bar, 4);
  }
}
/** A gallery round the tower: grating on brackets, and a railing. */
function gallery(f: Form, y: number, r0: number, r1: number): void {
  const at = (k: number, r: number, h: number): V => [Math.sin((k / SIDES) * 2 * Math.PI) * r, h, Math.cos((k / SIDES) * 2 * Math.PI) * r];
  for (let k = 0; k < SIDES; k++) {
    f.quad(at(k, r1, y), at(k + 1, r1, y), at(k + 1, r0, y), at(k, r0, y), METAL);
    f.quad(at(k, r1, y - 0.2), at(k + 1, r1, y - 0.2), at(k + 1, r1, y + 0.05), at(k, r1, y + 0.05), METAL);
    for (const up of [0.4, 0.72, 1.05]) f.rod(at(k, r1, y + up), at(k + 1, r1, y + up), 0.018, METAL, 3);
    if (k % 2 === 0) f.rod(at(k, r1, y), at(k, r1, y + 1.05), 0.025, METAL, 4), f.rod(at(k, r0, y - 0.5), at(k, r1, y - 0.1), 0.06, DARK, 4);
  }
}

/** The tower in a frame whose middle is its axis, y above the pavement. */
function tower(f: Form): void {
  const G = '#b4ded4';
  // the cone that hangs over the entrance
  f.turned(0, 0, [[0, 9.35], [0.7, 9.3], [1.55, 9.45]], SIDES, METAL);
  panes(f, 1.55, 9.45, 3.95, 12.1, '#7f9c96', METAL, 0.05, 1);
  panes(f, 3.95, 12.1, 4.35, 12.75, '#a8c4bd', METAL, 0.04, 2);
  panes(f, 4.35, 12.75, 4.35, 15.0, '#e6f0f0', METAL, 0.045, 3);
  panes(f, 4.35, 15.0, 4.35, 16.1, null, METAL, 0.045, 4);
  // two storeys of offices, the green one, the sloping glass roof
  for (const [y0, y1, y2, s] of [[16.2, 19.0, 20.1, 5], [20.2, 22.9, 23.8, 6]] as const) {
    panes(f, 4.15, y0, 4.15, y1, G, DARK, 0.05, s);
    panes(f, 4.15, y1, 4.15, y2, null, DARK, 0.05, s + 10);
  }
  panes(f, 4.2, 23.9, 4.45, 27.3, '#8fdccb', DARK, 0.05, 7);
  panes(f, 4.45, 27.3, 2.0, 31.4, '#a3dacd', METAL, 0.045, 8);
  for (const y of [16.1, 20.1, 23.8]) gallery(f, y, 4.1, 5.15);
  // a hoop of pipe round the foot of the roof
  for (let k = 0; k < SIDES; k++) {
    const at = (q: number, r: number, y: number): V => [Math.sin((q / SIDES) * 2 * Math.PI) * r, y, Math.cos((q / SIDES) * 2 * Math.PI) * r];
    f.rod(at(k, 4.95, 27.6), at(k + 1, 4.95, 27.6), 0.05, METAL, 4);
    f.rod(at(k, 2.5, 31.5), at(k + 1, 2.5, 31.5), 0.04, METAL, 4);
    if (k % 2 === 0) f.rod(at(k, 5.1, 24.8), at(k, 4.95, 27.6), 0.03, METAL, 4), f.rod(at(k, 4.95, 27.6), at(k, 2.5, 31.5), 0.025, METAL, 4);
  }
  const cap = paint('brushed', '#8a6f62');
  f.turned(0, 0, [[2.0, 31.4], [1.75, 31.9], [0.85, 34.0], [0.6, 34.15], [0, 34.2]], SIDES, cap);
  f.rod([0, 34, 0], [0, 40.5, 0], 0.05, METAL, 5);
}

/** Panels round the entrance, and which of them (by the middle's angle) are the way in. */
const PANELS = 14;
const isWayIn = (t: number, from: number, to: number): boolean => Math.abs(t - (from + to) / 2) < 0.62;

/** The round of the entrance: a hollow wall of red panels with the way in, in the tower's frame. */
function entrance(f: Form, from: number, to: number, r: number): void {
  const n = PANELS;
  const at = (t: number, y: number, out = 0): V => [Math.sin(t) * (r - out), y, Math.cos(t) * (r - out)];
  const mid = (from + to) / 2;
  for (let k = 0; k < n; k++) {
    const [a, b] = [from + ((to - from) * k) / n, from + ((to - from) * (k + 1)) / n];
    const open = isWayIn((a + b) / 2, from, to);
    const side = k < 3 || k >= n - 3;
    const low = open ? 4.5 : 4.2;
    if (!open) {
      // shop windows to both sides of the way in
      f.quad(at(a, 0), at(b, 0), at(b, 0.4), at(a, 0.4), DARK);
      f.quad(at(a, 0.4), at(b, 0.4), at(b, 3.5), at(a, 3.5), paint('scenes', '#efe2c8'), 0.45, quarter(k % 4));
      f.quad(at(a, 3.5), at(b, 3.5), at(b, low), at(a, low), DARK);
      f.rod(at(a, 0, 0.05), at(a, low, 0.05), 0.05, METAL, 4);
    }
    f.quad(at(a, low), at(b, low), at(b, 12.4), at(a, 12.4), PANEL);
    f.quad(at(a, 12.4), at(b, 12.4), at(b, 21), at(a, 21), side ? SMOOTH : DARK);
    for (const y of [6.8, 9.1]) f.quad(at(a, y, 0.02), at(b, y, 0.02), at(b, y + 0.05, 0.02), at(a, y + 0.05, 0.02), DARK);
    f.rod(at(a, low, 0.01), at(a, 12.4, 0.01), 0.02, DARK, 3);
  }
  // gabled canopy over the way in, the name on its beam and once more on the panels
  f.at(0, 0, 0, mid + Math.PI, () => {
    const z = -(r - 1.9);
    const w = 3.3;
    for (const e of [-1, 1]) {
      f.quad([e * w, 4.35, z + 0.3], [0, 5.5, z + 0.3], [0, 5.5, -r + 0.05], [e * w, 4.35, -r + 0.05], DARK);
      f.quad([e * w, 4.05, z + 0.32], [0, 5.2, z + 0.32], [0, 5.55, z + 0.32], [e * w, 4.4, z + 0.32], FRAME);
      f.rod([e * (w - 0.25), 0, z + 0.2], [e * (w - 0.25), 4.3, z + 0.2], 0.09, METAL, 8);
    }
    f.block(-w + 0.3, w - 0.3, z + 0.1, z + 0.26, [3.55, 3.55], [4.12, 4.12], DARK, '');
    letters(f, arcadesName().toUpperCase(), 0, 3.83, z + 0.28, 0.46, 2 * w - 1, '#f2dca0', 0.9);
    letters(f, arcadesName().toUpperCase(), 0, 7.9, -r + 0.35, 0.62, 3.6, '#e9e4dc', 0.35);
  });
}

/** The first metres of the mall behind the way in, before the plain walls of the city model's passage; x and z from the tower's axis. */
function mall(f: Form): void {
  const high = 4.35;
  const rows = [[[4.35, -3.0], [6.4, -1.35], [18.6, 4.2]], [[4.35, 2.9], [7.9, 5.0], [17.6, 9.6]]] as const;
  for (const [side, row] of rows.entries()) for (let i = 0; i < 2; i++) {
    const [a, b] = [row[i]!, row[i + 1]!];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.6));
    for (let k = 0; k < n; k++) {
      const at = (t: number, y: number): V => [a[0] + ((b[0] - a[0]) * t) / n, y, a[1] + ((b[1] - a[1]) * t) / n];
      f.quad(at(k, 0), at(k + 1, 0), at(k + 1, 0.3), at(k, 0.3), DARK);
      f.quad(at(k, 0.3), at(k + 1, 0.3), at(k + 1, 3.1), at(k, 3.1), paint('scenes', '#efe2c8'), 0.5, quarter((k + side + i) % 4));
      f.quad(at(k, 3.1), at(k + 1, 3.1), at(k + 1, high), at(k, high), paint('plain', '#d9d2c4'));
      f.rod(at(k, 0), at(k, high), 0.09, METAL, 6);
    }
  }
  // ceiling with a band of light along its middle
  const [north, south] = rows;
  for (let i = 0; i < 2; i++) {
    const p = (row: typeof north | typeof south, e: number, share: number): V => {
      const [a, b] = [north[i + e]!, south[i + e]!];
      const s = row === north ? share : 1 - share;
      return [a[0] + (b[0] - a[0]) * s, high, a[1] + (b[1] - a[1]) * s];
    };
    f.quad(p(north, 0, 0), p(north, 1, 0), p(north, 1, 0.46), p(north, 0, 0.46), paint('plain', '#e6e0d4'));
    f.quad(p(south, 0, 0), p(south, 1, 0), p(south, 1, 0.46), p(south, 0, 0.46), paint('plain', '#e6e0d4'));
    f.quad(p(north, 0, 0.46), p(north, 1, 0.46), p(south, 1, 0.46), p(south, 0, 0.46), paint('plain', '#fff1d2'), 0.9);
  }
}

export function buildArcades(f: Form): BoxCollision[] {
  const solids: BoxCollision[] = [];
  const { ground, tower: [cx, cz], entrance: e } = ARCADES;
  ARCADE_FRONTS.forEach(({ frame, bays, high }, i) => {
    const mid = frame.at(frame.long / 2);
    f.at(mid.x, ground, mid.z, frame.facing, () => wing(f, frame.long, bays, high, i * 997 + 5));
    // the wall behind the pillars, whole: with the baked canopies pieces of the baked wall have gone
    const wall = frame.at(frame.long / 2, 0.1);
    solids.push({ x: wall.x, z: wall.z, y0: ground - 0.5, y1: ground + 20, hx: frame.long / 2, hz: 0.3, rotation: frame.facing });
    for (let k = 0; k <= bays; k++) {
      const p = frame.at((frame.long * k) / bays, OUT / 2);
      solids.push({ x: p.x, z: p.z, y0: ground - 0.5, y1: ground + 14, hx: 0.45, hz: OUT / 2, rotation: frame.facing });
    }
  });
  const angle = (p: readonly [number, number]): number => Math.atan2(p[0] - cx, p[1] - cz);
  f.at(cx, ground, cz, 0, () => {
    tower(f);
    mall(f);
    // round the back of the notch, away from the street
    const [a, b] = [angle(e.from), angle(e.to)];
    const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
    const back = Math.PI / 2 > lo && Math.PI / 2 < hi;
    const [from, to] = back ? [lo, hi] : [hi, lo + 2 * Math.PI];
    entrance(f, from, to, e.r);
    const step = (to - from) / PANELS;
    for (let k = 0; k < PANELS; k++) {
      const t = from + step * (k + 0.5);
      if (isWayIn(t, from, to)) continue;
      const r = e.r * Math.cos(step / 2) + 0.15;
      solids.push({ x: cx + Math.sin(t) * r, z: cz + Math.cos(t) * r, y0: ground - 0.5, y1: ground + 12, hx: e.r * Math.sin(step / 2), hz: 0.15, rotation: t });
    }
  });
  return solids;
}
