// The S-Bahn as it ran on the S 6 in 2005: red coaches with light grey doors, a cab at one end and an electric
// engine at the other. Measures and sources: regions/de-0211-duesseldorf/docs/trains-2005.md.
import { DARK, GLASS, LAMP, Maker, panes, stations, upright, within, type Look, type Section, type Shape, type Station } from './maker';
import { LENGTH } from './parts';

const RED = '#c4161c';
const LIGHT = '#c3c6c6';
const GREY = '#50565b';
const ROOF = '#8b9092';
const RIB = '#7c8183';
const FRAME = '#aeb3b5';
const WHITE = '#dcdedd';
/** The panes have a thin coat of gold against the sun. */
const GOLD: Look = { colour: '#272219', surface: 'glass' };
const HIGH: Look = { colour: '#ffffff', surface: 'high' };
/** Seats as seen through the windows: own choice, not after a photograph. */
const CLOTH = ['#2a3a56', '#35486b'] as const;

const X = 1.435;
/** Sill and upper edge of the glass, and the bar of the part that tilts. */
const [SILL, BAR, TOP] = [1.92, 2.5, 2.84];
const COACH: Section = [[1.3, 0.62], [1.4, 0.8], [1.425, 1.06], [X, 1.36], [X, 1.86], [X, SILL], [X, BAR], [X, BAR + 0.05], [1.432, TOP], [1.43, 2.9], [1.425, 3.06], [1.415, 3.2], [1.37, 3.38], [1.25, 3.56], [1.03, 3.7], [0.72, 3.8], [0.38, 3.86], [0, 3.88]];
const DOOR = 0.9;
const DOORS = [-7.6, 0, 7.6];

/** Height of the roof at a distance from its middle. */
function roofAt(section: Section, x: number): number {
  const i = section.findIndex(([w], k) => k > section.length / 2 && w <= x);
  const [[xa, ya], [xb, yb]] = [section[i - 1]!, section[i]!];
  return ya + ((yb - ya) * (xa - x)) / (xa - xb || 1);
}

function coach(cab: boolean, far = false): Shape {
  const m = new Maker(far);
  const half = LENGTH[cab ? 'control' : 'coach'] / 2 - 0.3;
  const nose: Station[] = cab ? [{ z: -half, wide: 0.9, lean: 0.33 }, { z: -half + 0.22, wide: 0.975, lean: 0.29 }, { z: -half + 0.6, wide: 1, lean: 0.17 }, upright(-half + 1.05)] : [upright(-half)];
  const start = nose[nose.length - 1]!.z;
  const from = cab ? start + 1.6 : -half; // behind the driver's window and his door
  const edges = [from, ...DOORS.flatMap((d) => [d - DOOR, d + DOOR]), half];
  const windows: [number, number][] = [];
  for (let i = 0; i < edges.length; i += 2) windows.push(...(cab && !i ? [[from, edges[1]! - 0.2] as [number, number]] : panes(edges[i]! + 0.18, edges[i + 1]! - 0.18, 1.75, 0.42)));
  const glazed = windows.map(([a, b]): [number, number] => [a + 0.05, b - 0.05]);
  const driver: [number, number] = [start + 0.08, start + 0.72];
  const leaves = DOORS.flatMap((d) => [[d - 0.62, d - 0.24], [d + 0.24, d + 0.62]] as [number, number][]);
  const cuts = [...windows, ...glazed, ...leaves].flat().concat(DOORS.flatMap((d) => [d - DOOR, d - DOOR + 0.05, d - 0.025, d + 0.025, d + DOOR - 0.05, d + DOOR]), cab ? driver : [], [half]);
  const at = stations(nose, cuts);
  m.skin(COACH, at, 1.72, (y, z) => {
    const door = DOORS.find((d) => Math.abs(z - d) < DOOR);
    if (door !== undefined && y > 1.06 && y < 3.2) {
      if (Math.abs(z - door) < 0.025 || Math.abs(z - door) > DOOR - 0.05 || y > 3.06) return DARK;
      return y > SILL && y < TOP && within(leaves, z) ? GOLD : LIGHT;
    }
    if (y < 1.06) return GREY;
    if (y < 1.36) return LIGHT;
    // the dark mask of the front goes round its corners
    if (cab && z < -half + 0.2 && y > 1.86) return GREY;
    if (cab && within([driver], z) && y > SILL && y < TOP) return GLASS;
    if (y > 1.86 && y < 2.9 && within(windows, z)) return y > SILL && y < TOP && (y < BAR || y > BAR + 0.05) && within(glazed, z) ? GOLD : FRAME;
    if (y > 2.9 && y < 3.06 && z > start) return LIGHT;
    return y < 3.38 ? RED : ROOF;
  });
  for (const side of [-1, 1]) {
    for (const [a, b] of glazed) m.room(side, X, a, b, SILL, TOP, CLOTH);
    for (const [a, b] of leaves) m.room(side, X, a, b, SILL, TOP, null);
    for (const d of DOORS) {
      m.box(side * 1.41, 0.98, d - DOOR + 0.04, side * 1.5, 1.05, d + DOOR - 0.04, '#9a9ea0'); // the step
      for (const k of [-0.09, 0.09]) m.box(side * X, 1.7, d + k - 0.03, side * (X + 0.012), 1.79, d + k + 0.03, '#2f7a3c'); // the buttons
      m.label(side, X, 2.62, d + side * (DOOR + 0.12), 0.18, 0.26, 'number', WHITE);
    }
    // line and destination in the upper part of a window beside the middle door
    const [a, b] = glazed.find(([q]) => q > DOOR)!;
    m.board(side, X + 0.004, (a + b) / 2, Math.min(1.1, b - a - 0.06), BAR + 0.08, TOP - 0.04, 'display');
  }
  const wall = (y: number): Look => (y > 3.38 ? ROOF : y < 1.06 ? GREY : y < 1.36 ? LIGHT : RED);
  if (cab) face(m, nose[0]!, [start + 0.82, start + 1.44]);
  else m.cap(COACH, at[0]!, 1.72, 1, wall);
  m.cap(COACH, at[at.length - 1]!, 1.72, -1, wall);
  roof(m, (cab ? start + 0.4 : -half) + 0.1, half - 0.1);
  under(m);
  for (const z of [-8.75, 8.75]) m.bogie(z, 2.5, 0.42, 1.0);
  for (const end of [-1, 1]) {
    buffers(m, end * half, end, 0.29, 0.2);
    if (!(cab && end < 0)) for (const [w, a, b] of [[0.62, 0, 0.32], [0.7, 0.05, 0.13], [0.7, 0.19, 0.27]] as const) m.box(-w, 1.05, end * (half + a), w, 3.25 + (w - 0.62), end * (half + b), w > 0.65 ? '#1f2123' : '#34373a'); // the way through
  }
  return m.shape();
}

/** Ribs along the sheet metal, and flat ventilators. */
function roof(m: Maker, a: number, b: number): void {
  for (const x of [-1.12, -0.84, -0.56, -0.28, 0, 0.28, 0.56, 0.84, 1.12]) {
    const y = roofAt(COACH, Math.abs(x));
    m.box(x - 0.025, y - 0.02, a, x + 0.025, y + 0.022, b, RIB);
  }
  const n = 6;
  for (let i = 0; i < n; i++) {
    const z = a + ((b - a) * (i + 0.5)) / n;
    for (const x of i % 2 ? [-0.42, 0.42] : [0]) m.block([[x - 0.26, z - 0.45], [x + 0.26, z - 0.45], [x + 0.26, z + 0.45], [x - 0.26, z + 0.45]], 3.78, 3.97, '#6d7274', 0.08);
  }
}

/** Boxes, a tank for air and pipes between the bogies. */
function under(m: Maker): void {
  const dark = '#2f3234';
  for (const side of [-1, 1]) {
    m.box(side * 0.55, 0.36, -5.6, side * 1.24, 0.86, -3.1, '#3c4043');
    m.box(side * 0.6, 0.42, -2.7, side * 1.24, 0.86, -1.5, dark);
    m.box(side * 0.5, 0.34, 2.6, side * 1.24, 0.86, 5.4, '#3c4043');
    m.box(side * 1.19, 0.72, -6.2, side * 1.27, 0.8, 6.2, dark);
  }
  m.drum(0.85, 0.6, 0.7, 0.2, 2.2, 'z', dark, dark, 10);
  m.drum(-0.85, 0.6, 0.7, 0.2, 2.2, 'z', dark, dark, 10);
}

/** The face of the cab: two panes in a dark mask, red below, lamps, line and destination above the glass; behind it the driver's own door. */
function face(m: Maker, s: Station, door: readonly [number, number]): void {
  const waist = 1.72;
  m.cap(COACH, s, waist, 1, (y) => (y < 1.06 ? GREY : y < 1.36 ? LIGHT : y < 1.86 ? RED : GREY));
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [-1.17, -0.03] : [0.03, 1.17];
    m.pane(s, waist, a, b, 2.02, 2.9, DARK, 0.008);
    m.pane(s, waist, a + 0.045, b - 0.045, 2.065, 2.855, GLASS, 0.016);
    m.pane(s, waist, side * 0.75 - 0.2, side * 0.75 + 0.2, 2.72, 2.85, { colour: '#4b565c', surface: 'glass' }, 0.02); // the blind
    const z = (y: number): number => s.z + s.lean * (y - waist) - 0.05;
    m.bar([side * 0.72, 1.98, z(1.98)], [side * 0.3, 2.62, z(2.62)], 0.03, DARK);
    m.drum(side * 0.86, 1.58, s.z - 0.02, 0.135, 0.09, 'z', '#b9bdbf', DARK, 16);
    m.drum(side * 0.86, 1.58, s.z - 0.03, 0.1, 0.09, 'z', DARK, LAMP, 16);
    // grips at the front and at his door
    m.bar([side * 0.35, 1.9, s.z - 0.05], [side * 0.75, 1.9, s.z - 0.05], 0.025, '#b9bdbf');
    for (const q of door) m.bar([side * (X + 0.035), 1.25, q], [side * (X + 0.035), 2.55, q], 0.03, '#d3d6d6');
    for (const q of [door[0] + 0.06, door[1] - 0.06]) m.box(side * X, 1.12, q - 0.006, side * (X + 0.004), 2.95, q + 0.006, '#7d0f13');
    m.box(side * X, 1.85, door[0] + 0.12, side * (X + 0.03), 1.95, door[0] + 0.18, '#d3d6d6');
  }
  m.pane(s, waist, -0.68, 0.68, 3.02, 3.3, '#2a2d30', 0.008);
  m.sign(s, waist, 0.62, 3.06, 3.26, 'display', 0.02);
  const top = s.z + s.lean * (3.5 - waist);
  m.drum(0, 3.5, top - 0.02, 0.13, 0.16, 'z', '#b9bdbf', HIGH, 16);
  front(m, s.z, 0.95);
}

/** What hangs under a front: hook, hoses, rail guard. */
function front(m: Maker, z: number, y: number): void {
  m.box(-0.09, y, z - 0.24, 0.09, y + 0.16, z, DARK);
  m.bar([0, y + 0.02, z - 0.2], [0, y - 0.42, z - 0.16], 0.07, DARK);
  for (const x of [-0.52, -0.36, 0.36, 0.52]) {
    m.bar([x, y + 0.02, z - 0.04], [x * 0.94, y - 0.3, z - 0.18], 0.045, DARK);
    m.bar([x * 0.94, y - 0.3, z - 0.18], [x * 0.7, y - 0.14, z - 0.12], 0.045, DARK);
  }
  m.block([[-1.12, z + 0.12], [0, z - 0.02], [1.12, z + 0.12], [1.12, z + 0.3], [-1.12, z + 0.3]], 0.18, 0.55, '#3a3e41', 0.02);
}

/** `out` = metres they stand out before the body. */
function buffers(m: Maker, z: number, end: number, out: number, r: number): void {
  for (const x of [-0.87, 0.87]) {
    m.drum(x, 1.05, z + (end * out) / 2, 0.1, out, 'z', DARK, DARK, 10);
    m.box(x - r * 1.35, 1.05 - r * 0.9, z + end * (out - 0.045), x + r * 1.35, 1.05 + r * 0.9, z + end * out, '#2d3032');
  }
}

const LX = 1.48;
const LOCO: Section = [[1.3, 0.7], [1.42, 0.92], [1.47, 1.04], [LX, 1.6], [LX, 2.45], [LX, 2.5], [LX, 3.08], [1.47, 3.2], [1.39, 3.4], [1.03, 3.76], [0.9, 3.82], [0, 3.88]];

function loco(far = false): Shape {
  const m = new Maker(far);
  const half = 7.67;
  const waist = 2.35;
  const ends: Station[] = [{ z: -half, wide: 0.92, lean: 0.14 }, { z: -half + 0.16, wide: 0.98, lean: 0.12 }, upright(-half + 0.55)];
  const windows: [number, number][] = [[-half + 0.9, -half + 1.4], [half - 1.4, half - 0.9]];
  const grids = panes(-5.4, 5.4, 1.8, 0.14);
  const at: Station[] = [...ends, ...stations([upright(-half + 0.55)], [...windows, ...grids].flat()).slice(1), ...ends.map((e) => ({ ...e, z: -e.z, lean: -e.lean })).reverse()];
  m.skin(LOCO, at, waist, (y, z) => {
    if (y < 1.6) return GREY;
    if (y > 2.5 && y < 3.08 && within(windows, z)) return GLASS;
    if (y > 3.4 && y < 3.76 && Math.abs(z) < 5.47) return within(grids, z) ? '#33373a' : '#6f7477'; // the air for the motors comes in over the slopes
    return y > 3.76 && Math.abs(z) < 6.6 ? '#5f6466' : RED;
  });
  for (const side of [-1, 1]) {
    for (let y = 1.76; y < 3.2; y += 0.155) m.box(side * (LX - 0.03), y, -5.15, side * (LX + 0.022), y + 0.055, 5.15, y > 3 ? '#b8141a' : '#cf2a2c'); // the ribs that make this class
    for (const end of [-1, 1]) {
      const door = [end * (half - 1.62), end * (half - 2.28)] as const;
      for (const q of door) {
        m.bar([side * (LX + 0.045), 1.15, q], [side * (LX + 0.045), 2.75, q], 0.03, '#d3d6d6');
        m.box(side * LX, 1.12, q - end * 0.07 - 0.006, side * (LX + 0.004), 3.1, q - end * 0.07 + 0.006, '#7d0f13');
      }
      for (const y of [0.35, 0.65]) m.box(side * 1.2, y, Math.min(...door) + 0.05, side * 1.42, y + 0.04, Math.max(...door) - 0.05, '#4a4e50');
      m.drum(side * 1.08, 0.72, end * 4.25, 0.1, 0.12, 'x', '#4a4e50');
      for (const dz of [-0.75, 0.75]) m.drum(side * 1.1, 1.0, end * 4.25 + dz, 0.09, 0.2, 'x', '#5b6063'); // springs
    }
    m.box(side * 0.5, 0.35, -1.9, side * 1.28, 0.95, 1.9, '#3c4043');
  }
  for (const end of [-1, 1] as const) {
    const s = end < 0 ? at[0]! : at[at.length - 1]!;
    m.cap(LOCO, s, waist, end < 0 ? 1 : -1, (y) => (y < 1.6 ? GREY : RED));
    m.bogie(end * 4.25, 3.3, 0.61, 1.08);
    buffers(m, end * half, end, 0.63, 0.22);
    for (const x of [-0.5, 0.5]) for (const dz of [-0.4, 0.4]) m.drum(x, 4, end * 4.7 + dz, 0.07, 0.3, 'z', '#5a3d32', '#5a3d32', 8);
  }
  const s = at[0]!;
  m.pane(s, waist, -1.21, 1.21, 2.42, 3.16, '#b9bdbf', 0.008);
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [-1.165, -0.035] : [0.035, 1.165];
    m.pane(s, waist, a, b, 2.465, 3.115, GLASS, 0.016);
    m.bar([side * 1.0, 2.44, s.z - 0.04], [side * 0.92, 2.9, s.z + 0.03], 0.03, DARK);
    m.pane(s, waist, side < 0 ? -1.15 : 0.26, side < 0 ? -0.26 : 1.15, 1.98, 2.2, WHITE, 0.006);
    m.drum(side * 0.98, 1.78, s.z - 0.02, 0.13, 0.08, 'z', '#b9bdbf', DARK, 16);
    m.drum(side * 0.98, 1.78, s.z - 0.03, 0.095, 0.08, 'z', DARK, LAMP, 16);
    m.drum(side * 0.68, 1.78, s.z - 0.02, 0.12, 0.06, 'z', DARK, '#3a0d0e', 16);
  }
  m.drum(0, 2.32, s.z - 0.02, 0.085, 0.08, 'z', '#b9bdbf', HIGH, 16);
  m.plate(0, 1.78, s.z, 0.84, 0.131, 'number', '#e6e7e6');
  // line and destination stand behind the glass before the second man
  m.pane(s, waist, -0.95, -0.15, 2.5, 2.632, { colour: '#ffffff', surface: 'display' }, 0.022);
  m.bar([-1.12, 1.52, s.z - 0.09], [1.12, 1.52, s.z - 0.09], 0.035, '#c9cccc');
  front(m, s.z, 0.98);
  // the roof: one collector up, one down, a rail between them on insulators, the main switch
  m.box(-0.7, 3.8, -2.9, 0.7, 3.98, 2.9, '#74797b');
  for (const z of [-2, -0.6, 0.8, 2.2]) m.box(-0.5, 3.98, z - 0.35, 0.5, 4.04, z + 0.35, '#54585a');
  m.bar([0.62, 4.22, -4.3], [0.62, 4.22, 4.3], 0.035, '#8a5a3a');
  for (const z of [-3.4, -1.2, 1.2, 3.4]) m.bar([0.62, 3.86, z], [0.62, 4.2, z], 0.09, '#5a3d32');
  m.block([[-0.45, 2.9], [0.1, 2.9], [0.1, 3.7], [-0.45, 3.7]], 3.84, 4.12, '#54585a', 0.04);
  m.collector(4.08, 4.7, 5.45);
  m.collector(4.08, -4.7, 4.42);
  return m.shape();
}

export const sbahnShapes = { loco, coach: (far?: boolean) => coach(false, far), control: (far?: boolean) => coach(true, far) };
