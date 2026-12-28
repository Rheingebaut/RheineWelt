// A grooved rail, level with the paving it lies in: running head, groove, guard lip, and the joint that seals it on both sides.
import { divided, keyOf, mitres, type Sided } from './lines';
import { Mesh, type P2, type Steps, type Surface } from './mesh';

/** Across the rail, metres from the outer side of its head towards the middle of the track. */
export const GROOVED = { from: -0.032, head: 0.056, groove: 0.095, lip: 0.113, to: 0.14 } as const;
/** From the middle of the track to the outer side of the head: half the gauge and the head. */
const HEAD_OUT = 1.435 / 2 + GROOVED.head;
/** Metres across, height over the paving, normal across, normal up. */
const SHAPE: readonly (readonly [number, number, number, number])[] = [
  [GROOVED.from, 0.004, 0, 1], [0, 0.006, -0.1, 1], [0.007, 0.0135, -0.5, 0.85], [0.028, 0.015, 0, 1], [0.049, 0.0135, 0.35, 0.93],
  [GROOVED.head, 0.009, 0, 1], [GROOVED.groove, 0.009, 0, 1], [0.104, 0.0125, 0, 1], [GROOVED.lip, 0.006, 0.5, 0.85], [GROOVED.to, 0.004, 0, 1],
];

/** What the rail lies in at a point: its height, and whether it is soil with grass instead of paving. */
export interface Lay {
  y: number;
  soil: boolean;
}

/** Shorter pieces where the paving bulges between two corners of the rail, or it would cover it. */
function* fitted(rails: readonly (Sided & { half: number })[], lay: (x: number, z: number) => Lay): Generator<Sided & { half: number }> {
  for (const r of rails) {
    const y = [0, 0.25, 0.5, 0.75, 1].map((f) => lay(r.e.a[0] + (r.e.b[0] - r.e.a[0]) * f + r.e.nx * r.half, r.e.a[1] + (r.e.b[1] - r.e.a[1]) * f + r.e.nz * r.half).y);
    if (y.every((v, i) => Math.abs(v - y[0]! - ((y[4]! - y[0]!) * i) / 4) < 0.004)) yield r;
    else for (const e of divided([r.e], () => (r.e.sb - r.e.sa) / 4)) yield { ...r, e };
  }
}

/** `half` = from the edge that was read to the middle of the baked rail. */
export function* grooved(rails: readonly (Sided & { half: number })[], lay: (x: number, z: number) => Lay, out: Surface[]): Steps<void> {
  const m = new Mesh();
  const mitre = mitres(rails.map((r) => r.e));
  const rings = new Map<string, number[]>();
  // where two tracks cross or part, the later one lies a hair higher: the two never fight for a pixel
  const rank = new Map<unknown, number>();
  let n = 0;
  for (const { e, side, line, half } of fitted(rails, lay)) {
    if (++n % 150 === 0) yield;
    if (!rank.has(line)) rank.set(line, (rank.size % 3) * 0.0012);
    const lift = rank.get(line)!;
    const ring = (p: P2, s: number): number[] => {
      const key = `${keyOf(p)} ${s.toFixed(2)} ${side}`;
      const had = rings.get(key);
      if (had) return had;
      const [nx, nz] = mitre(p, e);
      const [x, z] = [p[0] + nx * half, p[1] + nz * half];
      // away from the middle of the track and towards it: the head is outside
      const [ix, iz] = [nx * side, nz * side];
      const [a, b] = [lay(x - ix * 0.05, z - iz * 0.05), lay(x + ix * 0.1, z + iz * 0.1)];
      const [ya, yb] = [Math.max(a.y, b.y - 0.02), Math.max(b.y, a.y - 0.02)];
      const made = SHAPE.map(([t, up, nt, ny]) => {
        const d = 0.7525 - HEAD_OUT + t;
        const f = (t - GROOVED.from) / (GROOVED.to - GROOVED.from);
        return m.corner(x + ix * d, ya + (yb - ya) * f + up + lift, z + iz * d, ix * nt, ny, iz * nt, t, s, a.soil ? 1 : 0, 1);
      });
      rings.set(key, made);
      return made;
    };
    const [a, b] = [ring(e.a, e.sa), ring(e.b, e.sb)];
    for (let k = 0; k + 1 < a.length; k++) m.quad(a[k]!, b[k]!, a[k + 1]!, b[k + 1]!);
  }
  m.to(out, 'track_groove');
}
