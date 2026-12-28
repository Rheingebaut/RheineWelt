// The four desks: what is where, after the real ones (docs of the region, trains-2005.md). Everything that stands still goes into
// the shape of the room; dials, lamps, levers and the screen are named here and made in index.ts.
import * as THREE from 'three';
import { rgb, Shape, type Rgb } from '../../../world/market/shape';
import { PICTURE } from '../../../world/stations/look';
import type { Dial } from '../../../player/inside/dials';
import { noseAt } from './plan';
import { COLOURS, type Room } from './shell';

const BLACK = rgb(0x121415);
const DARK = rgb(0x24282a);
const STEEL = rgb(0xa9adb0);
const TAN = rgb(0xaaa07c);
const GREY = rgb(0x6c7274);
const NIGHT = rgb(0x2b3138);
const TEAL = rgb(0x6da498);
const WOOD = rgb(0x7a4f2a);
const RED = rgb(0xb3221b);
const YELLOW = rgb(0xd9a514);

export type Reading = 'speed' | 'pull' | 'volts' | 'amps' | 'pipe' | 'tank' | 'cylinder';
export type LampId = 'doorsShut' | 'doorsOpen' | 'green' | 'yellow' | 'red' | 'pzb85' | 'pzb1000' | 'pzb500' | 'brake' | 'guard' | 'power' | 'dead';
export interface DialAt extends Dial {
  shows: Reading;
  /** A second needle on the same dial. */
  also?: Reading;
}
export interface LampAt {
  id: LampId;
  x: number;
  y: number;
  text: string;
  /** The word stands on its left, not below it. */
  beside: boolean;
}
export interface DeskPlan {
  /** Where the instrument panel is (its middle), how far it leans back, its size. */
  panel: { at: THREE.Matrix4; wide: number; high: number };
  dials: DialAt[];
  lamps: LampAt[];
  /** The screen for line and stops, on the panel. */
  screen: { at: THREE.Matrix4; wide: number; high: number };
  levers: Lever[];
}
export interface Lever {
  shape: Shape;
  at: THREE.Matrix4;
  axis: 'x' | 'y';
  /** Radians for the lever fully to power and fully to the brake. */
  power: number;
  brake: number;
}

const place = (x: number, y: number, z: number, tilt = 0, turn = 0): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-tilt, turn, 0, 'YXZ')).setPosition(x, y, z);
const within = (s: Shape, at: THREE.Matrix4, draw: () => void): void => {
  s.at.copy(at);
  draw();
  s.at.identity();
};

/** A frame round something let into the panel; its middle is the origin. */
function frame(s: Shape, w: number, h: number, edge: number, deep: number, colour: Rgb): void {
  for (const k of [-1, 1]) {
    s.box((k * (w + edge)) / 2, 0, deep / 2 - 0.004, edge, h + edge * 2, deep, colour);
    s.box(0, (k * (h + edge)) / 2, deep / 2 - 0.004, w, edge, deep, colour);
  }
}

/** Short toggles in rows on a dark field, as they lie on the desk. */
function toggles(s: Shape, w: number, d: number, across: number, rows: number, bright: Record<number, Rgb> = {}): void {
  s.box(0, 0.004, 0, w, 0.008, d, BLACK);
  for (let i = 0; i < across * rows; i++) {
    const [x, z] = [((i % across) + 0.5) / across - 0.5, (Math.floor(i / across) + 0.5) / rows - 0.5];
    s.box(x * w, 0.018, z * d, 0.016, 0.022, 0.012, bright[i] ?? DARK);
    s.box(x * w, 0.0085, z * d + 0.02, w / across - 0.012, 0.002, 0.002, STEEL);
  }
}

/** The bent neck of the microphone. */
function microphone(r: Room, x: number, y: number, z: number): void {
  const pts: [number, number, number][] = [[x, y, z], [x, y + 0.16, z - 0.01], [x + 0.01, y + 0.25, z + 0.02], [x + 0.03, y + 0.29, z + 0.08]];
  for (let i = 0; i + 1 < pts.length; i++) r.bar(pts[i]!, pts[i + 1]!, 0.011, BLACK);
  r.bar([x + 0.03, y + 0.29, z + 0.08], [x + 0.04, y + 0.28, z + 0.12], 0.03, DARK);
  r.s.box(x, y + 0.008, z, 0.06, 0.016, 0.06, BLACK);
}

/** Desk with a shelf before the glass, the panel falling towards him, and the top he works on. Gives the heights. */
function body(r: Room, x: number, wide: number, colour: Rgb, shelf: Rgb, edge: Rgb): { top: number; z: number; panel: THREE.Matrix4; high: number } {
  const { s, plan: p } = r;
  const f = p.nose[0]![0] + 0.05;
  const sill = p.glass[0]![2] - 0.015;
  const top = sill - 0.24;
  const [a, b] = [f + 0.3, f + 0.38];
  // the shelf goes from wall to wall and follows the nose
  const zs = [f, ...p.nose.map((n) => n[0]).filter((z) => z > f && z < a), a];
  for (let i = 0; i + 1 < zs.length; i++) {
    const [wa, wb] = [noseAt(p, zs[i]!).half, noseAt(p, zs[i + 1]!).half];
    r.face([[-wa, sill, zs[i]!], [wa, sill, zs[i]!], [wb, sill, zs[i + 1]!], [-wb, sill, zs[i + 1]!]], shelf, 0, [0, sill + 1, a]);
  }
  const w = noseAt(p, a).half;
  r.bar([-w, sill, a], [w, sill, a], 0.03, edge);
  const slope = Math.atan2(b - a, sill - 0.02 - top);
  const high = Math.hypot(b - a, sill - 0.02 - top);
  const eye: [number, number, number] = [x, sill + 0.5, p.eye[2]];
  // panel beside the instruments, the top and the front below it, open for his knees
  r.face([[-w, top, b], [w, top, b], [w, sill - 0.015, a], [-w, sill - 0.015, a]], colour, 0, eye);
  const end = b + 0.4;
  const [x0, x1] = [Math.max(-w, x - wide / 2), Math.min(w, x + wide / 2)];
  s.box((x0 + x1) / 2, top - 0.02, (b + end) / 2, x1 - x0, 0.04, end - b, colour);
  r.bar([x0, top - 0.015, end], [x1, top - 0.015, end], 0.05, edge);
  for (const k of [x0 + 0.03, x1 - 0.03]) s.box(k, (p.floor + top - 0.045) / 2, (b + end) / 2, 0.05, top - 0.045 - p.floor, end - b - 0.02, COLOURS[p.desk].low);
  r.face([[-w, p.floor, b + 0.01], [w, p.floor, b + 0.01], [w, top - 0.03, b + 0.01], [-w, top - 0.03, b + 0.01]], DARK, 0, eye);
  s.box(x, p.floor + 0.08, b + 0.2, 0.42, 0.03, 0.26, DARK); // for his feet
  s.box(x + 0.1, p.floor + 0.12, b + 0.16, 0.09, 0.03, 0.14, STEEL);
  return { top, z: b, panel: place(x, (sill - 0.015 + top) / 2, (a + b) / 2 + 0.012, slope), high };
}

/** A lever that stands up from the desk and tips forwards for power. */
function stick(x: number, y: number, z: number, high: number, grip: Rgb, turned = false): Lever {
  const shape = new Shape(PICTURE.white);
  shape.turned(0, 0, [[0.011, 0], [0.009, high * 0.6]], 8, STEEL);
  if (turned) shape.box(0, high * 0.8, 0, 0.13, 0.036, 0.04, grip);
  else shape.turned(0, 0, [[0.012, high * 0.55], [0.022, high * 0.66], [0.024, high * 0.86], [0.016, high], [0, high * 1.02]], 10, grip);
  return { shape, at: place(x, y, z), axis: 'x', power: -0.5, brake: 0.5 };
}

const lamp = (id: LampId, x: number, y: number, text: string, beside = false): LampAt => ({ id, x, y, text, beside });
const SPEED = { step: 20, fine: 4, unit: 'km/h', shows: 'speed' } as const;

/** Desk of the engine and, by conclusion, of the coach with a cab: on the right, screen, four dials, drum, two valves at the wall. */
function engine(r: Room): DeskPlan {
  const { s, plan: p } = r;
  const x = p.eye[0];
  const d = body(r, x, 1.5, TAN, TAN, TAN);
  const wide = 0.98;
  within(s, d.panel, () => {
    s.box(0, 0, -0.006, wide, d.high, 0.012, BLACK);
    within(s, new THREE.Matrix4().copy(d.panel).multiply(place(-0.36, 0.005, 0.008)), () => frame(s, 0.2, 0.15, 0.016, 0.014, DARK));
  });
  const wall = noseAt(p, d.z).half;
  // let into the top: a tray for papers, toggles on both sides
  s.box(x + 0.05, d.top + 0.002, d.z + 0.17, 0.3, 0.004, 0.2, rgb(0x7d755a));
  s.box(x + 0.04, d.top + 0.006, d.z + 0.17, 0.15, 0.004, 0.17, rgb(0xe6e4da));
  within(s, place(x + 0.34, d.top, d.z + 0.16), () => toggles(s, 0.2, 0.2, 4, 3, { 6: YELLOW }));
  within(s, place(x - 0.3, d.top, d.z + 0.07), () => toggles(s, 0.2, 0.08, 4, 1));
  // the wing on his left with the telephone and more switches
  within(s, place(x - 0.86, d.top - 0.02, d.z + 0.3, 0, 0.45), () => {
    s.box(0, -0.03, 0, 0.36, 0.05, 0.62, TAN);
    s.box(-0.17, 0.09, 0, 0.03, 0.22, 0.62, BLACK);
  });
  within(s, place(x - 0.82, d.top + 0.008, d.z + 0.42, 0, 0.45), () => toggles(s, 0.22, 0.26, 2, 4));
  within(s, place(x - 0.72, d.top + 0.03, d.z + 0.13, 0, 0.9), () => {
    s.box(0, 0, 0, 0.21, 0.04, 0.06, BLACK);
    for (const k of [-0.085, 0.085]) s.box(k, 0.012, 0, 0.05, 0.045, 0.066, BLACK);
  });
  microphone(r, x - 0.52, d.top, d.z + 0.05);
  // the valves of the air brakes on their console at the wall
  s.box(wall - 0.09, d.top - 0.02, d.z + 0.36, 0.22, 0.16, 0.44, TAN);
  const valve = (z: number, y: number): Lever => {
    s.turned(wall - 0.1, z, [[0.045, d.top + 0.06], [0.045, y - 0.02], [0.03, y]], 12, BLACK);
    const shape = new Shape(PICTURE.white);
    shape.turned(0, 0, [[0.024, 0], [0.024, 0.025], [0, 0.03]], 10, STEEL);
    shape.box(-0.075, 0.014, 0, 0.13, 0.018, 0.022, BLACK);
    shape.box(-0.145, 0.016, 0, 0.05, 0.03, 0.032, BLACK);
    return { shape, at: place(wall - 0.1, y, z), axis: 'y', power: 0, brake: 0.9 };
  };
  const drum = new Shape(PICTURE.white);
  // a drum lying across: its rim is rolled away from him for power
  drum.at.makeRotationZ(Math.PI / 2);
  drum.turned(0, 0, [[0, -0.085], [0.062, -0.085], [0.062, 0.085], [0, 0.085]], 20, BLACK);
  drum.at.identity();
  drum.box(-0.02, 0.05, 0.046, 0.11, 0.028, 0.03, DARK);
  drum.box(0.075, 0.066, 0.004, 0.02, 0.026, 0.02, BLACK);
  for (let i = -3; i <= 3; i++) drum.box(0.05, 0.0625 * Math.cos(i * 0.28), 0.0625 * Math.sin(i * 0.28), 0.018, 0.003, 0.004, rgb(0xe8e8e2));
  const dials: DialAt[] = [
    { x: -0.13, y: 0.018, r: 0.054, most: 150, least: -150, step: 50, fine: 5, unit: 'kN', shows: 'pull' },
    { x: 0.03, y: 0.018, r: 0.054, most: 160, ...SPEED },
    { x: 0.27, y: 0.012, r: 0.05, most: 12, step: 2, fine: 2, unit: 'bar', shows: 'tank', also: 'pipe' },
    { x: 0.39, y: 0.028, r: 0.032, most: 6, step: 2, fine: 2, unit: 'bar', shows: 'cylinder' },
  ];
  const lamps = [lamp('pzb85', -0.215, -0.064, '85'), lamp('pzb1000', -0.165, -0.064, '1000'), lamp('pzb500', -0.115, -0.064, '500'), lamp('green', -0.06, -0.064, ''), lamp('yellow', -0.025, -0.064, 'Signal'), lamp('red', 0.01, -0.064, ''), lamp('doorsShut', 0.075, -0.064, 'Türen'), lamp('guard', 0.135, -0.064, 'Zwang'), lamp('power', 0.17, 0.05, 'HS')];
  return { panel: { at: d.panel, wide, high: d.high }, dials, lamps, screen: { at: new THREE.Matrix4().copy(d.panel).multiply(place(-0.36, 0.005, 0.01)), wide: 0.2, high: 0.15 },
    levers: [{ shape: drum, at: place(x - 0.3, d.top + 0.02, d.z + 0.22), axis: 'x', power: -0.85, brake: 0.25 }, valve(d.z + 0.26, d.top + 0.13), valve(d.z + 0.46, d.top + 0.1)] };
}

/** The light rail car: he sits in the left half, one lever for power and brake, rows of lit buttons; a cupboard on the right. */
function light(r: Room): DeskPlan {
  const { s, plan: p } = r;
  const x = p.eye[0];
  const d = body(r, x, 1.25, GREY, DARK, BLACK);
  const wide = 0.86;
  within(s, d.panel, () => s.box(0, 0, -0.006, wide, d.high, 0.012, BLACK));
  const right = noseAt(p, d.z + 0.3).half;
  s.box((x + 0.66 + right) / 2, (p.floor + d.top + 0.08) / 2, d.z + 0.32, right - x - 0.66, d.top + 0.08 - p.floor, 0.62, COLOURS.light.low);
  s.box((x + 0.66 + right) / 2, d.top + 0.085, d.z + 0.32, right - x - 0.64, 0.02, 0.64, DARK);
  // the box that knows line and stops stands on the shelf
  const sill = p.glass[0]![2];
  const box = place(x + 0.62, sill + 0.06, d.z - 0.06, 0.25, -0.5);
  within(s, box, () => (s.box(0, 0, -0.05, 0.27, 0.17, 0.09, BLACK), [0, 1, 2, 3, 4, 5].forEach((i) => s.box(-0.1 + i * 0.04, -0.065, 0, 0.028, 0.018, 0.01, i === 5 ? RED : GREY))));
  within(s, place(x + 0.33, d.top, d.z + 0.17), () => toggles(s, 0.24, 0.17, 5, 2, { 0: rgb(0x2f8f46), 5: RED }));
  within(s, place(x, d.top, d.z + 0.2), () => s.box(0, 0.004, 0, 0.24, 0.004, 0.17, rgb(0xe3e2d9)));
  s.box(x - 0.36, d.top + 0.006, d.z + 0.2, 0.14, 0.012, 0.26, BLACK);
  for (let i = -4; i <= 4; i++) s.box(x - 0.415, d.top + 0.0125, d.z + 0.2 - i * 0.025, 0.018, 0.002, 0.004, STEEL);
  microphone(r, x + 0.36, sill, d.z - 0.12);
  const dials: DialAt[] = [
    { x: -0.31, y: 0.03, r: 0.043, most: 900, least: 400, step: 100, fine: 2, unit: 'V', shows: 'volts' },
    { x: -0.18, y: 0.03, r: 0.043, most: 800, least: -800, step: 400, fine: 4, unit: 'A', shows: 'amps' },
    { x: 0, y: 0.012, r: 0.072, most: 100, ...SPEED },
    { x: 0.18, y: 0.03, r: 0.043, most: 12, step: 3, fine: 3, unit: 'bar', shows: 'tank', also: 'cylinder' },
  ];
  const lamps = [lamp('doorsShut', -0.35, -0.052, 'Tür zu'), lamp('doorsOpen', -0.27, -0.052, 'Tür auf'), lamp('brake', -0.19, -0.052, 'Bremse'), lamp('power', -0.115, -0.052, 'Fahrt'), lamp('green', 0.27, 0.05, ''), lamp('yellow', 0.31, 0.05, 'Signal'), lamp('red', 0.35, 0.05, ''), lamp('guard', 0.275, -0.035, 'Tempo'), lamp('dead', 0.355, -0.035, 'Störung')];
  return { panel: { at: d.panel, wide, high: d.high }, dials, lamps, screen: { at: new THREE.Matrix4().copy(box).multiply(place(0, 0.018, 0.001)), wide: 0.22, high: 0.1 }, levers: [stick(x - 0.36, d.top, d.z + 0.2, 0.17, BLACK, true)] };
}

/** Low-floor trams: he sits in the middle of a wide dark desk, lever at his left hand, everything on one bent panel. */
function low(r: Room, newer: boolean): DeskPlan {
  const { s, plan: p } = r;
  const x = p.eye[0];
  const d = body(r, x, 1.7, newer ? NIGHT : DARK, newer ? NIGHT : BLACK, newer ? GREY : DARK);
  const wide = 1.06;
  within(s, d.panel, () => s.box(0, 0, -0.006, wide, d.high, 0.012, BLACK));
  const screen = new THREE.Matrix4().copy(d.panel).multiply(place(0.27, 0.005, 0.012));
  within(s, screen, () => frame(s, 0.21, 0.15, 0.018, 0.014, newer ? GREY : DARK));
  if (newer) within(s, new THREE.Matrix4().copy(d.panel).multiply(place(-0.33, 0.005, 0.01)), () => (frame(s, 0.2, 0.14, 0.018, 0.012, GREY), s.box(0, 0, -0.001, 0.2, 0.14, 0.004, rgb(0x20303a), 0.4)));
  // wings on both sides with the buttons for doors, bell and lights
  for (const side of [-1, 1]) {
    within(s, place(side * 0.68, d.top + 0.012, d.z + 0.28, 0, -side * 0.35), () => {
      s.box(0, -0.02, 0, 0.3, 0.05, 0.5, newer ? NIGHT : DARK);
      for (let i = 0; i < 8; i++) s.turned(-0.09 + (i % 2) * 0.09, -0.18 + Math.floor(i / 2) * 0.075, [[0.017, 0.004], [0.017, 0.014], [0, 0.016]], 10, side > 0 ? (i < 2 ? rgb(0x2f8f46) : i === 7 ? RED : GREY) : i === 0 ? YELLOW : GREY);
    });
  }
  microphone(r, 0.52, p.glass[0]![2], d.z - 0.14);
  s.box(x - 0.42, d.top + 0.012, d.z + 0.24, 0.09, 0.03, 0.2, BLACK);
  const dials: DialAt[] = [
    { x: 0, y: 0.005, r: 0.078, most: 80, step: 10, fine: 2, unit: 'km/h', shows: 'speed' },
    ...(newer ? [] : [{ x: -0.36, y: 0.02, r: 0.045, most: 900, least: 400, step: 100, fine: 2, unit: 'V', shows: 'volts' }, { x: -0.23, y: 0.02, r: 0.045, most: 600, least: -600, step: 300, fine: 3, unit: 'A', shows: 'amps' }] satisfies DialAt[]),
  ];
  const lamps = [lamp('doorsShut', -0.1, 0.07, 'Tür zu', true), lamp('doorsOpen', -0.1, 0.025, 'Tür auf', true), lamp('brake', -0.1, -0.02, 'Bremse', true), lamp('power', -0.1, -0.065, 'Fahrt', true), lamp('green', 0.115, 0.075, ''), lamp('yellow', 0.115, 0.042, ''), lamp('red', 0.115, 0.009, 'Signal'), lamp('guard', 0.115, -0.058, 'Tempo'), lamp('dead', 0.45, -0.055, 'Störung')];
  return { panel: { at: d.panel, wide, high: d.high }, dials, lamps, screen: { at: screen, wide: 0.21, high: 0.15 }, levers: [stick(x - 0.42, d.top + 0.02, d.z + 0.24, 0.13, BLACK)] };
}

/** The tram of the seventies: a crank over a plate with the notches, black plate with three round instruments and two rows of buttons, wood. */
function old(r: Room): DeskPlan {
  const { s, plan: p } = r;
  const x = p.eye[0];
  const d = body(r, x, 1.5, WOOD, TEAL, STEEL);
  const wide = 0.62;
  const panel = new THREE.Matrix4().copy(d.panel).setPosition(x + 0.12, d.panel.elements[13]!, d.panel.elements[14]!);
  within(s, panel, () => (s.box(0, 0, -0.006, wide, d.high, 0.012, BLACK), frame(s, wide, d.high - 0.01, 0.008, 0.012, STEEL)));
  // the crank stands on a plate at his left
  const [cx, cz] = [x - 0.42, d.z + 0.2];
  const y = d.top + 0.05;
  s.box(cx + 0.02, d.top + 0.02, cz + 0.02, 0.36, 0.06, 0.36, rgb(0xc9cdca));
  s.turned(cx, cz, [[0.13, y], [0.13, y + 0.006], [0, y + 0.0061]], 28, BLACK);
  for (let i = -8; i <= 8; i++) {
    const a = i * 0.27;
    s.at.makeRotationY(a).setPosition(cx, y + 0.007, cz);
    s.box(0, 0, -0.112, 0.004, 0.002, i % 4 ? 0.014 : 0.024, i ? STEEL : RED);
  }
  s.at.identity();
  const crank = new Shape(PICTURE.white);
  crank.turned(0, 0, [[0.03, 0], [0.026, 0.05], [0, 0.056]], 12, BLACK);
  crank.box(0, 0.042, -0.075, 0.028, 0.02, 0.13, BLACK);
  crank.turned(0, -0.14, [[0.012, 0.04], [0.02, 0.06], [0.014, 0.085], [0.03, 0.11], [0.027, 0.13], [0, 0.138]], 12, WOOD);
  // the hand brake: a wheel at the right wall
  const w = noseAt(p, d.z + 0.35).half;
  within(s, place(w - 0.16, d.top + 0.02, d.z + 0.4, -0.5, 0.5), () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      s.box(Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0, 0.034, 0.034, 0.022, BLACK);
    }
    for (const k of [0, Math.PI / 2]) s.box(0, 0, 0, k ? 0.02 : 0.25, k ? 0.25 : 0.02, 0.016, STEEL);
  });
  // rail before the board for tickets, box for line and stops on it
  const sill = p.glass[0]![2];
  const box = place(x + 0.56, sill + 0.05, d.z - 0.08, 0.3, -0.45);
  within(s, box, () => s.box(0, 0, -0.05, 0.24, 0.16, 0.09, BLACK));
  s.box(x + 0.52, d.top + 0.004, d.z + 0.22, 0.24, 0.008, 0.16, rgb(0xe6e4da));
  microphone(r, x + 0.3, sill, d.z - 0.12);
  const dials: DialAt[] = [
    { x: -0.2, y: 0.045, r: 0.042, most: 900, least: 400, step: 100, fine: 2, unit: 'V', shows: 'volts' },
    { x: 0, y: 0.04, r: 0.052, most: 80, ...SPEED },
    { x: 0.2, y: 0.045, r: 0.042, most: 400, least: -400, step: 200, fine: 4, unit: 'A', shows: 'amps' },
  ];
  const lamps = [lamp('doorsShut', -0.255, -0.045, 'Tür zu'), lamp('doorsOpen', -0.195, -0.045, 'Tür auf'), lamp('brake', -0.135, -0.045, 'Bremse'), lamp('power', -0.08, -0.045, 'Fahrt'), lamp('green', 0, -0.045, ''), lamp('yellow', 0.035, -0.045, 'Signal'), lamp('red', 0.07, -0.045, ''), lamp('guard', 0.14, -0.045, 'Tempo'), lamp('dead', 0.215, -0.045, 'Störung')];
  return { panel: { at: panel, wide, high: d.high }, dials, lamps, screen: { at: new THREE.Matrix4().copy(box).multiply(place(0, 0.01, 0.001)), wide: 0.2, high: 0.1 },
    levers: [{ shape: crank, at: place(cx, y + 0.008, cz), axis: 'y', power: -2.16, brake: 2.16 }] };
}

export const deskOf = (r: Room): DeskPlan => ({ engine, light, old, low: (q: Room) => low(q, false), new: (q: Room) => low(q, true) })[r.plan.desk](r);
