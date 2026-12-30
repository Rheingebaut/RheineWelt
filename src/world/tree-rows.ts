// Planted rows stand on one line at even distances. The height survey finds the top of a crown, not the foot of a trunk,
// so the trees of an avenue zigzag in the data by a metre or more. This moves each to where its neighbours say it stands. Pure.
import type { TreeRecord } from './layers';

/** Metres: farthest neighbour in a row, how far a tree may move to the side and along, what stays free between it and the carriageway. */
const ROW = { reach: 17, side: 1.6, along: 1.8, clear: 1.3 };
/** Trees of a row that are needed to know its line. */
const LEAST = 4;

type Spot = { x: number; z: number };

/** The rows among the trees, each in order, as numbers of the list. */
export function findRows(trees: readonly Spot[]): number[][] {
  const cells = new Map<string, number[]>();
  const cell = (v: number): number => Math.floor(v / ROW.reach);
  trees.forEach((t, i) => {
    const key = `${cell(t.x)},${cell(t.z)}`;
    cells.get(key)?.push(i) ?? cells.set(key, [i]);
  });
  // of each tree the pair of neighbours that lies most nearly on one line with it, near ones before far ones
  const pair = trees.map((t, i): number[] => {
    const near: { j: number; dx: number; dz: number; d: number }[] = [];
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        for (const j of cells.get(`${cell(t.x) + a},${cell(t.z) + b}`) ?? []) {
          const [dx, dz] = [trees[j]!.x - t.x, trees[j]!.z - t.z];
          const d = Math.hypot(dx, dz);
          if (j !== i && d > 2 && d < ROW.reach) near.push({ j, dx: dx / d, dz: dz / d, d });
        }
    let best = [Infinity, -1, -1];
    for (const p of near)
      for (const q of near) {
        if (q.j <= p.j) continue;
        const bend = 1 + p.dx * q.dx + p.dz * q.dz; // 0 = straight on
        if (bend > 0.12) continue;
        const cost = (p.d + q.d) * (1 + 6 * bend) + 0.5 * Math.abs(p.d - q.d);
        if (cost < best[0]!) best = [cost, p.j, q.j];
      }
    return best[1]! < 0 ? [] : best.slice(1);
  });
  // two trees belong together if one names the other and neither has two others already
  const links = trees.map((): number[] => []);
  const join = (i: number, j: number): void => {
    if (links[i]!.length < 2 && links[j]!.length < 2 && !links[i]!.includes(j)) {
      links[i]!.push(j);
      links[j]!.push(i);
    }
  };
  pair.forEach((p, i) => p.forEach((j) => pair[j]!.includes(i) && join(i, j)));
  pair.forEach((p, i) => p.forEach((j) => pair[j]!.length === 0 && join(i, j))); // the last of a row
  const seen = new Set<number>();
  const rows: number[][] = [];
  const walk = (from: number): void => {
    const row = [from];
    seen.add(from);
    for (let next = links[from]!.find((j) => !seen.has(j)); next !== undefined; next = links[row[row.length - 1]!]!.find((j) => !seen.has(j))) {
      row.push(next);
      seen.add(next);
    }
    if (row.length >= LEAST) rows.push(row);
  };
  links.forEach((l, i) => l.length === 1 && !seen.has(i) && walk(i));
  links.forEach((l, i) => l.length === 2 && !seen.has(i) && walk(i));
  return rows;
}

/** How far a tree lies beside the line of its neighbours (up to three on either side): a gentle curve, so a bent avenue stays bent. */
export function besideLine(row: readonly Spot[], i: number): { side: number; nx: number; nz: number } {
  const from = Math.max(0, Math.min(i - 3, row.length - 7));
  const near = row.slice(from, from + 7);
  const [a, b] = [near[0]!, near[near.length - 1]!];
  const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const [dx, dz] = [(b.x - a.x) / long, (b.z - a.z) / long];
  const at = row[i]!;
  const q = near.map((p) => ({ s: ((p.x - at.x) * dx + (p.z - at.z) * dz) / 20, t: (p.x - at.x) * -dz + (p.z - at.z) * dx }));
  // least squares: t = k0 + k1 s, and with six and more trees + k2 s²
  const n = near.length >= 6 ? 3 : 2;
  const m = Array.from({ length: n }, (_, r) => [...Array.from({ length: n }, (_, c) => q.reduce((v, p) => v + p.s ** (r + c), 0)), q.reduce((v, p) => v + p.t * p.s ** r, 0)]);
  for (let c = 0; c < n; c++)
    for (let r = 0; r < n; r++) {
      if (r === c || Math.abs(m[c]![c]!) < 1e-9) continue;
      const f = m[r]![c]! / m[c]![c]!;
      for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  const k0 = m[0]![n]! / (m[0]![0]! || 1);
  return { side: Number.isFinite(k0) ? k0 : 0, nx: -dz, nz: dx };
}

/** A row was planted with one kind: the one most of its trees are known by, where that is a third of them or more; else none is named. */
function oneKind(row: TreeRecord[]): void {
  const most = <K extends 'species' | 'kind'>(key: K, of: TreeRecord[]): { value: number; n: number } => {
    const count = new Map<number, number>();
    for (const t of of) count.set(t[key], (count.get(t[key]) ?? 0) + 1);
    return [...count].map(([value, n]) => ({ value, n })).reduce((a, b) => (b.n > a.n || (b.n === a.n && b.value < a.value) ? b : a), { value: 0, n: 0 });
  };
  const named = most('species', row.filter((t) => t.species));
  const [species, kind] = [named.n * 3 >= row.length ? named.value : 0, most('kind', row).value];
  for (const t of row) [t.species, t.kind] = [species, kind];
}

/** Moves the trees of planted rows onto their line, at even distances where none is missing. The records are changed in place. */
export function straightenRows(trees: TreeRecord[]): TreeRecord[] {
  const planted = trees.filter((t) => t.flags & 1 && t.h >= 4);
  for (const numbers of findRows(planted)) {
    const row = numbers.map((i) => planted[i]!);
    oneKind(row);
    const spots: Spot[] = row.map(({ x, z }) => ({ x, z }));
    for (let pass = 0; pass < 3; pass++) {
      const to = spots.map((p, i) => {
        const { side, nx, nz } = besideLine(spots, i);
        return { x: p.x + nx * side, z: p.z + nz * side };
      });
      to.forEach((p, i) => (spots[i] = p));
    }
    for (let pass = 0; pass < 12; pass++)
      for (let i = 1; i < spots.length - 1; i++) {
        const [a, p, b] = [spots[i - 1]!, spots[i]!, spots[i + 1]!];
        const [u, v] = [Math.hypot(p.x - a.x, p.z - a.z), Math.hypot(b.x - p.x, b.z - p.z)];
        if (Math.max(u, v) > 1.5 * Math.min(u, v)) continue; // here a tree is missing: the gap stays
        const f = (0.5 * (v - u)) / v;
        if (f > 0) spots[i] = { x: p.x + (b.x - p.x) * f, z: p.z + (b.z - p.z) * f };
        else spots[i] = { x: p.x + (a.x - p.x) * ((-f * v) / u), z: p.z + (a.z - p.z) * ((-f * v) / u) };
      }
    row.forEach((t, i) => {
      const [dx, dz] = [spots[i]!.x - t.x, spots[i]!.z - t.z];
      // no farther than the survey can be wrong, and never nearer to the carriageway than it may stand
      const free = Math.min(Math.hypot(ROW.side, ROW.along), Math.max(0, t.room - ROW.clear));
      const f = Math.min(1, free / (Math.hypot(dx, dz) || 1));
      t.x += dx * f;
      t.z += dz * f;
    });
  }
  return trees;
}
