// What one sees through the windows of a bus in the street: floor, ceiling with its lamps, seats, poles, the driver's place.
// Plain boxes with their shading in the colours, drawn unlit in one piece (view.ts gives the light: a little by day, lamps by
// night). Seats stand where the ones of the bus one drives do (`inside` in src/vehicles/models/bus.ts).
import * as THREE from 'three';
import type { Section } from '../../vehicles/models/bus';
import { Maker, type Look, type P3 } from './maker';

const own = (colour: string): Look => ({ colour, surface: 'inside' });
const [FLOOR, WALL, CEILING, SHELL, CLOTH, POLE, BLACK] = ['#33363a', '#8f9290', '#c4c4bd', '#5d6267', '#1c3f86', '#e0a01a', '#101113'].map(own) as [Look, Look, Look, Look, Look, Look, Look];
const TUBE = '#ffffff';
/** Height of the floor, and of the lower edge of the windows. */
const [LOW, SILL] = [0.4, 1.24];

/** Feet of somebody who sits, in the frame of the body. */
export interface BusSeat { x: number; y: number; z: number }

/** The seats, two and two beside the aisle; higher over the wheels, none at a door. */
export function seatsIn(o: Section): BusSeat[] {
  const out: BusSeat[] = [];
  for (let z = o.front === 'cab' ? o.z0 + 2.15 : o.z0 + 0.55; z < (o.rear === 'tail' ? o.z1 - 0.32 : o.z1) - 0.45; z += 0.8) for (const side of [-1, 1]) {
    if (side > 0 && o.doors.some((d) => Math.abs(z - d) < 1)) continue;
    const y = o.axles.some((q) => Math.abs(q - z) < o.radius + 0.35) ? 0.56 : 0.38;
    for (const x of [0.98, 0.54]) out.push({ x: side * x, y, z: z - 0.02 });
  }
  return out;
}
/** Where the driver sits, null in a body without a front. */
export const driverIn = (o: Section): BusSeat | null => (o.front === 'cab' ? { x: -0.68, y: 0.44, z: o.z0 + 1.27 } : null);

export function roomOf(o: Section): THREE.BufferGeometry {
  const m = new Maker();
  const cab = o.front === 'cab';
  const [a, b] = [cab ? o.z0 + 0.35 : o.z0, o.rear === 'tail' ? o.z1 - 0.3 : o.z1];
  m.box(-1.2, LOW - 0.04, a, 1.2, LOW, b, FLOOR);
  m.box(-1.02, 2.76, a + (cab ? 0.3 : 0), 1.02, 2.79, b, CEILING);
  for (const s of [-1, 1]) {
    const flat = (x0: number, x1: number): [number, number] => [Math.min(s * x0, s * x1), Math.max(s * x0, s * x1)];
    const [w0, w1] = flat(1.19, 1.215);
    // lining under the windows, open at the doors, and the panels over them
    let from = cab ? o.z0 + 1.42 : a;
    for (const d of [...(s > 0 ? o.doors : []), b + 0.7]) {
      if (d - 0.7 > from) m.box(w0, LOW, from, w1, SILL, d - 0.7, WALL);
      from = Math.max(from, d + 0.7);
    }
    const [p0, p1] = flat(1.0, 1.2);
    m.box(p0, 2.46, a + (cab ? 0.3 : 0), p1, 2.78, b, CEILING);
    const [t0, t1] = flat(0.54, 0.7);
    for (let z = a + 0.7; z + 1.2 < b; z += 1.5) m.box(t0, 2.735, z, t1, 2.762, z + 1.2, own(TUBE));
    m.bar([s * 0.55, 2.42, a + (cab ? 1.5 : 0.2)], [s * 0.55, 2.42, b - 0.4], 0.032, POLE);
  }
  for (const d of o.doors) for (const z of [d - 0.74, d + 0.74]) if (!cab || z > o.z0 + 0.9) m.bar([0.86, LOW, z], [0.86, 2.74, z], 0.036, POLE);
  for (const z of o.axles) for (const s of [-1, 1]) m.box(Math.min(s * 0.6, s * 1.2), LOW, z - o.radius - 0.14, Math.max(s * 0.6, s * 1.2), o.radius * 2 + 0.12, z + o.radius + 0.14, WALL);
  seatsIn(o).forEach(({ x, y, z }, i) => {
    const seat = y + 0.42;
    m.box(x - 0.21, seat - 0.03, z - 0.2, x + 0.21, seat + 0.07, z + 0.2, CLOTH);
    m.box(x - 0.2, seat + 0.05, z + 0.17, x + 0.2, seat + 0.66, z + 0.23, CLOTH);
    m.box(x - 0.215, seat - 0.05, z + 0.23, x + 0.215, seat + 0.7, z + 0.27, SHELL);
    m.bar([x - 0.17, seat + 0.74, z + 0.28], [x + 0.17, seat + 0.74, z + 0.28], 0.028, POLE);
    if (Math.abs(x) < 0.6 && i % 8 < 4) m.bar([Math.sign(x) * 0.34, LOW, z + 0.28], [Math.sign(x) * 0.34, 2.74, z + 0.28], 0.032, POLE);
  });
  if (cab) {
    m.box(-1.08, LOW, o.z0 + 0.3, 1.08, 1.02, o.z0 + 0.68, BLACK);
    m.box(-1.0, 1.02, o.z0 + 0.36, -0.36, 1.18, o.z0 + 0.62, BLACK);
    const [wheel, n] = [[-0.68, 1.3, o.z0 + 0.86] as P3, 12];
    const rim = (i: number): P3 => [wheel[0] + Math.cos((i / n) * 6.2832) * 0.22, wheel[1] - Math.sin((i / n) * 6.2832) * 0.1, wheel[2] + Math.sin((i / n) * 6.2832) * 0.19];
    for (let i = 0; i < n; i++) m.bar(rim(i), rim(i + 1), 0.03, BLACK);
    m.box(-0.94, 0.78, o.z0 + 1.08, -0.42, 0.9, o.z0 + 1.52, BLACK);
    m.box(-0.93, 0.9, o.z0 + 1.5, -0.43, 1.75, o.z0 + 1.6, BLACK);
    m.box(-1.18, LOW, o.z0 + 1.84, -0.2, 1.5, o.z0 + 1.88, WALL);
  }
  if (o.rear === 'tail') m.box(-1.15, LOW, b - 0.06, 1.15, 1.42, b - 0.02, WALL);
  const g = m.shape().inside!;
  g.deleteAttribute('uv');
  // the light comes from the ceiling and the windows: undersides and what is near the floor are darker
  const [p, n, c] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('color')];
  const tube = new THREE.Color(TUBE);
  for (let i = 0; i < p.count; i++) {
    const up = n.getY(i);
    const light = c.getX(i) === tube.r ? 3 : (up > 0.5 ? 1 : up < -0.5 ? 0.62 : 0.72 + 0.12 * Math.abs(n.getZ(i))) * (0.5 + 0.5 * Math.min(1, Math.max(0, (p.getY(i) - LOW) / 1.6)));
    // the back of the lining shows in the wheel arches, where no lamp of the bus shines
    if (Math.abs(p.getX(i)) > 1.18 && n.getX(i) * p.getX(i) > 0.5) { c.setXYZ(i, 0.004, 0.004, 0.004); continue; }
    c.setXYZ(i, c.getX(i) * light, c.getY(i) * light, c.getZ(i) * light);
  }
  return g;
}
