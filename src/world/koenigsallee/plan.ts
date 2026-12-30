// The avenue itself (switch `koenigsallee`, docs/dev/koenigsallee.md): where the moat ends, where its banks have their crest,
// what stands across it and what is paved. Numbers in the region's content/koenigsallee/. Pure, no three.js; the picture
// worker reads it too.
import street from '@region/content/koenigsallee/street.json';

export type XZ = readonly [number, number];
export type Side = 'east' | 'west';
export const STREET = street as unknown as {
  east: XZ[]; west: XZ[]; south: XZ[]; plaza: XZ[];
  crest: Record<Side, number>;
  trees: { reach: number; z: XZ; crown: number };
  breaks: Record<Side, XZ[]>;
  gone: number[][];
  foot: { a: XZ; b: XZ; half: number; deck: number; water: number; over: number };
  road: { a: XZ; b: XZ; north: number; south: number; seam: number; deck: number; water: number; arch: number; columns: number };
};

/** Tiles of the avenue's moat. */
export const TILES: readonly string[] = ['-13_-17', '-13_-16'];

/** The water's edge of a side at `z`; past its ends as at the end. */
export function edge(side: Side, z: number): number {
  const line = STREET[side];
  for (let i = 0; i + 1 < line.length; i++) {
    const [[ax, az], [bx, bz]] = [line[i]!, line[i + 1]!];
    if (z <= bz) return ax + ((bx - ax) * Math.max(0, z - az)) / (bz - az);
  }
  return line[line.length - 1]![0];
}
/** Where the bank reaches the height of the street. */
export const crest = (side: Side, z: number): number => edge(side, z) + (side === 'east' ? 1 : -1) * STREET.crest[side];

/** Pieces of a side between the bridges: from z to z. */
export function pieces(side: Side): XZ[] {
  const line = STREET[side];
  const out: XZ[] = [];
  let from = line[0]![1];
  for (const [a, b] of STREET.breaks[side]) {
    if (a > from) out.push([from, a]);
    from = Math.max(from, b);
  }
  const end = line[line.length - 1]![1];
  if (end > from) out.push([from, end]);
  return out;
}

export function insidePlaza(x: number, z: number): boolean {
  let is = false;
  const p = STREET.plaza;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [[ax, az], [bx, bz]] = [p[i]!, p[j]!];
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) is = !is;
  }
  return is;
}

/** Metres from the crest to the far kerb of the parked cars. */
const WIDE: Record<Side, number> = { east: 15.5, west: 12.5 };
/** Is the ground paved there, if the picture from the air has it as grown? */
export function paved(x: number, z: number): boolean {
  if (z < -8229 || z > -7616) return false;
  if (z > -7634) return insidePlaza(x, z);
  const [e, w] = [x - crest('east', z), crest('west', z) - x];
  // at the southern end the bank goes round the water
  if (z > -7646) return e > 4 && e < WIDE.east;
  return (e > 0 && e < WIDE.east) || (w > 0 && w < WIDE.west);
}

/** The promenade on the street's own meshes, which lie over the ground plan: four-sided pieces, their first side along the crest. */
export function promenade(): XZ[][] {
  // the pavement before the square at the southern end
  const out: XZ[][] = [[[-6131, -7623], [-6107, -7622], [-6107, -7614.6], [-6131, -7615.7]]];
  for (const side of ['east', 'west'] as const) {
    const s = side === 'east' ? 1 : -1;
    const heights = [-8226, ...STREET[side].map((p) => p[1]).filter((z) => z > -8226 && z < -7646), ...STREET.breaks[side].flat().filter((z) => z > -8226), -7634].sort((a, b) => a - b);
    for (let i = 0; i + 1 < heights.length; i++) {
      const [a, b] = [heights[i]!, heights[i + 1]!];
      const mid = (a + b) / 2;
      if (b - a < 0.5 || Math.abs(mid - ROAD.middle[1]) < 19 || (mid > -8134 && mid < -8109)) continue;
      const at = (z: number, d: number): XZ => [crest(side, z) + s * d, z];
      out.push([at(a, -0.2), at(b, -0.2), at(b, WIDE[side]), at(a, WIDE[side])]);
    }
  }
  return out;
}

/** Does it belong to the avenue between its house fronts? */
export function inAvenue(x: number, z: number): boolean {
  const { reach, z: [z0, z1] } = STREET.trees;
  return z > z0 && z < z1 && x > edge('west', z) - reach && x < edge('east', z) + reach;
}

/** A frame along a line: t from its first end, n to its left when seen from above with north up … z = right-hand side. */
export class Line {
  readonly long: number;
  readonly u: XZ;
  constructor(readonly a: XZ, readonly b: XZ) {
    this.long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.u = [(b[0] - a[0]) / this.long, (b[1] - a[1]) / this.long];
  }
  get middle(): XZ {
    return [(this.a[0] + this.b[0]) / 2, (this.a[1] + this.b[1]) / 2];
  }
  /** `t` metres from the middle along it, `z` to the south of a line that goes east. */
  at(t: number, z: number): XZ {
    const m = this.middle;
    return [m[0] + this.u[0] * t - this.u[1] * z, m[1] + this.u[1] * t + this.u[0] * z];
  }
  get turn(): number {
    return Math.atan2(-this.u[1], this.u[0]);
  }
  ring(t0: number, t1: number, z0: number, z1: number): XZ[] {
    return [this.at(t0, z0), this.at(t1, z0), this.at(t1, z1), this.at(t0, z1)];
  }
}
export const FOOT = new Line(STREET.foot.a, STREET.foot.b);
export const ROAD = new Line(STREET.road.a, STREET.road.b);

/** Floors of ours: the footbridge, and the southern pavement of the road bridge that the map does not have. */
export function slabs(): { ring: XZ[]; y: number }[] {
  const { foot, road } = STREET;
  return [
    { ring: FOOT.ring(-FOOT.long / 2 - foot.over, FOOT.long / 2 + foot.over, -foot.half, foot.half), y: foot.deck },
    { ring: ROAD.ring(-ROAD.long / 2, ROAD.long / 2, road.seam, road.south), y: road.deck },
  ];
}
/** Where decks and railings of the world's bridges go, drawn and solid. */
export function clear(): XZ[][] {
  const { foot, road } = STREET;
  return [
    FOOT.ring(-FOOT.long / 2 - 4.5, FOOT.long / 2 + 8, -foot.half - 0.2, foot.half + 0.2),
    ROAD.ring(-ROAD.long / 2 - 1, ROAD.long / 2 + 1, road.seam, road.south + 0.3),
    // plain lining of the way through the arcades, as far as arcades.ts lines it
    [[-5997, -8249], [-5973, -8242], [-5973, -8231], [-5997, -8240.5]],
  ];
}
/** Kinds of the bridge files that are not drawn under the road bridge: its plain concrete and its thin railing. */
const PLAIN = new Set(['concrete', 'concrete_light', 'soffit', 'steel_rail']);
export const plainGone = (kind: string): XZ[][] => (PLAIN.has(kind) ? [ROAD.ring(-ROAD.long / 2 - 1.5, ROAD.long / 2 + 1.5, STREET.road.north - 1.5, STREET.road.south + 0.5)] : []);
