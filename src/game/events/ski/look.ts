// The picture all of the ski race shares: snow, banners in plain lettering, flags of one's own making. Its material is the one of the
// Christmas markets (`glowMaterial`), so it needs no shader program of its own.
import * as THREE from 'three';
import { glowMaterial } from '../../../world/market/look';
import type { Rect } from '../../../world/market/shape';

/** The picture is laid out on 1024 by 1024 and drawn this many times finer. */
const FINE = 2;
const [W, H] = [1024, 1024];
const rect = (x: number, y: number, w: number, h: number): Rect => [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H];
/** Numbers for the racers' bibs, a cell each, 0 is empty. */
const CELL = 32;
/** Banners in two columns, 512 by 64, below the first row. */
const ROW = 64;
const TOP = 192;

export const PICTURE = {
  white: rect(0, 0, 48, 48),
  snow: rect(64, 0, 448, 176),
  net: rect(528, 0, 240, 176),
  bib: (n: number): Rect => rect(784 + (n % 7) * CELL, Math.floor(n / 7) * CELL, CELL, CELL),
  banner: (i: number): Rect => rect((i % 2) * 512, TOP + Math.floor(i / 2) * ROW, 512, ROW),
};
const GROUNDS = ['#c4171f', '#1c4f96', '#f2f2ee', '#e5a417', '#15633f', '#20242c'];

export function skiMaterial(night: { value: number }, texts: readonly string[], anisotropy: number): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  [c.width, c.height] = [W * FINE, H * FINE];
  const p = c.getContext('2d')!;
  p.scale(FINE, FINE);
  let seed = 5;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  p.fillStyle = '#fff';
  p.fillRect(0, 0, W, H);
  // trodden snow: lumps, and the comb of the grooming machine along the track (u)
  for (let i = 0; i < 2600; i++) {
    const v = 214 + rnd() * 41;
    p.fillStyle = `rgba(${v - 8},${v - 3},${v + 4},.3)`;
    p.beginPath();
    p.ellipse(68 + rnd() * 432, rnd() * 172, 1 + rnd() * 4, 0.4 + rnd() * 1.1, 0, 0, 7);
    p.fill();
  }
  // the comb of the machine, then what the skates cut into the free lane on the left (low in the picture): long slanting strokes to both sides
  p.save();
  p.beginPath();
  p.rect(64, 0, 448, 176);
  p.clip();
  p.lineWidth = 0.5;
  p.strokeStyle = 'rgba(150,166,196,.28)';
  for (let y = 1; y < 176; y += 2.4) {
    p.beginPath();
    p.moveTo(64, y);
    p.lineTo(512, y + (rnd() - 0.5));
    p.stroke();
  }
  for (let i = 0; i < 150; i++) {
    const [x, y, k] = [40 + rnd() * 470, 96 + rnd() * 62, i % 2 ? 1 : -1];
    p.strokeStyle = i % 3 ? 'rgba(120,140,178,.5)' : 'rgba(255,255,255,.9)';
    p.lineWidth = 0.5 + rnd() * 0.7;
    p.beginPath();
    p.moveTo(x, y);
    p.quadraticCurveTo(x + 26, y + k * 3, x + 52 + rnd() * 14, y + k * (11 + rnd() * 5));
    p.stroke();
  }
  // holes of the poles
  for (let i = 0; i < 170; i++) {
    p.fillStyle = 'rgba(96,112,146,.4)';
    p.beginPath();
    p.arc(64 + rnd() * 448, 8 + rnd() * 160, 0.35 + rnd() * 0.35, 0, 7);
    p.fill();
  }
  p.restore();
  // the net of the safety fences
  p.save();
  p.beginPath();
  p.rect(528, 0, 240, 176);
  p.clip();
  p.fillStyle = '#b9bcc0';
  p.fillRect(528, 0, 240, 176);
  p.strokeStyle = '#5b6470';
  for (let i = -176; i < 240; i += 14) for (const k of [1, -1]) {
    p.beginPath();
    p.moveTo(528 + i + (k < 0 ? 176 : 0), 0);
    p.lineTo(528 + i + (k < 0 ? 0 : 176), 176);
    p.stroke();
  }
  p.restore();
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.font = '800 23px "Arial Narrow", Arial, sans-serif';
  for (let n = 0; n < 35; n++) {
    const [x, y] = [784 + (n % 7) * CELL, Math.floor(n / 7) * CELL];
    p.fillStyle = '#f7f7f4';
    p.fillRect(x, y, CELL, CELL);
    p.fillStyle = '#c4171f';
    p.fillRect(x, y, CELL, 4);
    p.fillStyle = '#15171b';
    if (n) p.fillText(String(n), x + CELL / 2, y + CELL / 2 + 3, CELL - 4);
  }
  texts.forEach((t, i) => {
    const [x, y] = [(i % 2) * 512, TOP + Math.floor(i / 2) * ROW];
    const ground = GROUNDS[i % GROUNDS.length]!;
    p.fillStyle = ground;
    p.fillRect(x, y, 512, ROW);
    p.fillStyle = ground === '#f2f2ee' ? '#c4171f' : '#fff';
    p.fillRect(x + 12, y + ROW - 10, 488, 3);
    p.font = '700 40px "Arial Narrow", Arial, sans-serif';
    p.fillText(t, x + 256, y + ROW / 2 - 2, 470);
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return glowMaterial('ski race', map, night);
}
