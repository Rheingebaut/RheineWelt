// The edge of the canal: a stone kerb at the water, and at the top of the bank a railing of pipes with a ball on every post.
import type { BoxCollision } from '../../core/types';
import type { Form } from '../boulevard/form';
import { paint } from '../boulevard/look';
import type { V } from '../riverside/shape';
import { crest, edge, pieces, STREET, type Side, type XZ } from './plan';

export type HeightAt = (x: number, z: number) => number;

const STONE = paint('limestone', '#aca595');
/** Short grass behind the kerb, as far as the bank. */
const GREEN = paint('plain', '#59652f');
const PIPE = paint('plain', '#76877c');
/** Metres between two posts, and between two points of the kerb. */
const POST = 2.4;
const STEP = 5;
const HIGH = 1.02;

/** Points of a side from z to z, both ends among them. */
function along(from: number, to: number, step: number): number[] {
  const n = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

/** A kerb along points whose land lies on their right; `y` = the water, `over` = metres from the line out into the water. */
function kerb(f: Form, line: readonly XZ[], y: (p: XZ) => number, over = 0.95): void {
  const at = line.map((p, i) => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n: XZ = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    return { p, n, y: y(p) };
  });
  let long = 0;
  for (let i = 0; i + 1 < at.length; i++) {
    const [a, b] = [at[i]!, at[i + 1]!];
    const v = (o: typeof a, out: number, up: number): V => [o.p[0] + o.n[0] * out, o.y + up, o.p[1] + o.n[1] * out];
    const next = long + Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
    // face, bevel, top
    for (const [o0, u0, o1, u1] of [[-over, -0.6, -over, 0.2], [-over, 0.2, 0.07 - over, 0.27], [0.07 - over, 0.27, 0.53 - over, 0.29], [0.53 - over, 0.28, 0.6, 0.3]] as const) {
      f.quad(v(a, o0, u0), v(b, o0, u0), v(b, o1, u1), v(a, o1, u1), o1 === 0.6 ? GREEN : STONE, 0, [long / 2.4, u0 + o0, next / 2.4, u1 + o1]);
    }
    long = next;
  }
}

/** Kerb and railing of a stretch of the canal. Returns what of it is solid. */
export function buildBanks(f: Form, z0: number, z1: number, ground: HeightAt): BoxCollision[] {
  const solids: BoxCollision[] = [];
  const water = (x: number, z: number, side: Side): number => ground(x + (side === 'east' ? -3 : 3), z);
  for (const side of ['east', 'west'] as const) {
    for (const [from, to] of pieces(side)) {
      if (from < z0 || from >= z1) continue;
      const line = along(from, to, STEP).map((z): XZ => [edge(side, z), z]);
      kerb(f, side === 'east' ? line.reverse() : line, (p) => water(p[0], p[1], side), side === 'east' ? 0.5 : 0.95);
      let last: V | null = null;
      for (const z of along(from, to, POST)) {
        const x = crest(side, z);
        const y = ground(x, z);
        const at: V = [x, y, z];
        f.rod([x, y - 0.25, z], [x, y + HIGH, z], 0.032, PIPE, 5);
        f.ball(x, y + HIGH + 0.05, z, 0.075, PIPE, 0, [1, 1, 1], 6);
        if (last) {
          for (const up of [HIGH - 0.06, 0.5]) f.rod([last[0], last[1] + up, last[2]], [x, y + up, z], 0.024, PIPE, 4);
          const long = Math.hypot(x - last[0], z - last[2]);
          solids.push({ x: (x + last[0]) / 2, z: (z + last[2]) / 2, y0: Math.min(y, last[1]) - 0.2, y1: Math.max(y, last[1]) + HIGH, hx: 0.05, hz: long / 2, rotation: Math.atan2(x - last[0], z - last[2]) });
        }
        last = at;
      }
    }
  }
  const [x, z] = STREET.southWater;
  if (z >= z0 && z < z1) kerb(f, [...STREET.south], (p) => ground(x, Math.min(p[1], z)));
  return solids;
}
