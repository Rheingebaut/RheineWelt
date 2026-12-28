// The lanes of the motorways without the exits and entries that are closed for good (src/world/closed-exits/): no way leads into them any
// more, their own lane on the carriageway ends before the beacons, and nobody drives on what lies behind.
import type { NetFile } from './net';

/** What of a closed exit counts here. */
export interface Shut {
  kind: 'exit' | 'entry' | 'carriageway';
  at: readonly [x: number, y: number, z: number];
  turn: number;
  before: number;
}

/** Metres from the middle of a slip road's lanes within which the barrier belongs to it, and before the first beacon up to which the lane is left free. */
const ON = 4;
const FREE = 40;

type Way = NetFile['ways'][number];

/** The file with these closed; those that lie on none of its lines (streets of the city) change nothing. */
export function withoutClosed(whole: NetFile, list: readonly Shut[]): NetFile {
  const file = endedAt(whole, list.filter((c) => c.kind === 'carriageway'));
  const shut = new Map<number, Shut>();
  const course = file.lines.map((l) => (l.kind === 'link' ? middle(l) : null));
  for (const c of list) if (c.kind !== 'carriageway') {
    const forward = c.kind === 'exit' ? 1 : -1;
    let best = { d: ON, line: -1 };
    course.forEach((l, line) => {
      if (l) for (let k = 0; k + 1 < l.x.length; k++) {
        const [ax, az, dx, dz] = [l.x[k]!, l.z[k]!, l.x[k + 1]! - l.x[k]!, l.z[k + 1]! - l.z[k]!];
        const len = Math.hypot(dx, dz) || 1;
        const t = Math.max(0, Math.min(1, ((c.at[0] - ax) * dx + (c.at[2] - az) * dz) / (len * len)));
        const along = Math.abs((c.at[0] - ax - dx * t) * dx + (c.at[2] - az - dz * t) * dz) / len;
        const d = Math.hypot(ax + dx * t - c.at[0], az + dz * t - c.at[2]);
        if (along < 1 && d < best.d && ((dx * Math.sin(c.turn) + dz * Math.cos(c.turn)) / len) * forward > 0.8) best = { d, line };
      }
    });
    if (best.line >= 0) shut.set(best.line, c);
  }
  if (!shut.size) return file;

  // what lies behind: slip roads that only closed ones lead into, before a closed entry those that only lead to closed ones
  const [behind, ahead] = [new Set<number>(), new Set<number>()];
  for (const [line, c] of shut) (c.kind === 'exit' ? behind : ahead).add(line);
  spread(file, behind, 0, 3);
  spread(file, ahead, 3, 0);
  const gone = (line: number): boolean => behind.has(line) || ahead.has(line);

  const lines = file.lines.slice();
  const left = (w: Way): boolean => !gone(w[0]) && !gone(w[3]);
  for (const line of behind) {
    const into = file.ways.filter((w) => w[3] === line && !gone(w[0]));
    for (const trunk of new Set(into.map((w) => w[0]))) {
      const own = into.filter((w) => w[0] === trunk);
      const at = own[0]![1];
      const l = lines[trunk]!;
      // only a lane that ends there: from it nobody may get into the beacons
      const on = file.ways.filter((w) => w[0] === trunk && Math.abs(w[1] - at) < 1 && left(w)).map((w) => w[2]);
      const next = l.lanes.filter((r) => r[0] <= at + 1).at(-1)!;
      const lost = own.map((w) => w[2]).filter((k) => !on.includes(k) && (at > l.length - 1 || k < next[1] || k >= next[2]));
      if (lost.length) lines[trunk] = { ...l, lanes: without(l.lanes, lost, Math.max(0, at - (shut.get(line)?.before ?? 0) - FREE), at) };
    }
  }
  return { ...file, lines, ways: file.ways.filter(left), closed: [...(file.closed ?? []), ...[...new Set([...behind, ...ahead])].map((i): [number, number, number] => [i, 0, file.lines[i]!.length])] };
}

/** The middle of its lanes: they may lie many metres beside the line itself. */
function middle(l: NetFile['lines'][number]): { x: number[]; z: number[] } {
  const [x, z, zero, width] = [sums(l.x), sums(l.z), sums(l.zero), sums(l.width)];
  const at = x.map((_, k) => {
    const row = l.lanes.filter((r) => r[0] <= k * l.step).at(-1) ?? l.lanes[0]!;
    const side = zero[k]! + ((row[1] + row[2] - 1) / 2) * width[k]!;
    const [p, q] = [Math.max(0, k - 1), Math.min(x.length - 1, k + 1)];
    const [dx, dz] = [x[q]! - x[p]!, z[q]! - z[p]!];
    const len = Math.hypot(dx, dz) || 1;
    return [x[k]! - (dz / len) * side, z[k]! + (dx / len) * side] as const;
  });
  return { x: at.map((p) => p[0]), z: at.map((p) => p[1]) };
}

function sums(d: readonly number[]): number[] {
  let v = 0;
  return d.map((n) => (v += n) / 100);
}

/** Takes in every slip road all of whose ways at its end `mine` hang on closed ones; `other` = the end that leads to them. */
function spread(file: NetFile, set: Set<number>, other: 0 | 3, mine: 0 | 3): void {
  for (let grown = true; grown; ) {
    grown = false;
    file.lines.forEach((l, i) => {
      if (l.kind !== 'link' || set.has(i)) return;
      const ways = file.ways.filter((w) => w[mine] === i);
      if (ways.length && ways.every((w) => set.has(w[other]))) [grown] = [true, set.add(i)];
    });
  }
}

/** The rows of lanes with some outer ones ended at `from` instead of at `to`. */
export function without(rows: NetFile['lines'][number]['lanes'], lost: readonly number[], from: number, to: number): NetFile['lines'][number]['lanes'] {
  const cut = (r: (typeof rows)[number], at: number): (typeof rows)[number] => {
    let [lo, hi] = [r[1], r[2]];
    while (hi > lo && lost.includes(hi - 1)) hi--;
    while (lo < hi && lost.includes(lo)) lo++;
    return hi > lo ? [at, lo, hi, r[3]] : [at, r[1], r[2], r[3]]; // never a road without lanes
  };
  const start = rows.filter((r) => r[0] <= from).at(-1) ?? rows[0]!;
  return [...rows.filter((r) => r[0] < from), cut(start, from), ...rows.filter((r) => r[0] > from && r[0] < to).map((r) => cut(r, r[0])), ...rows.filter((r) => r[0] >= to && r[0] > from)];
}

/** Metres from a carriageway's line within which a barrier across all of it belongs to it, and before the barrier in which the exit is looked for. */
const ACROSS = 16;
const FORK = 520;
/** Limits before the first beacon: metres before it, km/h; at the beacons the last one holds. */
const SLOWER = [[800, 100], [400, 80], [200, 60]] as const;

/**
 * Closed carriageways: the line ends where the exit leaves it, so everybody on it drives into the exit, and its other lanes end one after the
 * other beside the beacons. What ran into the line or out of it behind that is gone; slip roads that only hang on that are gone with it.
 */
export function endedAt(file: NetFile, list: readonly Shut[]): NetFile {
  const lines = file.lines.slice();
  let ways = file.ways;
  const dead = new Set<number>();
  for (const c of list) {
    const [dx, dz] = [Math.sin(c.turn), Math.cos(c.turn)];
    let best = { d: ACROSS, line: -1, at: 0 };
    file.lines.forEach((l, line) => {
      if (l.kind === 'link') return;
      const [x, z] = [sums(l.x), sums(l.z)];
      for (let k = 0; k + 1 < x.length; k++) {
        const [ex, ez] = [x[k + 1]! - x[k]!, z[k + 1]! - z[k]!];
        const len = Math.hypot(ex, ez) || 1;
        const t = ((c.at[0] - x[k]!) * ex + (c.at[2] - z[k]!) * ez) / (len * len);
        const d = Math.abs((c.at[0] - x[k]!) * ez - (c.at[2] - z[k]!) * ex) / len;
        if (t >= 0 && t <= 1 && d < best.d && (ex * dx + ez * dz) / len > 0.8) best = { d, line, at: (k + t) * l.step };
      }
    });
    if (best.line < 0) continue;
    const l = lines[best.line]!;
    const fork = Math.max(-1, ...ways.filter((w) => w[0] === best.line && w[1] <= best.at + 1 && w[1] > best.at - FORK).map((w) => w[1]));
    if (fork < 50) continue;
    const exit = ways.filter((w) => w[0] === best.line && Math.abs(w[1] - fork) < 1).map((w) => w[2]);
    const lost = ways.filter((w) => (w[0] === best.line && w[1] > fork + 1) || (w[3] === best.line && w[4] > fork));
    ways = ways.filter((w) => !lost.includes(w)).map((w) => (w[0] === best.line && Math.abs(w[1] - fork) < 1 ? [w[0], fork, w[2], w[3], w[4], w[5]] : w));
    const n = Math.min(l.x.length, Math.ceil(fork / l.step) + 1);
    const cut = (v: number[]): number[] => v.slice(0, n);
    lines[best.line] = { ...l, length: fork, x: cut(l.x), z: cut(l.z), y: cut(l.y), zero: cut(l.zero), width: cut(l.width), lanes: led(l.lanes, Math.min(...exit), Math.max(...exit) + 1, Math.max(0, fork - c.before), fork) };
    // a slip road that only led there, or only came from there
    for (const w of lost) for (const [other, end] of [[w[0], 0], [w[3], 3]] as const) if (other !== best.line && file.lines[other]!.kind === 'link' && !ways.some((v) => v[end] === other)) dead.add(other);
  }
  if (ways === file.ways) return file;
  for (let grown = true; grown; ) {
    const was = dead.size;
    for (const end of [0, 3] as const) file.lines.forEach((l, i) => {
      if (l.kind !== 'link' || dead.has(i)) return;
      const mine = ways.filter((w) => w[end] === i);
      if (mine.length && mine.every((w) => dead.has(w[3 - end]!))) dead.add(i);
    });
    grown = dead.size > was;
  }
  return { ...file, lines, ways: ways.filter((w) => !dead.has(w[0]) && !dead.has(w[3])), closed: [...(file.closed ?? []).filter(([i, from]) => from < lines[i]!.length), ...[...dead].map((i): [number, number, number] => [i, 0, lines[i]!.length])] };
}

/** The rows of lanes up to `to`, where only lanes a … b − 1 are left: the others end one by one from `from` on, a little before the beacons. */
export function led(rows: NetFile['lines'][number]['lanes'], a: number, b: number, from: number, to: number): NetFile['lines'][number]['lanes'] {
  const at = (s: number): (typeof rows)[number] => rows.filter((r) => r[0] <= s).at(-1) ?? rows[0]!;
  const [, lo, hi] = at(from);
  const [left, right] = [Math.max(0, a - lo), Math.max(0, hi - b)];
  const most = Math.max(left, right, 1);
  const steps = Array.from({ length: most }, (_, k) => Math.max(0, from - FREE + (k * (to - from) * 0.8) / most));
  const cuts = [...new Set([...rows.map((r) => r[0]), ...steps, ...SLOWER.map(([d]) => Math.max(0, from - d))])].filter((s) => s < to - 1).sort((p, q) => p - q);
  return cuts.map((s) => {
    const [, l, h, limit] = at(s);
    const gone = steps.filter((p) => p <= s).length;
    const top = SLOWER.filter(([d]) => s >= from - d).at(-1)?.[1];
    let [p, q] = [l, h];
    if (gone) [p, q] = [Math.max(l, Math.min(a, lo + gone)), Math.min(h, Math.max(b, hi - gone))];
    if (q <= p) [p, q] = a >= h ? [h - 1, h] : [l, l + 1]; // the exit's own lane has not begun: the one beside it stays
    return [s, p, q, top ? (limit > 0 ? Math.min(limit, top) : top) : limit];
  });
}
