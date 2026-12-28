// An old harbour crane that was left standing on its rails: a portal of riveted steel, a house that turns, a lattice jib over the water.
import { P, plain, wood } from './build';
import type { Bank } from './bank';
import { CRANE } from './plan';
import type { Shape, V } from './shape';

export function crane(m: Shape, b: Bank, s: number): void {
  const free = m.warp;
  const [c, foot] = [CRANE.at(b, s), b.data.foot];
  m.warp = ([x, y, z]) => free([s + x, foot + y, c + z]);
  const steel = plain('#4f6660');
  const dark = plain('#2b2f30');
  const { long: L, wide: W, high: H } = CRANE;
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (const [i, j] of legs) {
    m.block(i * L - 0.17, i * L + 0.17, j * W - 0.17, j * W + 0.17, [0.35, 0.35], [H, H], steel, '');
    // two wheels in their box
    m.block(i * L - 0.5, i * L + 0.5, j * W - 0.14, j * W + 0.14, [0.12, 0.12], [0.42, 0.42], dark, '');
  }
  legs.forEach(([i, j], k) => {
    const [p, q] = legs[(k + 1) % 4]!;
    m.rod([i * L, 0.6, j * W], [p * L, H - 0.3, q * W], 0.05, steel, 4);
    m.rod([p * L, 0.6, q * W], [i * L, H - 0.3, j * W], 0.05, steel, 4);
  });
  m.block(-L - 0.3, L + 0.3, -W - 0.3, W + 0.3, [H, H], [H + 0.3, H + 0.3], steel, '');
  m.turned(0, 0, [[1.1, H + 0.3], [1.1, H + 0.55]], 14, dark);
  // the house, with a window to the river and a roof of sheet
  const y = H + 0.55;
  m.block(-1.5, 1.5, -1.9, 1.5, [y, y], [y + 2.2, y + 2.2], wood('#6d5a44'), '');
  m.block(-1.65, 1.65, -2.05, 1.65, [y + 2.2, y + 2.2], [y + 2.34, y + 2.34], dark, '');
  m.quad([-1, y + 0.95, 1.52], [1, y + 0.95, 1.52], [1, y + 1.85, 1.52], [-1, y + 1.85, 1.52], plain('#29353a'), 0.2);
  m.block(-1.3, 1.3, -2.6, -1.9, [y + 0.1, y + 0.1], [y + 1.3, y + 1.3], P.plain, '');
  // the jib: four chords that meet at its head, with a zigzag between
  const tip: V = [0, y + 9.4, 9.5];
  const chord = (i: number, j: number, t: number): V => {
    const a: V = [i * 0.7, y + 0.6 + (j ? 1.1 : 0), 1.6];
    const e: V = [i * 0.14, tip[1] + (j ? 0.2 : -0.1), tip[2]];
    return [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t, a[2] + (e[2] - a[2]) * t];
  };
  const N = 9;
  for (const i of [-1, 1]) for (const j of [0, 1]) {
    m.rod(chord(i, j, 0), chord(i, j, 1), 0.05, steel, 4);
    for (let k = 0; k < N; k++) m.rod(chord(i, j, k / N), chord(j ? -i : i, j ? 1 : 1, (k + 1) / N), 0.025, steel, 3);
  }
  // hoisting rope with its hook, and the stay to the back of the house
  m.rod(tip, [0, 3.2, tip[2]], 0.018, dark, 3);
  m.turned(0, tip[2], [[0, 2.75], [0.14, 2.85], [0.16, 3.1], [0.05, 3.25]], 7, plain('#a8842c'));
  m.rod(tip, [0, y + 3.4, -1.4], 0.025, dark, 3);
  for (const i of [-0.9, 0.9]) m.rod([i, y + 2.3, -1.2], [0, y + 3.4, -1.4], 0.05, steel, 4);
  m.warp = free;
}
