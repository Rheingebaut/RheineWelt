// The way through the arcade house: shop fronts on both sides, a floor of pale stone, and a glass roof that lights it. It
// takes the place of the plain lining the world has there (plan.ts, `clear`).
import type { BoxCollision } from '../../core/types';
import type { Form } from '../boulevard/form';
import { letters } from '../boulevard/goods';
import { paint, POLISHED, quarter } from '../boulevard/look';
import { Frame, type XZ } from '../boulevard/plan';
import type { V } from '../riverside/shape';
import { HOUSE, shopNames } from './plan';

export type HeightAt = (x: number, z: number) => number;

const FLOOR = paint('marble', '#cfc4b0');
const EDGE = paint('granite', '#6f625a');
const STONE = paint('granite', HOUSE.colours.smooth);
const WHITE = paint('plain', '#e4dfd4');
const SKY = paint('plain', '#d4e4ea');
const METAL = paint('brushed', '#b9bec0');
const FRAME = paint('plain', '#2c3532');
const BOARD = paint('stucco', '#2d2724', 0.8);

/** Metres: a shop's width, a pane's, and how high the floor lies over the ground. */
const SHOP = 5.2;
const PANE = 2.2;
const FLOOR_UP = 0.03;
/** Light of the roof and of what is behind the shop windows. */
const LIGHT = { roof: 0.75, white: 0.22, shop: 0.4 };

const mix = (a: XZ, b: XZ, t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Shop fronts along a wall from a to b, the way on its right-hand side; `n` counts the shops, so that no two neighbours are alike. */
function shops(f: Form, a: XZ, b: XZ, top: number, ground: HeightAt, solids: BoxCollision[], n: number): number {
  const frame = new Frame(a, b);
  const names = shopNames();
  const many = Math.max(1, Math.round(frame.long / SHOP));
  const w = frame.long / many;
  for (let k = 0; k < many; k++) {
    const mid = frame.at(w * (k + 0.5));
    const foot = Math.min(ground(mid.x, mid.z), ground(...a), ground(...b));
    const high = top - foot;
    const no = n + k;
    f.at(mid.x, foot, mid.z, frame.facing, () => {
      const [x0, x1, sill, head] = [-w / 2 + 0.22, w / 2 - 0.22, 0.32, 2.12];
      const flat = (p0: number, p1: number, y0: number, y1: number, z: number, p: typeof STONE, glow = 0, rect?: number[]): void => f.quad([p0, y0, z], [p1, y0, z], [p1, y1, z], [p0, y1, z], p, glow, rect);
      // pillars, plinth, board
      for (const x of [-w / 2 + 0.11, w / 2 - 0.11]) f.box(x, -0.2, 0.08, 0.22, high + 0.2, 0.16, STONE, 'utb');
      flat(x0, x1, -0.2, sill, 0.1, EDGE);
      flat(x0, x1, head, high, 0.1, w > 2.4 ? BOARD : STONE);
      if (w < 2.4) return flat(x0, x1, sill, head, 0.1, STONE);
      if (high > 3.4) flat(x0, x1, 2.62, high, 0.11, WHITE);
      if (no % 3 !== 1) letters(f, names[no % names.length]!, 0, head + 0.24, 0.125, 0.34, x1 - x0 - 0.4, '#efe2c4', 0.8);
      // the window: goods on shelves behind, or a room behind glass; the door at one end
      const door = no % 2 ? x1 - 1.05 : x0;
      const [g0, g1] = no % 2 ? [x0, door] : [door + 1.05, x1];
      const panes = Math.max(1, Math.round((g1 - g0) / 1.4));
      for (let i = 0; i < panes; i++) {
        const [p0, p1] = [g0 + ((g1 - g0) * i) / panes, g0 + ((g1 - g0) * (i + 1)) / panes];
        if (no % 4 === 3) flat(p0, p1, sill, head, 0.04, paint('panes', '#a9bcc0'), POLISHED, quarter(i + no));
        else flat(p0, p1, sill, head, 0.04, paint(no % 4 === 1 ? 'books' : 'shelves', '#d6cdbf', 2.2), LIGHT.shop);
        f.box(p0, sill, 0.08, 0.06, head - sill, 0.08, FRAME, 'utb');
      }
      flat(door, door + 1.05, 0, head, 0.05, paint('panes', '#7f8d90'), POLISHED, quarter(no));
      for (const x of [door + 0.03, door + 1.02]) f.box(x, 0, 0.09, 0.06, head, 0.08, FRAME, 'utb');
      f.box(0, head - 0.04, 0.1, x1 - x0, 0.06, 0.1, FRAME, 'b');
      f.rod([door + (no % 2 ? 0.18 : 0.87), 0.9, 0.14], [door + (no % 2 ? 0.18 : 0.87), 1.4, 0.14], 0.02, METAL, 5);
    });
  }
  const mid = frame.at(frame.long / 2, -0.02);
  const y = Math.min(ground(...a), ground(...b));
  solids.push({ x: mid.x, z: mid.z, y0: y - 0.5, y1: y + 4, hx: frame.long / 2, hz: 0.14, rotation: frame.facing });
  return n + many;
}

/** Floor and glass roof of a stretch between two walls: corners left and right at its start, right and left at its end. */
function stretch(f: Form, [l0, r0, r1, l1]: readonly XZ[], top: number, ground: HeightAt): void {
  const many = Math.max(1, Math.round(Math.hypot(l1![0] - l0![0], l1![1] - l0![1]) / PANE));
  const across = (t: number): [XZ, XZ] => [mix(l0!, l1!, t), mix(r0!, r1!, t)];
  for (let k = 0; k < many; k++) {
    const [[a, b], [d, c]] = [across(k / many), across((k + 1) / many)];
    const low = (l: XZ, r: XZ, s: number): V => { const p = mix(l, r, s); return [p[0], ground(...p) + FLOOR_UP, p[1]]; };
    const up = (l: XZ, r: XZ, s: number, y = top): V => { const p = mix(l, r, s); return [p[0], y, p[1]]; };
    for (const [s0, s1, p] of [[0, 0.1, EDGE], [0.1, 0.5, FLOOR], [0.5, 0.9, FLOOR], [0.9, 1, EDGE]] as const) f.quad(low(a, b, s0), low(a, b, s1), low(d, c, s1), low(d, c, s0), p, -0.25);
    for (const [s0, s1] of [[0, 0.22], [0.78, 1]] as const) f.quad(up(a, b, s0), up(d, c, s0), up(d, c, s1), up(a, b, s1), WHITE, LIGHT.white);
    // the glass lies a little higher between the white sides, bars under it
    const glass = top + 0.05;
    f.quad(up(a, b, 0.22, glass), up(d, c, 0.22, glass), up(d, c, 0.78, glass), up(a, b, 0.78, glass), SKY, LIGHT.roof);
    f.rod(up(a, b, 0.2), up(a, b, 0.8), 0.045, METAL, 4);
    for (const s of [0.22, 0.5, 0.78]) f.rod(up(a, b, s), up(d, c, s), s === 0.5 ? 0.03 : 0.05, METAL, 4);
  }
}

function room(f: Form, ring: readonly XZ[], top: number, ground: HeightAt): void {
  const mid: XZ = [ring.reduce((n, p) => n + p[0], 0) / ring.length, ring.reduce((n, p) => n + p[1], 0) / ring.length];
  const low = (p: XZ): V => [p[0], ground(...p) + FLOOR_UP + 0.005, p[1]];
  const up = (p: XZ, y: number): V => [p[0], y, p[1]];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const [ia, ib, ea, eb] = [mix(mid, a, 0.72), mix(mid, b, 0.72), mix(mid, a, 0.88), mix(mid, b, 0.88)];
    f.quad(low(a), low(b), low(eb), low(ea), EDGE, -0.25);
    f.tri(low(ea), low(eb), low(mid), FLOOR, -0.25);
    f.quad(up(a, top - 0.01), up(b, top - 0.01), up(ib, top - 0.01), up(ia, top - 0.01), WHITE, LIGHT.white);
    f.tri(up(ia, top + 0.04), up(ib, top + 0.04), up(mid, top + 0.04), SKY, LIGHT.roof);
    f.rod(up(ia, top - 0.01), up(mid, top - 0.01), 0.04, METAL, 4);
    f.rod(up(ia, top - 0.01), up(ib, top - 0.01), 0.05, METAL, 4);
  });
}

/** A round bench of stone with a green bed in it. */
function tub(f: Form, [x, z]: XZ, y: number): void {
  f.turned(x, z, [[1.5, y], [1.5, y + 0.45], [1.05, y + 0.47], [1.05, y + 0.62], [0.95, y + 0.62], [0.95, y + 0.5], [0, y + 0.5]], 20, (ring) => (ring < 5 ? STONE : paint('stucco', '#3d3024')));
  for (let i = 0; i < 12; i++) {
    const [t, r] = [i * 2.4, 0.25 + 0.55 * ((i * 0.618) % 1)];
    f.ball(x + Math.sin(t) * r, y + 0.78 + 0.25 * (1 - r), z + Math.cos(t) * r, 0.27, paint('leaf', i % 3 ? '#4b6338' : '#5f7a40', 0.3), 0.05, [1, 0.9, 1], 7);
  }
}

/** Stone round a mouth of the way: a beam before the hollow over the ceiling, and piers where shops of the baked house stood half in the way. */
function mouth(f: Form, { wall, way }: (typeof HOUSE.passage.ends)[number], ground: HeightAt, solids: BoxCollision[]): void {
  const frame = new Frame(...wall);
  const [foot, under, over] = [Math.min(ground(...wall[0]), ground(...wall[1])) - 0.2, HOUSE.passage.ceiling - 0.06, HOUSE.passage.ceiling + 0.62];
  const part = (t0: number, t1: number, y0: number, y1: number): void => {
    const p = frame.at((t0 + t1) / 2);
    f.at(p.x, 0, p.z, frame.facing, () => f.box(0, y0, 0, t1 - t0, y1 - y0, 0.3, STONE));
    solids.push({ x: p.x, z: p.z, y0, y1, hx: (t1 - t0) / 2, hz: 0.15, rotation: frame.facing });
  };
  part(0, frame.long, under, over);
  for (const [t0, t1] of [[0, way[0]], [way[1], frame.long]] as const) if (t1 - t0 > 0.1) part(t0, t1, foot, under);
}

export function buildPassage(f: Form, ground: HeightAt): BoxCollision[] {
  const { ceiling, tall, strips, tallStrips, rooms } = HOUSE.passage;
  const solids: BoxCollision[] = [];
  let n = 0;
  strips.forEach((s, i) => {
    const top = i < tallStrips ? tall : ceiling;
    stretch(f, s, top, ground);
    n = shops(f, s[0]!, s[3]!, top, ground, solids, n);
    n = shops(f, s[2]!, s[1]!, top, ground, solids, n);
    const up = tall + 0.08; // the glass lies above the ceiling
    if (i === tallStrips - 1) f.quad([s[3]![0], ceiling, s[3]![1]], [s[2]![0], ceiling, s[2]![1]], [s[2]![0], up, s[2]![1]], [s[3]![0], up, s[3]![1]], STONE);
  });
  for (const { ring, doors, tub: at } of rooms) {
    room(f, ring, ceiling, ground);
    ring.forEach((a, i) => { if (!doors.includes(i)) n = shops(f, a, ring[(i + 1) % ring.length]!, ceiling, ground, solids, n); });
    if (at) {
      const y = ground(...at);
      tub(f, at, y);
      solids.push({ x: at[0], z: at[1], y0: y - 0.5, y1: y + 0.62, hx: 1.2, hz: 1.2, rotation: 0 });
    }
  }
  for (const end of HOUSE.passage.ends) mouth(f, end, ground, solids);
  return solids;
}
