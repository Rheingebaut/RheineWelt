// What the sign of a stop says (content/traffic/stop-signs.json of the region, made by tools/traffic/stop_signs.py) and how it is
// laid out on its sheet. Pure: no three.js, no canvas. The pictures the design follows: docs/stops-2005.md of the region.
import list from '@region/content/traffic/stop-signs.json';
import { businessName } from '../../core/names';

export type StopKind = 'flag' | 'box';
export interface StopSign {
  name: string;
  /** Number of the platform, '' where there is none. */
  platform: string;
  /** A sheet in a yellow frame on a thin post, or a lit box with four sheets on a thick one. */
  kind: StopKind;
  lines: { ref: string; to: string }[];
}

const STOPS = list.stops as unknown as Readonly<Record<string, readonly string[]>>;

/** Placement adds `@place` where one map id comes twice. */
export function stopSign(id: string): StopSign {
  const v = STOPS[id] ?? STOPS[id.replace(/@.*$/, '')];
  if (!v) return { name: '', platform: '', kind: 'flag', lines: [] };
  const lines = [];
  for (let i = 3; i + 1 < v.length; i += 2) lines.push({ ref: v[i]!, to: v[i + 1]! });
  return { name: v[0]!, platform: v[1]!, kind: v[2] === 'box' ? 'box' : 'flag', lines };
}

/** The transport company as plain lettering. */
export const operator = (): string => businessName({ id: 'transit-operator', type: 'bus_station', invented: list.operator.invented, name: list.operator.name });

/** Pixels of one sheet. */
export const SHEET = { w: 256, h: 512 } as const;
export interface Text {
  text: string;
  x: number;
  /** Middle of the line. */
  y: number;
  /** Height of the letters, and the most room across. */
  size: number;
  room: number;
  align: 'left' | 'center' | 'right';
}
export interface Sheet {
  /** Middle and radius of the round H. */
  h: { x: number; y: number; r: number };
  texts: Text[];
  /** Heights of the joints between the strips. */
  joints: number[];
  /** Green band at the foot of a box. */
  band: number;
}

/** A long name on two lines, broken where the longer half is shortest. */
export function broken(name: string, most: number): string[] {
  if (name.length <= most) return [name];
  let best: string[] = [name];
  for (const m of name.matchAll(/[ \-/]/g)) {
    const at = m.index + (m[0] === ' ' ? 0 : 1);
    const two = [name.slice(0, at).trim(), name.slice(at).trim()];
    if (two[1] && Math.max(...two.map((s) => s.length)) < Math.max(...best.map((s) => s.length))) best = two;
  }
  return best;
}

export function sheetOf(s: StopSign): Sheet {
  const box = s.kind === 'box';
  const { w, h } = SHEET;
  const joints: number[] = [];
  const texts: Text[] = [];
  const top = box ? 150 : 156;
  if (!box) joints.push(top);
  const name = broken(s.name, 15);
  let y = top + (box ? 8 : 6);
  const size = name.length > 1 ? 27 : 31;
  for (const text of name) {
    texts.push({ text, x: w / 2, y: y + size / 2 + 2, size, room: w - 16, align: 'center' });
    y += size + 3;
  }
  if (s.platform) {
    texts.push({ text: `${box ? 'Bahnsteig' : 'Steig'} ${s.platform}`, x: w / 2, y: y + 14, size: 22, room: w - 16, align: 'center' });
    y += 27;
  }
  const from = Math.max(y + 7, top + 54);
  const foot = h - 46;
  joints.push(from);
  // one line per strip; two side by side where there are many
  const pairs = s.lines.length > 4;
  const rows = Math.max(4, Math.ceil(s.lines.length / (pairs ? 2 : 1)));
  const step = Math.min(56, (foot - from) / rows);
  for (let i = 1; i <= rows; i++) joints.push(Math.round(from + step * i));
  const half = pairs ? w / 2 : w;
  s.lines.slice(0, rows * (pairs ? 2 : 1)).forEach((l, i) => {
    const [x, mid] = [pairs && i % 2 ? w / 2 : 0, from + step * ((pairs ? Math.floor(i / 2) : i) + 0.5)];
    texts.push({ text: l.ref, x: x + 8, y: mid, size: pairs ? 24 : 29, room: pairs ? 40 : 50, align: 'left' });
    if (!l.to) return;
    const to = broken(l.to, pairs ? 11 : 20);
    const small = pairs ? 13 : to.length > 1 ? 18 : 23;
    to.forEach((text, k) => texts.push({ text, x: x + (pairs ? 52 : 66), y: mid + (k - (to.length - 1) / 2) * (small + 1), size: small, room: half - (pairs ? 56 : 74), align: 'left' }));
  });
  texts.push({ text: operator(), x: w - 10, y: h - 21, size: 20, room: w - 20, align: 'right' });
  return { h: { x: w / 2, y: top / 2 + 2, r: 66 }, texts, joints, band: box ? 40 : 0 };
}

/** Which of these stops get a sheet of their own: the nearest ones; who has one keeps it as long as he is among them. */
export function deal(near: readonly { id: string; d: number }[], held: ReadonlyMap<string, number>, sheets: number): { drop: string[]; next: string | null } {
  const best = [...near].sort((a, b) => a.d - b.d).slice(0, sheets).map((s) => s.id);
  const wanted = new Set(best);
  const next = best.find((id) => !held.has(id)) ?? null;
  return { drop: next === null || held.size < sheets ? [] : [...held.keys()].filter((id) => !wanted.has(id)), next };
}
