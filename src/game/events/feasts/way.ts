// The way of a procession: a line through the streets, asked by metres from its start. Pure.
export interface Spot {
  x: number;
  z: number;
  /** Radians, 0 = −z, positive to the left. */
  heading: number;
}

/** An outline `half` metres either side of a stretch of the way, [x, z, x, z, …]: what is closed to traffic for it. */
export function corridor(way: Way, from: number, to: number, half: number, step = 12): number[] {
  const n = Math.max(1, Math.ceil((to - from) / step));
  const [left, right]: [number[], number[]] = [[], []];
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / n;
    const [a, b] = [way.spot(s, -half), way.spot(s, half)];
    left.push(a.x, a.z);
    right.unshift(b.x, b.z);
  }
  return [...left, ...right];
}

export class Way {
  readonly length: number;
  private at: number[] = [0];

  /** x, z in turn. */
  constructor(private p: readonly number[]) {
    for (let i = 2; i < p.length; i += 2) this.at.push(this.at[i / 2 - 1]! + Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!));
    this.length = this.at[this.at.length - 1]!;
  }

  point(s: number): { x: number; z: number } {
    const { p, at } = this;
    let [lo, hi] = [0, at.length - 2];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (at[mid]! <= s) lo = mid;
      else hi = mid - 1;
    }
    // before the start and after the end it goes straight on
    const t = (s - at[lo]!) / Math.max(1e-6, at[lo + 1]! - at[lo]!);
    return { x: p[lo * 2]! + (p[lo * 2 + 2]! - p[lo * 2]!) * t, z: p[lo * 2 + 1]! + (p[lo * 2 + 3]! - p[lo * 2 + 1]!) * t };
  }

  /** `side` metres to the right of the line. The heading turns over a few metres, corners are cut round. */
  spot(s: number, side = 0, soft = 2.2): Spot {
    const [a, b] = [this.point(s - soft), this.point(s + soft)];
    const m = this.point(s);
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [ux, uz] = [(b.x - a.x) / d, (b.z - a.z) / d];
    const [x, z] = [(a.x + b.x + 2 * m.x) / 4, (a.z + b.z + 2 * m.z) / 4];
    return { x: x - uz * side, z: z + ux * side, heading: Math.atan2(-ux, -uz) };
  }

  /** Metres from the start of the place on the way nearest to a point, looked for round `about` when that is given. */
  nearest(x: number, z: number, about?: number, reach = 40): { s: number; off: number } {
    let best = { s: 0, off: Infinity };
    const { p, at } = this;
    for (let i = 0; i + 1 < at.length; i++) {
      if (about !== undefined && (at[i + 1]! < about - reach || at[i]! > about + reach)) continue;
      const [ax, az, dx, dz] = [p[i * 2]!, p[i * 2 + 1]!, p[i * 2 + 2]! - p[i * 2]!, p[i * 2 + 3]! - p[i * 2 + 1]!];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
      const off = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (off < best.off) best = { s: at[i]! + t * (at[i + 1]! - at[i]!), off };
    }
    return best;
  }
}
