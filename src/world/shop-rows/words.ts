// The picture of letters of the shop rows: which words there are, and where each has its place. Pure, so that the worker and
// the page work it out alike; `drawWords` paints it. Latin words stand in one line, Japanese ones are put together from single
// signs, so that they can also run downwards.
import { ROWS } from './plan';

export const SHEET = { w: 2048, h: 1536 };
const LINE = 64;
const LETTER = 44;
const WIDE = /[\u3000-\u9fff\uff00-\uffef]/;
/** Written downwards the long-vowel mark stands upright: it has a second place, under this name. */
const UPRIGHT = 'ー|';
/** Words of our own on boards and panes. */
export const OWN = ['Mittagstisch', 'Heute frisch', 'Angebot', 'Geöffnet', 'Eingang'] as const;

const em = (c: string): number => (WIDE.test(c) ? 1 : /[A-ZÄÖÜMmw&]/.test(c) ? 0.78 : /[ilIjtf.,' -]/.test(c) ? 0.36 : 0.58);
interface Place {
  x: number;
  y: number;
  w: number;
}
const places = new Map<string, Place>();
{
  let [x, y] = [0, 0];
  const put = (text: string): void => {
    if (places.has(text)) return;
    const w = Math.ceil(text === UPRIGHT || WIDE.test(text) ? LINE : [...text].reduce((n, c) => n + em(c), 0) * LETTER + 18);
    if (x + w > SHEET.w) [x, y] = [0, y + LINE];
    if (y + LINE > SHEET.h) throw new Error('shop rows: the picture of letters is full');
    places.set(text, { x, y, w });
    x += w;
  };
  const units = ROWS.flatMap((r) => r.units);
  for (const u of units) if (u.name) put(u.name);
  for (const w of OWN) put(w);
  for (const u of units) for (const c of u.sign ?? '') put(c);
  put(UPRIGHT);
}

/** Part of the picture [u0, v0, u1, v1], and width against height. */
export function place(text: string): { rect: [number, number, number, number]; wide: number } {
  const p = places.get(text);
  if (!p) throw new Error(`shop rows: "${text}" is not in the picture of letters`);
  return { rect: [p.x / SHEET.w, 1 - (p.y + LINE - 1) / SHEET.h, (p.x + p.w) / SHEET.w, 1 - (p.y + 1) / SHEET.h], wide: p.w / LINE };
}
export const upright = (c: string): string => (c === 'ー' ? UPRIGHT : c);

const FACES = ['600 40px "Helvetica Neue", Arial, sans-serif', '700 40px Georgia, "Times New Roman", serif', '700 40px "Palatino Linotype", Palatino, serif', '500 40px "Helvetica Neue", Arial, sans-serif'];
/** Family of the Japanese signs (public/fonts/shop-signs-jp.woff2: only those used). */
export const JAPANESE = 'Shop Signs';

export function drawWords(p: CanvasRenderingContext2D): void {
  p.fillStyle = '#000';
  p.fillRect(0, 0, SHEET.w, SHEET.h);
  p.fillStyle = '#fff';
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  let n = 0;
  for (const [text, { x, y, w }] of places) {
    const japanese = text === UPRIGHT || WIDE.test(text);
    p.font = japanese ? `900 54px "${JAPANESE}", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", serif` : FACES[n++ % FACES.length]!;
    p.save();
    p.translate(x + w / 2, y + LINE / 2 + 2);
    if (text === UPRIGHT) p.rotate(Math.PI / 2), p.scale(1, -1);
    p.fillText(text === UPRIGHT ? 'ー' : text, 0, 0, w - 8);
    p.restore();
  }
}
