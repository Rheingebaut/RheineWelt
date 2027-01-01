// The lettering of the fair: one layer of the river wall's picture (src/world/riverside/look.ts). Invented showmen in plain letters, no logos.
import { businessName } from '../../../core/names';
import { STANDS, TEXT } from './plan';

const N = 512;
const WIDE = 256;
const HIGH = 44;
const TOP = 64;

const part = (x: number, y: number, w: number, h: number): readonly number[] => [(x + 2) / N, 1 - (y + h - 2) / N, (x + w - 2) / N, 1 - (y + 2) / N];
const place = (i: number): [number, number] => [(i % 2) * WIDE, TOP + Math.floor(i / 2) * HIGH];
/** Parts of the picture as [u0, v0, u1, v1]. */
export const ARCH_SIGN = part(0, 0, N, TOP);
export const signOf = (id: string): readonly number[] => part(...place(STANDS.findIndex((q) => q.id === id)), WIDE, HIGH);

const INKS = [['#b3161c', '#ffe9a8'], ['#163f8f', '#fff3cf'], ['#f4c21d', '#8f1014'], ['#0f6b4a', '#fff0b8'], ['#6a1f7d', '#ffe27a'], ['#f6efe0', '#b3161c'], ['#d9560f', '#fff6dc']] as const;
const FONTS = ['italic 700 27px Georgia, serif', '700 25px "Trebuchet MS", sans-serif', '700 26px Georgia, serif'] as const;

export function paintFair(p: CanvasRenderingContext2D): void {
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.fillStyle = '#b3161c';
  p.fillRect(0, 0, N, N);
  p.fillStyle = '#f4c21d';
  p.fillRect(6, 5, N - 12, 3), p.fillRect(6, TOP - 8, N - 12, 3);
  p.fillStyle = '#fff3cf';
  p.font = 'italic 700 42px Georgia, serif';
  p.fillText(TEXT.arch, N / 2, TOP / 2 + 1, N - 30);
  STANDS.forEach((q, i) => {
    const [x, y] = place(i);
    const [back, ink] = INKS[i % INKS.length]!;
    p.fillStyle = back;
    p.fillRect(x, y, WIDE, HIGH);
    p.fillStyle = ink;
    p.fillRect(x + 4, y + 4, WIDE - 8, 1.5), p.fillRect(x + 4, y + HIGH - 5.5, WIDE - 8, 1.5);
    p.font = FONTS[i % FONTS.length]!;
    p.fillText(businessName({ type: 'attraction', invented: q.name }), x + WIDE / 2, y + HIGH / 2 + 1, WIDE - 16);
  });
}
