// The one picture of the camp sites, a layer of the river wall's (../riverside/look.ts): boards at the gates, signs of kiosk and
// wash house, the site's rules, windows with curtains, a price board. The words are the region's.
import { businessName } from '../../core/names';
import { dice, SITES, TEXT } from './rules';

const N = 512;
const part = (x: number, y: number, w: number, h: number): readonly number[] => [(x + 2) / N, 1 - (y + h - 2) / N, (x + w - 2) / N, 1 - (y + 2) / N];
/** Parts of the picture as [u0, v0, u1, v1]. */
export const PART = {
  board: (site: number): readonly number[] => part(0, site * 96, N, 96),
  kiosk: part(0, 192, 256, 64),
  wash: part(256, 192, 256, 64),
  curtains: part(0, 256, 128, 128),
  net: part(0, 384, 128, 128),
  rules: part(128, 256, 256, 256),
  prices: part(384, 256, 128, 128),
  foil: part(384, 384, 128, 128),
};
export const siteName = (site: number): string => {
  const s = SITES[site]!;
  return businessName({ id: s.map, type: 'camp_site', invented: s.name, name: s.real });
};

export function paintCamp(p: CanvasRenderingContext2D): void {
  const fill = (c: string, x: number, y: number, w: number, h: number): void => {
    p.fillStyle = c;
    p.fillRect(x, y, w, h);
  };
  const say = (text: string, x: number, y: number, wide: number, font: string, ink: string): void => {
    p.font = font;
    p.fillStyle = ink;
    p.fillText(text, x, y, wide);
  };
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  fill('#8d8a80', 0, 0, N, N);
  SITES.forEach((s, i) => {
    const y = i * 96;
    fill(['#2c5a3c', '#23507a'][i % 2]!, 0, y, N, 96);
    fill('#f2ecd8', 8, y + 6, N - 16, 3), fill('#f2ecd8', 8, y + 87, N - 16, 3);
    say(siteName(i), N / 2, y + 38, N - 40, 'italic 700 42px Georgia, serif', '#f8f3e2');
    say(s.line, N / 2, y + 72, N - 40, '700 18px "Trebuchet MS", sans-serif', '#f0d98a');
  });
  fill('#f0e9d2', 0, 192, 256, 64), fill('#a8322b', 0, 192, 256, 6), fill('#a8322b', 0, 250, 256, 6);
  say(TEXT.kiosk, 128, 225, 236, '700 30px "Trebuchet MS", sans-serif', '#a8322b');
  fill('#e8ecec', 256, 192, 256, 64);
  say(TEXT.wash, 384, 225, 236, '700 32px "Trebuchet MS", sans-serif', '#23507a');
  // a caravan's window: warm behind, curtains to both sides, a short one over the top
  fill('#5d6a70', 0, 256, 128, 128), fill('#e9c98a', 6, 262, 116, 116);
  for (const [x, w] of [[6, 36], [86, 36]] as const) for (let k = 0; k < 6; k++) fill(k % 2 ? '#b5653a' : '#c97f4c', x + (k * w) / 6, 262, w / 6, 116);
  for (let k = 0; k < 14; k++) fill(k % 2 ? '#a5552f' : '#c97f4c', 6 + k * 8.3, 262, 8.3, 20 + 4 * dice(k, 1));
  fill('rgba(255,255,255,.18)', 14, 300, 100, 8);
  // net curtain with a pot plant behind it
  fill('#e9e6dc', 0, 384, 128, 128), fill('#d8c9a4', 8, 392, 112, 112);
  for (let k = 0; k < 16; k++) fill(k % 2 ? 'rgba(255,255,255,.75)' : 'rgba(240,238,230,.55)', 8 + k * 7, 392, 7, 74 + 8 * Math.abs(Math.sin(k * 0.8)));
  fill('#a5522f', 56, 484, 20, 18), fill('#4e7a3c', 48, 468, 36, 18);
  // the rules, each line a little lower
  fill('#f4f1e4', 128, 256, 256, 256), fill('#2c5a3c', 128, 256, 256, 44);
  TEXT.rules.forEach((t, i) => say(t, 256, i ? 292 + i * 37 : 279, 236, i ? '700 18px "Trebuchet MS", sans-serif' : '700 25px "Trebuchet MS", sans-serif', i ? '#26302a' : '#f8f3e2'));
  fill('#20282a', 384, 256, 128, 128);
  TEXT.prices.forEach((t, i) => {
    const [what, costs] = t.split('|') as [string, string];
    p.textAlign = 'left';
    say(what, 392, 276 + i * 29, 74, '700 17px "Trebuchet MS", sans-serif', '#f4f2e6');
    p.textAlign = 'right';
    say(costs, 506, 276 + i * 29, 40, '700 17px "Trebuchet MS", sans-serif', '#ffe27a');
  });
  p.textAlign = 'center';
  // the clear foil in a porch, with its folds
  fill('#cfd4cf', 384, 384, 128, 128), fill('#93a5ab', 392, 392, 112, 112);
  for (let k = 0; k < 9; k++) fill(`rgba(255,255,255,${0.1 + 0.2 * dice(k, 3)})`, 394 + k * 12, 392, 3 + 4 * dice(k, 4), 112);
}
