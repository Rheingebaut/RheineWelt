// The timetable that hangs in the case of a stop: departures of its lines (content/traffic/timetables.json of the region, made by
// tools/traffic/timetables.py) laid out like the sheets at German stops. Pure: no three.js, no canvas.
import { broken, operator, stopSign, type Text } from './plan';

/** The file: `times` = Wednesday, Friday ('=' as Wednesday), Saturday, Sunday; `stops` = line, destination, number in `times` by turns. */
export interface TimetableFile {
  times: readonly (readonly string[])[];
  stops: Readonly<Record<string, readonly (string | number)[]>>;
}
/** Hours with the same minutes: from, to, and the minutes, some with a letter for another end. */
export type Row = [from: number, to: number, minutes: string[]];
export interface Departures {
  ref: string;
  to: string;
  /** Ends of the trips marked a, b, … */
  others: string[];
  days: { name: string; rows: Row[] }[];
  /** A timetable of 2005 moved by driving time. For whoever reads the data; the sheet does not say so. */
  approximate: boolean;
}

export const rowsOf = (text: string): Row[] =>
  text.split(';').filter(Boolean).map((r) => {
    const [hours, minutes] = r.split(':') as [string, string];
    const [a, b] = hours.split('-').map(Number) as [number, number?];
    return [a, b ?? a, minutes.split(',')];
  });

/** What leaves at a stop; placement adds `@place` where one map id comes twice. */
export function departures(file: TimetableFile, id: string): Departures[] {
  const v = file.stops[id] ?? file.stops[id.replace(/@.*$/, '')] ?? [];
  const out: Departures[] = [];
  for (let i = 0; i + 2 < v.length; i += 3) {
    const n = v[i + 2] as number;
    const [w, f, s, u] = file.times[n < 0 ? -1 - n : n] as [string, string, string, string];
    const days = f === '=' ? [['Mo–Fr', w], ['Sa', s], ['So', u]] : [['Mo–Do', w], ['Fr', f], ['Sa', s], ['So', u]];
    const [to, ...others] = (v[i + 1] as string).split('|') as [string, ...string[]];
    out.push({ ref: v[i] as string, to, others, days: days.map(([name, text]) => ({ name: name!, rows: rowsOf(text!) })), approximate: n < 0 });
  }
  return out;
}

/** Pixels of one board; the paper in the case is 0.29 m by 0.44 m. */
export const BOARD = { w: 512, h: 776 } as const;
export interface Ink extends Text {
  colour: string;
}
export interface BoardSheet {
  texts: Ink[];
  /** x, y, width, height, colour. */
  fills: [number, number, number, number, string][];
  /** Height of the letters of the times. */
  size: number;
  /** True: first, last and the usual minutes instead of every hour, where many lines share the sheet. */
  short: boolean;
}

const INK = '#17181a';
const GREY = '#5c5f62';
const EDGE = 12;
const TOP = 66;
const FOOT = 26;
/** Smallest letters of the times. */
const LEAST = 10;

const hour = (h: number): string => String(h % 24);
const hours = ([a, b]: Row): string => (a === b ? hour(a) : `${hour(a)}–${hour(b)}`);
const legend = (d: Departures): string => d.others.map((o, i) => `${String.fromCharCode(97 + i)} bis ${o}`).join(' · ');
const moment = (h: number, m: string): string => `${hour(h)}.${m.slice(0, 2)}`;

/** First, last and what holds for most hours of the day. */
function gist(rows: readonly Row[]): string {
  if (!rows.length) return '–';
  const all = rows.flatMap(([a, b, m]) => Array.from({ length: b - a + 1 }, (_, i) => m.map((q) => `${moment(a + i, q)}${q.slice(2)}`)).flat());
  if (all.length <= 6) return all.join('  ');
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  const most = rows.reduce((x, r) => (r[1] - r[0] > x[1] - x[0] ? r : x));
  const span = `${moment(first[0], first[2][0]!)} – ${moment(last[1], last[2][last[2].length - 1]!)}`;
  return most[1] > most[0] ? `${span}, ${hours(most)} Uhr: ${most[2].join(' ')}` : span;
}

/** Rows of a line's block, in heights of a row: head, letters, days, times, gap. */
const tall = (d: Departures, short: boolean): number => 1.55 + (d.others.length ? 0.95 : 0) + (short ? d.days.length : 1.15 + Math.max(1, ...d.days.map((q) => q.rows.length))) + 0.45;

export function boardOf(name: string, platform: string, lines: readonly Departures[]): BoardSheet {
  const { w, h } = BOARD;
  const texts: Ink[] = [];
  const fills: BoardSheet['fills'] = [];
  const put = (text: string, x: number, y: number, size: number, room: number, align: Text['align'] = 'left', colour = INK): void => void texts.push({ text, x, y, size, room, align, colour });
  const title = broken(name, 26);
  title.forEach((t, i) => put(t, EDGE, title.length > 1 ? 19 + i * 27 : 31, title.length > 1 ? 24 : 32, w - 2 * EDGE - 110));
  put(platform ? `Steig ${platform}` : 'Abfahrt', w - EDGE, 31, 20, 100, 'right', GREY);
  fills.push([EDGE, TOP - 8, w - 2 * EDGE, 3, INK]);
  put(operator(), w - EDGE, h - FOOT / 2, 15, 200, 'right', GREY);
  if (!lines.length) {
    put('Für diese Haltestelle hängt', w / 2, 340, 24, w - 60, 'center', GREY);
    put('zurzeit kein Fahrplan aus.', w / 2, 372, 24, w - 60, 'center', GREY);
    return { texts, fills, size: 24, short: false };
  }
  const room = h - TOP - FOOT;
  const pitch = (short: boolean): number => room / lines.reduce((n, d) => n + tall(d, short), 0);
  const short = pitch(false) / 1.16 < LEAST;
  const step = Math.min(pitch(short), 27);
  const size = step / 1.16;
  let y = TOP;
  for (const d of lines) {
    const head = step * 1.35;
    fills.push([EDGE, y, w - 2 * EDGE, head, '#dfe3e4'], [EDGE, y, 62, head, INK]);
    put(d.ref, EDGE + 31, y + head / 2 + 1, size * 1.15, 54, 'center', '#ffffff');
    put(d.to, EDGE + 72, y + head / 2 + 1, size * 1.1, w - 2 * EDGE - 80);
    y += step * 1.55;
    if (d.others.length) {
      put(legend(d), EDGE + 2, y + step * 0.42, size * 0.85, w - 2 * EDGE - 4, 'left', GREY);
      y += step * 0.95;
    }
    if (short) {
      for (const q of d.days) {
        put(q.name, EDGE + 2, y + step / 2, size, 56, 'left', GREY);
        put(gist(q.rows), EDGE + 66, y + step / 2, size, w - 2 * EDGE - 68);
        y += step;
      }
    } else {
      const wide = (w - 2 * EDGE) / d.days.length;
      const rows = Math.max(1, ...d.days.map((q) => q.rows.length));
      const label = Math.min(size * 2.35, wide * 0.3);
      d.days.forEach((q, i) => {
        const x = EDGE + wide * i;
        if (i) fills.push([x - 1, y, 1, step * (rows + 1.15), '#a9adaf']);
        put(q.name, x + 4, y + step / 2, size, wide - 8, 'left', GREY);
        q.rows.forEach((r, k) => {
          const mid = y + step * (k + 1.65);
          put(hours(r), x + 4, mid, size, label - 4);
          put(r[2].join(' '), x + 4 + label, mid, size, wide - label - 8);
        });
        if (!q.rows.length) put('–', x + 4, y + step * 1.65, size, wide - 8);
      });
      fills.push([EDGE, y + step, w - 2 * EDGE, 1, '#a9adaf']);
      y += step * (rows + 1.15);
    }
    y += step * 0.45;
  }
  return { texts, fills, size, short };
}

export const boardFor = (file: TimetableFile, id: string): BoardSheet => {
  const s = stopSign(id);
  return boardOf(s.name, s.platform, departures(file, id));
};
