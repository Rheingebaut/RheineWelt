// The racing suits, painted: every racer has a cell with his front (left half) and his back (right half), as he stands in the pack's file with
// his arms held a little away from him. Panels, stripes, the bib with its number, the straps of the rifle, gloves and boots. No real team's.
import * as THREE from 'three';
import { glowMaterial } from '../../../world/market/look';

export interface Suit {
  /** Main colour, second colour, cap and small things. */
  colours: readonly [number, number, number];
  number: number;
}
const SIZE = 2048;
const [WIDE, HIGH] = [1024, 512];
export const MOST_SUITS = (SIZE / WIDE) * (SIZE / HIGH);
/** Metres shown by one half: to each side of the middle, and from the floor up. */
const [REACH, TALL] = [0.76, 1.62];

/** Where a point of the resting figure lies in the picture (u, v). */
export function onSuit(suit: number, back: boolean, x: number, y: number): [number, number] {
  const px = (suit % 2) * WIDE + (back ? WIDE * 0.75 : WIDE * 0.25) + ((back ? x : -x) / REACH) * (WIDE / 4 - 2);
  const py = Math.floor(suit / 2) * HIGH + (1 - y / TALL) * HIGH;
  return [px / SIZE, 1 - py / SIZE];
}

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const mix = (c: number, to: number, k: number): number => [16, 8, 0].reduce((o, s) => o | (Math.round(((c >> s) & 255) + ((((to >> s) & 255) - ((c >> s) & 255)) * k)) << s), 0);

export function suitMaterial(night: { value: number }, suits: readonly Suit[]): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const p = c.getContext('2d')!;
  suits.slice(0, MOST_SUITS).forEach((s, i) => {
    for (const back of [false, true]) {
      p.save();
      p.beginPath();
      p.rect((i % 2) * WIDE + (back ? WIDE / 2 : 0), Math.floor(i / 2) * HIGH, WIDE / 2, HIGH);
      p.clip();
      paint(p, s, (x, y) => {
        const [u, v] = onSuit(i, back, x, y);
        return [u * SIZE, (1 - v) * SIZE];
      }, back);
      p.restore();
    }
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = glowMaterial('ski suits', map, night);
  m.roughness = 0.5; // smooth, tight cloth
  return m;
}

type To = (x: number, y: number) => [number, number];
function paint(p: CanvasRenderingContext2D, { colours: [a, b, cap], number }: Suit, to: To, back: boolean): void {
  const area = (colour: string, ...q: (readonly [number, number])[]): void => {
    p.fillStyle = colour;
    p.beginPath();
    q.forEach(([x, y], i) => (i ? p.lineTo(...to(x, y)) : p.moveTo(...to(x, y))));
    p.fill();
  };
  const both = (colour: string, ...q: (readonly [number, number])[]): void => {
    area(colour, ...q);
    area(colour, ...q.map(([x, y]) => [-x, y] as const));
  };
  const line = (colour: string, w: number, ...q: (readonly [number, number])[]): void => {
    p.strokeStyle = colour;
    p.lineWidth = w;
    p.beginPath();
    q.forEach(([x, y], i) => (i ? p.lineTo(...to(x, y)) : p.moveTo(...to(x, y))));
    p.stroke();
  };
  const lines = (colour: string, w: number, ...q: (readonly [number, number])[]): void => {
    line(colour, w, ...q);
    line(colour, w, ...q.map(([x, y]) => [-x, y] as const));
  };
  const [main, second, white, dark] = [css(a), css(b), '#f4f4f0', '#15171b'];
  const third = css(mix(cap, b, 0.15));
  area(main, [-1, 0], [1, 0], [1, 2], [-1, 2]);
  // trunk: panels down the sides, a yoke over the shoulders, a collar with a zip
  both(second, [0.105, 0.86], [0.13, 1.1], [0.15, 1.34], [0.3, 1.34], [0.3, 0.86]);
  lines(white, 4, [0.105, 0.86], [0.13, 1.1], [0.15, 1.34]);
  both(css(mix(a, 0, 0.35)), [0, 1.43], [0.2, 1.4], [0.24, 1.5], [0, 1.6]);
  area(third, [-0.12, 1.5], [0.12, 1.5], [0.12, 1.62], [-0.12, 1.62]);
  if (!back) line('#c9ccd0', 2, [0, 1.62], [0, 1.4]);
  // sleeves from shoulder (0.19, 1.42) to wrist (0.58, 1.05): along them, and across them (positive = upper side)
  const [ax, ay] = [0.39 / 0.5376, -0.37 / 0.5376];
  const arm = (t: number, d: number): readonly [number, number] => [0.19 + ax * t - ay * d, 1.42 + ay * t + ax * d];
  both(second, arm(-0.03, 0.018), arm(0.56, 0.012), arm(0.56, 0.12), arm(-0.03, 0.16));
  lines(white, 4, arm(-0.03, 0.018), arm(0.56, 0.012));
  both(third, arm(0.23, -0.12), arm(0.27, 0.12), arm(0.31, 0.12), arm(0.27, -0.12));
  both(css(mix(a, 0, 0.35)), arm(0.5, -0.1), arm(0.5, 0.1), arm(0.54, 0.1), arm(0.54, -0.1));
  // gloves with a light back and seams
  both(dark, arm(0.525, -0.14), arm(0.525, 0.14), arm(0.9, 0.2), arm(0.9, -0.2));
  both(white, arm(0.55, 0.005), arm(0.62, 0.0), arm(0.62, 0.045), arm(0.55, 0.045));
  for (const t of [0.63, 0.66, 0.69]) lines('#3c4048', 2, arm(t, -0.06), arm(t, 0.07));
  // legs: a stripe outside, a wedge over the knee, dark below the calf; the seat is darker
  both(second, [0.135, 0.9], [0.17, 0.5], [0.165, 0.18], [0.32, 0.18], [0.34, 0.9]);
  lines(white, 5, [0.135, 0.9], [0.165, 0.5], [0.155, 0.18]);
  both(css(mix(a, 0, 0.35)), [0.02, 0.6], [0.16, 0.5], [0.16, 0.44], [0.02, 0.52]);
  both(third, [0, 0.36], [0.3, 0.3], [0.3, 0.27], [0, 0.33]);
  if (back) area(css(mix(a, 0, 0.3)), [-0.15, 0.78], [0.15, 0.78], [0.11, 0.95], [-0.11, 0.95]);
  // boots: white shell, coloured cuff, dark sole
  both(third, [0, 0.21], [0.3, 0.21], [0.3, 0.155], [0, 0.155]);
  both(white, [0, 0.155], [0.3, 0.155], [0.3, 0.035], [0, 0.035]);
  both(second, [0, 0.105], [0.3, 0.125], [0.3, 0.085], [0, 0.07]);
  both(dark, [0, 0.035], [0.3, 0.035], [0.3, 0], [0, 0]);
  for (const y of [0.12, 0.09, 0.06]) lines(dark, 1.5, [0.085, y], [0.15, y]);
  // seams: a dark groove with light stitches beside it
  const seam = (...q: (readonly [number, number])[]): void => {
    p.globalAlpha = 0.55;
    lines('#0c0d10', 1.6, ...q);
    p.globalAlpha = 0.45;
    p.setLineDash([3, 3]);
    lines('#ffffff', 1, ...q.map(([x, y]) => [x + 0.006, y + 0.004] as const));
    p.setLineDash([]);
    p.globalAlpha = 1;
  };
  seam([0, 1.43], [0.2, 1.4]);
  seam([0.2, 1.5], [0.185, 1.38], [0.15, 1.3]);
  seam(arm(0.02, -0.03), arm(0.52, -0.02));
  seam(arm(0.23, -0.1), arm(0.27, 0.1));
  seam([0.05, 0.82], [0.075, 0.5], [0.09, 0.22]);
  seam([0.02, 0.6], [0.16, 0.5]);
  seam([0.02, 0.52], [0.16, 0.44]);
  // the round of trunk and limbs: darker to their edges, a dull light along the middle
  const shade = (from: readonly [number, number], to2: readonly [number, number], wide: number, ends: readonly [number, number]): void => {
    for (const k of [-1, 1]) {
      const [[x0, y0], [x1, y1]] = [to(from[0] * k, from[1]), to(to2[0] * k, to2[1])];
      const l = Math.hypot(x1 - x0, y1 - y0);
      const r = (wide / REACH) * (WIDE / 4);
      p.save();
      p.translate(x0, y0);
      p.rotate(Math.atan2(y1 - y0, x1 - x0));
      const g = p.createLinearGradient(0, -r, 0, r);
      for (const [t, c] of [[0, 'rgba(0,0,0,.42)'], [0.22, 'rgba(0,0,0,.14)'], [0.42, 'rgba(255,255,255,.1)'], [0.6, 'rgba(255,255,255,.04)'], [0.8, 'rgba(0,0,0,.14)'], [1, 'rgba(0,0,0,.42)']] as const) g.addColorStop(t, c);
      p.fillStyle = g;
      p.fillRect(-ends[0] * l, -r, l * (1 + ends[0] + ends[1]), 2 * r);
      p.restore();
    }
  };
  shade([0.24, 1.37], [0.58, 1.05], 0.062, [0, 0]);
  shade([0.092, 0.83], [0.109, 0.5], 0.092, [0, 0]);
  shade([0.109, 0.5], [0.117, 0.16], 0.064, [0, 0]);
  {
    const [[l, top], [r, low]] = [to(-0.19, 1.42), to(0.19, 0.84)];
    const g = p.createLinearGradient(l, 0, r, 0);
    for (const [t, c] of [[0, 'rgba(0,0,0,.4)'], [0.2, 'rgba(0,0,0,.1)'], [0.5, 'rgba(0,0,0,0)'], [0.8, 'rgba(0,0,0,.1)'], [1, 'rgba(0,0,0,.4)']] as const) g.addColorStop(t, c);
    p.fillStyle = g;
    p.fillRect(Math.min(l, r), top, Math.abs(r - l), low - top);
  }
  // the knit of the cloth
  p.globalAlpha = 0.07;
  p.strokeStyle = '#000';
  p.lineWidth = 1;
  p.beginPath();
  const [x0, y0] = to(back ? -REACH : REACH, TALL);
  for (let k = -HIGH; k < WIDE / 2; k += 4) {
    p.moveTo(x0 + k, y0);
    p.lineTo(x0 + k + HIGH, y0 + HIGH);
  }
  p.stroke();
  p.globalAlpha = 1;
  // soft folds where the cloth is drawn
  p.globalAlpha = 0.24;
  for (const [x, y, w] of [[0.1, 0.8, 0.12], [0.1, 0.76, 0.1], [0.11, 0.55, 0.09], [0.11, 0.47, 0.09], [0.11, 0.43, 0.08]] as const) lines('#000', 3, [x - w / 2, y - 0.012], [x, y], [x + w / 2, y - 0.008]);
  for (const t of [0.22, 0.25, 0.3]) lines('#000', 3, arm(t, -0.06), arm(t + 0.02, 0.05));
  p.globalAlpha = 1;
  // the bib: over chest and back, tied at the sides, a coloured band above and below the number
  area(white, [-0.135, 1.0], [0.135, 1.0], [0.15, 1.32], [0.105, 1.44], [0.06, 1.44], [0.045, 1.4], [-0.045, 1.4], [-0.06, 1.44], [-0.105, 1.44], [-0.15, 1.32]);
  area('#c4171f', [-0.148, 1.315], [0.148, 1.315], [0.145, 1.275], [-0.145, 1.275]);
  area('#1c4f96', [-0.137, 1.035], [0.137, 1.035], [0.135, 1.0], [-0.135, 1.0]);
  lines('#b9bcc0', 1.5, [0.135, 1.0], [0.15, 1.32], [0.105, 1.44]);
  lines(dark, 3, [0.137, 1.05], [0.2, 1.07]);
  const [x, y] = to(0, 1.155);
  p.fillStyle = dark;
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.font = '800 74px "Arial Narrow", Arial, sans-serif';
  p.fillText(String(number), x, y + 3, 92);
  // the rifle's harness lies over it
  if (back) {
    line(dark, 9, [-0.1, 1.45], [0.1, 1.08]);
    line(dark, 9, [0.1, 1.45], [-0.1, 1.08]);
  } else lines(dark, 9, [0.1, 1.46], [0.115, 1.3], [0.17, 1.17]);
  // the small number on the thigh
  if (!back) {
    area(white, [0.04, 0.73], [0.14, 0.73], [0.14, 0.62], [0.04, 0.62]);
    area('#c4171f', [0.04, 0.73], [0.14, 0.73], [0.14, 0.712], [0.04, 0.712]);
    const [u, v] = to(0.09, 0.665);
    p.fillStyle = dark;
    p.font = '800 28px "Arial Narrow", Arial, sans-serif';
    p.fillText(String(number), u, v + 1, 30);
  }
}
