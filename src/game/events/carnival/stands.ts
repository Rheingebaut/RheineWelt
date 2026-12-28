// What stands round the column on parade day: the grandstand before the town hall, the commentator's platform,
// garlands and flags over the square. All of it faces −z; the origin is on the ground at the middle of the front edge.
import * as THREE from 'three';
import type { Workshop } from '../shared/paint';

const RED = '#a81214';
const CREAM = '#e2dccb';
const ZINC = '#9a9ea2';
const PLANK = '#6e4632';
const RAIL = '#8f3f22';

export const ROW = { deep: 0.85, rise: 0.4, first: 0.95, seat: 0.55 } as const;
export interface Stand { wide: number; rows: number; text: string }
/** A seat in the frame of the stand: x along it, row from the front. The figure's feet are on the tread. */
export const seatAt = (x: number, row: number): { x: number; y: number; z: number } => ({ x, y: ROW.first + row * ROW.rise, z: 0.75 + row * ROW.deep });

export function buildGrandstand(w: Workshop, { wide, rows, text }: Stand): void {
  const deep = 0.5 + rows * ROW.deep;
  for (let r = 0; r < rows; r++) {
    const s = seatAt(0, r);
    w.box(wide, 0.05, ROW.deep, PLANK, [0, s.y - 0.025, s.z]);
    w.box(wide, 0.05, 0.3, '#7d4a33', [0, s.y + 0.44, s.z + 0.12]);
    w.box(wide, ROW.rise, 0.03, '#4a3026', [0, s.y - ROW.rise / 2, s.z - ROW.deep / 2]);
  }
  // posts and rails of red-brown wood
  const top = seatAt(0, rows - 1).y;
  const bays = Math.round(wide / 2.2);
  const beam = (a: number[], b: number[], thick = 0.05): void => void w.rod(a, b, thick, RAIL, 4);
  for (let i = 0; i <= bays; i++) {
    const x = -wide / 2 + (i * wide) / bays;
    for (let r = 0; r <= rows; r += 2) beam([x, 0, 0.35 + r * ROW.deep], [x, ROW.first + Math.max(0, r - 1) * ROW.rise, 0.35 + r * ROW.deep]);
    beam([x, 0, 0.26], [x, ROW.first + 0.95, 0.26], 0.06);
    beam([x, top, deep], [x, top + 1.1, deep]);
  }
  for (const h of [0.3, 0.62, 0.95]) w.box(wide, 0.14, 0.05, RAIL, [0, ROW.first + h, 0.26]);
  for (const h of [0.55, 1.1]) w.box(wide, 0.12, 0.05, RAIL, [0, top + h, deep]);
  for (const k of [-1, 1]) for (const h of [0.35, 0.7, 1.05]) beam([(k * wide) / 2, ROW.first + h, 0.35], [(k * wide) / 2, top + h, deep], 0.06);
  // cloth in front below, garland along the rail, the board with the greeting
  const n = Math.round(wide / 0.5);
  for (let i = 0; i < n; i++) w.box((wide / n) * 0.99, ROW.first, 0.03 + (i % 2) * 0.02, i % 2 ? RED : CREAM, [-wide / 2 + ((i + 0.5) * wide) / n, ROW.first / 2, 0.24]);
  if (text) w.sign({ text, ink: CREAM, ground: RED, wide: 9, frame: '#f0c419' }, 0.8, [0, 0.52, 0.18], [0, Math.PI, 0]);
}

/** The commentator speaks from here: a small roofed platform with a desk and two loudspeakers on poles. */
export const DESK = { high: 1.5 } as const;
export function buildDesk(w: Workshop, text: string): void {
  w.box(3, 0.08, 2.4, PLANK, [0, DESK.high - 0.04, 1.2]);
  for (let i = 0; i < 6; i++) w.box(0.495, DESK.high, 0.04, i % 2 ? RED : CREAM, [-1.25 + i * 0.5, DESK.high / 2, 0]);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 5; i++) w.box(0.04, DESK.high, 0.475, i % 2 ? RED : CREAM, [k * 1.5, DESK.high / 2, 0.24 + i * 0.48]);
    for (const z of [0.05, 2.35]) w.rod([k * 1.45, 0, z], [k * 1.45, DESK.high + 2.5, z], 0.035, ZINC, 6);
    w.box(0.42, 0.62, 0.36, '#232326', [k * 1.45, DESK.high + 2.85, 0.1], [0.25, 0, 0]);
  }
  // roof with a hanging edge
  w.box(3.3, 0.05, 2.8, CREAM, [0, DESK.high + 2.5, 1.2]);
  for (let i = 0; i < 11; i++) w.add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 12), i % 2 ? '#f0c419' : RED, [-1.5 + i * 0.3, DESK.high + 2.42, -0.2], [Math.PI / 2, 0, 0]);
  w.box(2.7, 0.06, 0.6, '#6d5335', [0, DESK.high + 0.98, 0.4]);
  w.box(2.7, 0.95, 0.04, '#e2b21a', [0, DESK.high + 0.48, 0.12]);
  w.sign({ text, ink: '#a81214', ground: '#e2b21a', wide: 5 }, 0.5, [0, DESK.high + 0.5, 0.09], [0, Math.PI, 0]);
  for (const x of [-0.5, 0.45]) {
    w.rod([x, DESK.high + 1, 0.45], [x + 0.03, DESK.high + 1.38, 0.62], 0.01, '#232326', 5);
    w.add(new THREE.SphereGeometry(0.045, 8, 6), '#c02020', [x + 0.03, DESK.high + 1.4, 0.64]);
  }
}

/** A beer stall: a counter with taps under a striped roof, barrels beside it. Whoever pours stands at z = 0.9. */
export const STALL = { wide: 3.2, deep: 1.9 } as const;
export function buildStall(w: Workshop, text: string): void {
  const { wide, deep } = STALL;
  const [half, top] = [wide / 2, 1.08];
  for (let i = 0; i < 8; i++) w.box((wide / 8) * 0.99, top - 0.05, 0.05, i % 2 ? RED : CREAM, [-half + ((i + 0.5) * wide) / 8, top / 2, 0.05]);
  for (const k of [-1, 1]) w.box(0.05, top - 0.05, deep, PLANK, [k * half, top / 2, deep / 2]);
  w.box(wide + 0.16, 0.06, 0.62, '#7d4a33', [0, top, 0.24]);
  for (const x of [-half, half]) for (const z of [0.05, deep]) w.rod([x, 0, z], [x, z > 1 ? 2.35 : 2.6, z], 0.035, RAIL, 5);
  // the roof falls to the back, its edge hangs in points
  for (let i = 0; i < 10; i++) {
    const x = -half - 0.1 + ((i + 0.5) * (wide + 0.2)) / 10;
    w.box((wide + 0.2) / 10, 0.03, deep + 0.6, i % 2 ? RED : CREAM, [x, 2.52, deep / 2 - 0.1], [0.13, 0, 0]);
    w.add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 10), i % 2 ? RED : CREAM, [x, 2.66, -0.36], [Math.PI / 2, 0, 0]);
  }
  w.sign({ text, ink: '#ffe9a8', ground: '#5a2414', wide: 6, frame: '#e2b21a', edge: '#2a0f08' }, 0.46, [0, 2.32, -0.02], [0, Math.PI, 0]);
  // tap: a brass column with two spouts; a barrel on the counter
  w.rod([-0.3, top, 0.3], [-0.3, top + 0.42, 0.3], 0.045, '#c9992e', 10).rod([-0.46, top + 0.4, 0.3], [-0.14, top + 0.4, 0.3], 0.035, '#c9992e', 8);
  for (const x of [-0.44, -0.16]) w.rod([x, top + 0.4, 0.3], [x, top + 0.3, 0.2], 0.014, '#c9992e', 5).rod([x, top + 0.42, 0.3], [x, top + 0.56, 0.32], 0.016, '#1d1719', 5);
  const barrel = (x: number, y: number, z: number, turn: readonly number[], size = 1): void => {
    w.add(new THREE.LatheGeometry([[0.001, -0.3], [0.2, -0.3], [0.25, 0], [0.2, 0.3], [0.001, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)), 14), '#8a5a30', [x, y, z], turn, [size, size, size]);
    for (const h of [-0.18, 0.18]) w.add(new THREE.CylinderGeometry(0.236, 0.236, 0.05, 14, 1, true).translate(0, h, 0), '#3a3a3c', [x, y, z], turn, [size, size, size]);
  };
  barrel(0.95, top + 0.25, 0.28, [Math.PI / 2, 0, 0], 0.9);
  for (const [x, y, z] of [[half + 0.35, 0.32, 0.5], [half + 0.35, 0.32, 1.05], [half + 0.37, 0.94, 0.75]] as const) barrel(x, y, z, [0, 0, 0], 1.05);
  // small straight glasses, dark beer under white foam
  for (let i = 0; i < 11; i++) {
    const [x, z] = [-1.35 + (i % 6) * 0.13 + (i > 5 ? 0.06 : 0), 0.08 + Math.floor(i / 6) * 0.13];
    w.add(new THREE.CylinderGeometry(0.031, 0.029, 0.1, 8), '#6a2c10', [x, top + 0.08, z]).add(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 8), '#f3ead2', [x, top + 0.145, z]);
  }
}

/** A line of coloured points of cloth between two places, hanging through by `sag`. */
export function garland(w: Workshop, a: readonly number[], b: readonly number[], sag: number, seed = 0): void {
  const span = Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!);
  const n = Math.max(4, Math.round(span / 0.55));
  const turn = Math.atan2(-(b[2]! - a[2]!), b[0]! - a[0]!);
  const at = (t: number): number[] => [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t - 4 * sag * t * (1 - t), a[2]! + (b[2]! - a[2]!) * t];
  const point = new THREE.BufferGeometry();
  point.setAttribute('position', new THREE.Float32BufferAttribute([-0.19, 0, 0, 0, -0.42, 0, 0.19, 0, 0], 3));
  point.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
  point.computeVertexNormals();
  for (let i = 0; i < n; i++) {
    w.rod(at(i / n), at((i + 1) / n), 0.008, '#e8e4d8', 3);
    w.add(point, [RED, '#f0c419', CREAM, '#2c6cb8', '#35a04a'][(i + seed) % 5]!, at((i + 0.5) / n), [0.35 * Math.sin(i * 1.7 + seed), turn, 0]);
  }
}

/** A mast with a long flag of two cloths. */
export function buildFlag(w: Workshop, high: number, a: string, b: string): void {
  w.rod([0, 0, 0], [0, high, 0], 0.05, '#d8d8d4', 8);
  w.add(new THREE.SphereGeometry(0.1, 10, 8), '#f0c419', [0, high + 0.06, 0]);
  // one cloth in soft folds, held at the mast
  const cloth = new THREE.PlaneGeometry(1.3, 3.2, 24, 8);
  const p = cloth.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i) + 0.65, p.getY(i)];
    p.setXYZ(i, x * 0.94 + 0.06, y - 0.08 * x, 0.13 * Math.min(1, x * 2) * Math.sin(x * 7.5 + y * 0.5));
  }
  cloth.computeVertexNormals();
  w.add(cloth, (x) => (x < 0.67 ? a : b), [0, high - 1.8, 0]);
}
