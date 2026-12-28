// The one picture of the main station: shop fronts, signs, letters, timetables, the metal of the roofs. Drawn here; plain lettering
// and invented names (src/core/names.ts), nobody's emblem. Two materials on it with the shader program of the Christmas markets:
// up on the platforms the lamps come on in the evening, down in the passage they burn all day.
import * as THREE from 'three';
import { businessName } from '../../core/names';
import { glowMaterial } from '../market/look';
import type { Rect } from '../market/shape';
import { DATA, PLATFORMS } from './plan';

const SIZE = 2048;
type Box = readonly [number, number, number, number];
const rect = ([x, y, w, h]: Box): Rect => [(x + 1) / SIZE, 1 - (y + h - 1) / SIZE, (x + w - 1) / SIZE, 1 - (y + 1) / SIZE];
const [FRONT_W, FRONT_H, FRONTS] = [336, 240, 132];
const [NAME_W, ROW, NAMES] = [680, 64, FRONTS + 2 * FRONT_H + 4];
const GLYPHS = NAMES + 4 * ROW + 4;
const WRITTEN = GLYPHS + 100;
/** Under the posters: the two tracks of every platform, as over the ways up. */
const PAIRS = 1920;
const PAIR_W = 256;
const TILES = WRITTEN + 2 * ROW + 4;
const POSTERS = TILES + 260;
const WORDS = ['Abfahrt', 'Zu den Zügen', 'Ausgang', 'Nicht einsteigen', 'Schließfächer', 'Reiseauskunft', 'Telefon', 'Fahrkarten', 'Aufzug', 'Außer Betrieb', 'Gleis', 'Nichtraucher', 'Service', 'Stadtbahn', 'Raucher', 'Fahrplan'] as const;
export type Word = (typeof WORDS)[number];
const AT = {
  white: [0, 0, 32, 32], slats: [0, TILES, 256, 256], concrete: [260, TILES, 256, 256], tiled: [520, TILES, 256, 256], gravel: [780, TILES, 256, 256],
  pane: [1040, TILES, 128, 256], departures: [1172, TILES, 180, 256], arrivals: [1356, TILES, 180, 256], steel: [1540, TILES, 128, 256], lockers: [1672, TILES, 256, 256],
  board: [0, 64, 900, 64], sections: [904, 64, 320, 64], ribs: [40, 0, 120, 32],
} as const satisfies Record<string, Box>;
const CHARS = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜabcdefghijklmnopqrstuvwxyzäöüß.,-/:!'()+·";
const glyphAt = (c: string): Box => {
  const i = Math.max(0, CHARS.indexOf(c));
  return [(i % 64) * 32, GLYPHS + Math.floor(i / 64) * 48, 32, 48];
};
/** Invented, as everything on them. */
const ADS = [['Winter', 'im Hofgarten', '#1c3f66', '#e9f2f8'], ['Kaffee', 'im Stehen', '#4a2a18', '#f1dcae'], ['Schönes', 'Wochenende', '#d9a21b', '#22211f'], ['Theater', 'am Gleis', '#3a1f4c', '#f2c5d8'], ['Wohnen', 'am Strom', '#2f6b4a', '#f3f1e6'], ['Hör hin!', 'Rhein-Radio', '#e0531f', '#fff6e6'], ['Ab ans', 'Meer', '#0f6f86', '#e7fbff'], ['Zeitung', 'von morgen', '#efece2', '#1b1c1e']] as const;

export const PICTURE = {
  ...(Object.fromEntries(Object.entries(AT).map(([k, v]) => [k, rect(v)])) as Record<keyof typeof AT, Rect>),
  front: (i: number): Rect => rect([(i % 6) * (FRONT_W + 4), FRONTS + Math.floor(i / 6) * FRONT_H, FRONT_W, FRONT_H]),
  name: (i: number): Rect => rect([(i % 3) * NAME_W, NAMES + Math.floor(i / 3) * ROW, NAME_W, ROW]),
  word: (w: Word): Rect => rect([(WORDS.indexOf(w) % 8) * 256, WRITTEN + Math.floor(WORDS.indexOf(w) / 8) * ROW, 256, ROW]),
  glyph: (c: string): Rect => rect(glyphAt(c)),
  poster: (i: number): Rect => rect([(i % ADS.length) * 164, POSTERS, 160, 220]),
  posters: ADS.length,
  tracks: (platform: number): Rect => rect([(platform % 8) * PAIR_W, PAIRS, PAIR_W, ROW]),
  /** Letter of a section of the platforms: 0 = A. */
  section: (i: number): Rect => rect([904 + Math.min(4, Math.max(0, i)) * 64, 64, 64, 64]),
};

function paint(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const p = c.getContext('2d')!;
  let seed = 23;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grey = (v: number, a = 1): string => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
  const inside = ([x, y, w, h]: Box, ground: string, draw: (w: number, h: number) => void): void => {
    p.save();
    p.beginPath();
    p.rect(x, y, w, h);
    p.clip();
    p.translate(x, y);
    p.fillStyle = ground;
    p.fillRect(0, 0, w, h);
    draw(w, h);
    p.restore();
  };
  const fill = (colour: string, x: number, y: number, w: number, h: number): void => {
    p.fillStyle = colour;
    p.fillRect(x, y, w, h);
  };
  const round = (colour: string, x: number, y: number, rx: number, ry = rx): void => {
    p.fillStyle = colour;
    p.beginPath();
    p.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, 7);
    p.fill();
  };
  const fit = (text: string, w: number, most: number): void => {
    let size = most;
    do p.font = `700 ${size}px Arial, Helvetica, sans-serif`;
    while (p.measureText(text).width > w && --size > 12);
  };
  const write = (text: string, x: number, y: number, w: number, most: number, ink: string): void => {
    p.fillStyle = ink;
    fit(text, w, most);
    p.fillText(text, x, y);
  };
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  fill('#fff', 0, 0, SIZE, SIZE);
  for (let x = AT.ribs[0]; x < AT.ribs[0] + AT.ribs[2]; x += 10) fill('#9a9a96', x + 6, 0, 4, 32);

  const COLOURS = ['#c8281e', '#e2c22e', '#2d62a8', '#3c8a4c', '#d86a1e', '#f1efe8', '#7a3f8c', '#1f2a36', '#d98ab0', '#6fb6c8'];
  const any = (list: readonly string[]): string => list[Math.floor(rnd() * list.length)]!;
  /** The room behind the pane: ceiling with its lamps, back wall, floor. */
  const room = (wall: string, floor: string, w: number, h: number): void => {
    const g = p.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fffdf2');
    g.addColorStop(0.2, wall);
    g.addColorStop(1, wall);
    fill('#d9d6cc', 0, 0, w, 34);
    p.fillStyle = g;
    p.fillRect(18, 30, w - 36, h - 76);
    p.fillStyle = floor;
    p.beginPath();
    p.moveTo(0, h);
    p.lineTo(18, h - 48);
    p.lineTo(w - 18, h - 48);
    p.lineTo(w, h);
    p.fill();
    for (let i = 0; i < 6; i++) fill('#ffffff', 26 + (i * (w - 52)) / 6, 12, (w - 52) / 6 - 14, 7);
  };
  /** Boards on the back wall, filled with things: width, least and greatest height. */
  const shelves = (x: number, y: number, w: number, h: number, n: number, board: string, thing: (x: number, y: number, room: number) => number): void => {
    for (let i = 0; i < n; i++) {
      const foot = y + ((i + 1) * h) / n;
      fill('rgba(0,0,0,.25)', x, foot - h / n, w, 5);
      for (let q = x + 2; q < x + w - 5; ) q += thing(q, foot, h / n - 5);
      fill(board, x, foot, w, 3);
    }
  };
  const counter = (h: number, top: string, front: string, w: number): void => {
    fill(front, 8, h - 78, w - 16, 78);
    fill(top, 4, h - 84, w - 8, 9);
    fill('rgba(0,0,0,.35)', 8, h - 12, w - 16, 12);
  };
  const box = (x: number, y: number, r: number, least: number, wide: number): number => {
    const [w, hi] = [wide * (0.6 + rnd() * 0.7), r * (least + (1 - least) * rnd())];
    fill(any(COLOURS), x, y - hi, w, hi);
    fill('rgba(255,255,255,.5)', x + 1, y - hi * 0.7, w - 2, Math.max(1, hi * 0.18));
    return w + 1;
  };
  const LOOKS: Record<string, (w: number, h: number) => void> = {
    bakery: (w, h) => {
      room('#e8d3a6', '#6b4a2c', w, h);
      shelves(30, 44, w - 60, 90, 3, '#7a4c22', (x, y) => (round(any(['#a8652a', '#c4853c', '#8a4f1e']), x + 9, y - 7, 10, 7), fill('rgba(255,235,190,.5)', x + 4, y - 11, 8, 2), 20));
      counter(h, '#efe9dc', '#8a5426', w);
      fill('#fff3d2', 14, h - 72, w - 28, 34);
      for (let x = 22; x < w - 20; x += 13) round(any(['#c88a3e', '#e0b26a', '#9a5a26', '#d8c3a0']), x, h - 47, 6, 4.5);
      for (let x = 22; x < w - 20; x += 17) round(any(['#b3261e', '#e8d9b0', '#5a3018', '#e6b84a']), x, h - 62, 7, 4);
    },
    flowers: (w, h) => {
      room('#cfe0c4', '#5c6b58', w, h);
      for (let k = 0; k < 5; k++) for (let x = 14 + (k % 2) * 12; x < w - 8; x += 26) {
        const y = 74 + k * 36;
        fill(any(['#4a4f52', '#2f3b34', '#8a8f90']), x - 9, y, 18, 26);
        for (let i = 0; i < 16; i++) round(i < 6 ? '#3c7a3a' : any(['#d8304a', '#f0c530', '#f4f1ea', '#e07ab0', '#7a4fb0', '#e8762c']), x - 13 + rnd() * 26, y - 20 + rnd() * 20, 3.6);
      }
    },
    press: (w, h) => {
      room('#eceae2', '#5a5c5e', w, h);
      shelves(14, 34, w - 28, h - 64, 6, '#55585a', (x, y, r) => {
        fill(any(COLOURS), x, y - r, 17, r);
        fill('rgba(255,255,255,.9)', x + 1.5, y - r + 2, 14, 5);
        round('rgba(240,205,175,.9)', x + 9, y - r * 0.4, 4, 5);
        return 18.5;
      });
    },
    snack: (w, h) => {
      room('#f0c24a', '#7a3a22', w, h);
      for (let i = 0; i < 4; i++) {
        fill('#22211f', 28 + i * 74, 40, 64, 42);
        for (let k = 0; k < 4; k++) fill('#f4efe0', 33 + i * 74, 47 + k * 8, 34 + rnd() * 8, 2.6), fill('#f0c22e', 80 + i * 74, 47 + k * 8, 8, 2.6);
      }
      fill('#8e9294', 40, 96, w - 80, 58);
      for (let i = 0; i < 9; i++) fill(any(['#8a3a1a', '#a8562a', '#6e2c14']), 60 + i * 24, 132, 18, 6);
      fill('rgba(255,140,40,.8)', 54, 141, w - 108, 4);
      counter(h, '#d9dcdc', '#b3261e', w);
    },
    books: (w, h) => {
      room('#dcc7a0', '#6e4b30', w, h);
      shelves(22, 36, w - 44, 128, 5, '#6b4526', (x, y, r) => box(x, y, r, 0.72, 6));
      for (let i = 0; i < 3; i++) {
        fill('#7a5030', 22 + i * 104, h - 58, 88, 58);
        for (let k = 0; k < 5; k++) fill(any(COLOURS), 27 + i * 104 + k * 16, h - 66 - rnd() * 10, 14, 14);
      }
    },
    travel: (w, h) => {
      room('#e9ecec', '#6a6d6f', w, h);
      shelves(20, 36, w * 0.56, h - 74, 5, '#8c9092', (x, y, r) => box(x, y, r, 0.5, 13));
      fill('#2a3b48', w * 0.66, 40, w * 0.28, h - 60);
      fill('#d8f0f6', w * 0.68, 46, w * 0.24, h - 74);
      for (let k = 0; k < 5; k++) for (let x = w * 0.69; x < w * 0.9; x += 9) fill(any(['#c8281e', '#e2872e', '#3c8a4c', '#f4f3ee', '#2d62a8']), x, 58 + k * 28, 6.5, 22);
    },
    coffee: (w, h) => {
      room('#b98f62', '#3b2718', w, h);
      fill('#241710', 30, 40, 130, 62);
      for (let k = 0; k < 6; k++) fill('#f3e6cc', 38, 48 + k * 9, 74 + rnd() * 20, 2.8), fill('#f3e6cc', 142, 48 + k * 9, 12, 2.8);
      fill('#b9bdbe', 190, 88, 96, 66);
      fill('#7d8284', 196, 112, 84, 6);
      for (let i = 0; i < 9; i++) round('#f4f1ea', 202 + i * 10, 84, 5, 4);
      counter(h, '#d8b98a', '#4a2a18', w);
      for (let i = 0; i < 7; i++) round(any(['#8a4f1e', '#5a3018', '#e8d9b0']), 40 + i * 22, h - 90, 8, 5);
    },
    pharmacy: (w, h) => {
      room('#f3f4f0', '#8f9694', w, h);
      shelves(20, 38, w - 40, 112, 5, '#c9cdcb', (x, y, r) => {
        const v = 10 + rnd() * 8;
        fill(any(['#f8f8f4', '#dfe9ee', '#f3e3e0', '#e4efe2']), x, y - r * 0.75, v, r * 0.75);
        fill(any(['#2d62a8', '#b3261e', '#3c8a4c']), x, y - r * 0.5, v, 3);
        return v + 1.5;
      });
      counter(h, '#e4e6e3', '#a9aeac', w);
    },
    sweets: (w, h) => {
      room('#f6d5e2', '#8a4a62', w, h);
      shelves(20, 38, w - 40, h - 86, 5, '#ffffff', (x, y, r) => {
        const colour = any(['#d8304a', '#f0c530', '#4aa85a', '#e8762c', '#7a4fb0', '#5a3018']);
        fill('rgba(255,255,255,.75)', x, y - r * 0.9, 22, r * 0.9);
        for (let i = 0; i < 14; i++) round(colour, x + 3 + rnd() * 16, y - 3 - rnd() * r * 0.6, 3);
        return 25;
      });
    },
    shoes: (w, h) => {
      room('#d2d3cf', '#54575a', w, h);
      for (let k = 0; k < 6; k++) for (let x = 24; x < 170; x += 9) round('#8f8250', x, 50 + k * 15, 2.6), fill('#b8a868', x - 1, 50 + k * 15, 2, 10);
      shelves(186, 40, w - 210, 116, 4, '#7a5030', (x, y) => (fill(any(['#22211f', '#5a3018', '#7a2a1c']), x, y - 7, 20, 7), fill('#22211f', x, y - 15, 9, 9), 24));
      counter(h, '#8f8a7c', '#5a4a38', w);
    },
    photo: (w, h) => {
      room('#f4ead6', '#6b6e70', w, h);
      for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) {
        const [x, y] = [26 + i * 48, 42 + k * 42];
        fill('#ffffff', x, y, 42, 34);
        fill(any(['#6fa8d8', '#d8a26a', '#7aa86a', '#c86a5a']), x + 3, y + 3, 36, 16);
        fill(any(['#3c6a3a', '#8a6a4a', '#d8c8a0']), x + 3, y + 19, 36, 12);
      }
      counter(h, '#d9dcdc', '#d06a14', w);
      for (let i = 0; i < 6; i++) fill('#22211f', 30 + i * 48, h - 100, 26, 16), round('#6a7076', 43 + i * 48, h - 92, 6);
    },
    tickets: (w, h) => {
      room('#dfe4ea', '#8f9498', w, h);
      for (let i = 0; i < 4; i++) {
        const x = 24 + i * 76;
        fill('#12479b', x, 44, 60, 18);
        write(String(i + 1), x + 30, 54, 40, 16, '#ffffff');
        fill('#c8d6de', x + 2, 70, 56, 84);
        round('#caa184', x + 30, 104, 9, 11);
        fill('#28344a', x + 14, 116, 32, 38);
        fill('#d9dcd9', x - 6, 154, 72, 8);
        fill('#7f858a', x - 2, 162, 64, 60);
      }
    },
  };
  DATA.shops.forEach((q, i) => {
    inside([(i % 6) * (FRONT_W + 4), FRONTS + Math.floor(i / 6) * FRONT_H, FRONT_W, FRONT_H], '#ddd', LOOKS[q.look] ?? LOOKS.travel!);
    inside([(i % 3) * NAME_W, NAMES + Math.floor(i / 3) * ROW, NAME_W, ROW], q.colour, (w, h) => write(businessName({ id: q.id, type: q.type, invented: q.name }), w / 2, h / 2 + 3, w - 40, 44, '#ffffff'));
  });

  fill('#000', 0, GLYPHS, SIZE, 96);
  [...CHARS].forEach((g) => {
    const [x, y, w, h] = glyphAt(g);
    p.font = '700 42px "Arial Narrow", Arial, sans-serif';
    p.fillStyle = '#fff';
    p.save();
    p.translate(x + w / 2, y + h / 2 + 2);
    const wide = p.measureText(g).width;
    if (wide > w - 4) p.scale((w - 4) / wide, 1);
    p.fillText(g, 0, 0);
    p.restore();
  });
  WORDS.forEach((w, i) => inside([(i % 8) * 256, WRITTEN + Math.floor(i / 8) * ROW, 256, ROW], w === 'Ausgang' || w === 'Abfahrt' || w === 'Fahrplan' ? '#f2f1ea' : '#12479b', (a, b) => write(w, a / 2, b / 2 + 2, a - 20, 40, w === 'Ausgang' || w === 'Abfahrt' || w === 'Fahrplan' ? '#16181a' : '#ffffff')));
  inside(AT.board, '#17317a', (w, h) => write(DATA.board, w / 2, h / 2 + 3, w - 40, 52, '#ffffff'));

  PLATFORMS.forEach((o, i) => inside([(i % 8) * PAIR_W, PAIRS, PAIR_W, ROW], '#12479b', (w, h) => write(o.tracks.split(';').slice(0, 2).join(' + '), w / 2, h / 2 + 3, w - 12, 56, '#ffffff')));
  [...'ABCDE'].forEach((c, i) => inside([904 + i * 64, 64, 64, 64], '#17317a', (w, h) => write(c, w / 2, h / 2 + 3, w, 54, '#ffffff')));

  // metal of the soffits, 2.2 m each way: strips with a dark gap, streaked by the years
  inside(AT.slats, '#b9bab6', (w, h) => {
    for (let i = 0; i < 16; i++) {
      fill(grey(176 + rnd() * 44), 0, i * 16, w, 15);
      fill(grey(70), 0, i * 16 + 13.5, w, 2.5);
      fill('rgba(255,255,255,.35)', 0, i * 16, w, 1.4);
    }
    for (let i = 0; i < 90; i++) fill(`rgba(60,52,40,${rnd() * 0.1})`, rnd() * w, rnd() * h, 20 + rnd() * 60, 3 + rnd() * 14);
  });
  inside(AT.concrete, '#c3c0b8', (w, h) => {
    for (let i = 0; i < 1500; i++) fill(grey(90 + rnd() * 160, 0.16), rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3);
    for (let i = 0; i < 26; i++) fill(`rgba(70,60,46,${0.03 + rnd() * 0.09})`, rnd() * w, 0, 1 + rnd() * 5, h * (0.2 + rnd() * 0.8));
    for (const y of [0, h / 2]) fill(grey(80, 0.5), 0, y, w, 1.5);
    const g = p.createLinearGradient(0, h - 50, 0, h);
    g.addColorStop(0, 'rgba(40,34,28,0)');
    g.addColorStop(1, 'rgba(40,34,28,.45)');
    p.fillStyle = g;
    p.fillRect(0, h - 50, w, 50);
  });
  // small white tiles with two grey stripes: the service cabins
  inside(AT.tiled, '#a9aaa6', () => {
    for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) fill(j === 7 || j === 9 ? grey(110 + rnd() * 14) : grey(226 + rnd() * 24), i * 12.8 + 0.6, j * 12.8 + 0.6, 11.6, 11.6);
  });
  inside(AT.gravel, '#77756e', (w, h) => {
    for (let i = 0; i < 5000; i++) fill(grey(60 + rnd() * 130, 0.45), rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  });
  // frosted glass in steel, three panes high
  inside(AT.pane, '#e9eef0', (w, h) => {
    const g = p.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f6fafb');
    g.addColorStop(1, '#cfd9de');
    p.fillStyle = g;
    p.fillRect(0, 0, w, h);
    p.fillStyle = '#3f4548';
    for (const x of [0, w - 7]) p.fillRect(x, 0, 7, h);
    for (const y of [0, h / 3 - 2, (2 * h) / 3 - 2, h - 6]) p.fillRect(0, y, w, 6);
  });
  // brushed sheet
  inside(AT.steel, '#a9aaa6', (w, h) => {
    for (let x = 0; x < w; x++) fill(grey(140 + 60 * Math.sin((x / w) * Math.PI) ** 2 + rnd() * 18), x, 0, 1, h);
  });
  inside(AT.lockers, '#8e9496', (w, h) => {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
      const [x, y] = [(i * w) / 6 + 2, (j * h) / 4 + 2];
      fill('#c4932a', x, y, w / 6 - 4, h / 4 - 4);
      fill('#e2b84a', x, y, w / 6 - 4, 2);
      fill('#3a3d40', x + w / 6 - 14, y + 26, 6, 10);
    }
  });
  for (const [at, colour, title] of [[AT.departures, '#f0cf2e', 'Abfahrt'], [AT.arrivals, '#f4f3ee', 'Ankunft']] as const) inside(at, colour, (w, h) => {
    write(title, w / 2, 20, w - 20, 28, '#16181a');
    for (let k = 0; k < 3; k++) for (let y = 42; y < h - 8; y += 6) fill((y - 42) % 48 < 6 ? '#16181a' : 'rgba(22,24,26,.5)', 10 + k * 56, y, (y - 42) % 48 < 6 ? 22 : 30 + ((y * 7 + k * 13) % 17), 2.4);
  });
  ADS.forEach(([a, b, ground, ink], i) => inside([i * 164, POSTERS, 160, 220], ground, (w, h) => {
    for (let k = 0; k < 9; k++) round(`${ink}55`, rnd() * w, h * (0.35 + rnd() * 0.45), 8 + rnd() * 30, 6 + rnd() * 26);
    write(a, w / 2, 32, w - 16, 36, ink);
    write(b, w / 2, h - 28, w - 16, 26, ink);
  }));
  return c;
}

let made: { up: THREE.MeshStandardMaterial; down: THREE.MeshStandardMaterial } | null = null;
/** `up`: under the roofs, lit by night; `down`: hall and passage, always lit. */
export function mainStationMaterials(night: { value: number }, anisotropy: number): NonNullable<typeof made> {
  if (made) return made;
  const map = new THREE.CanvasTexture(paint());
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return (made = { up: glowMaterial('main station', map, night), down: glowMaterial('main station below', map, { value: 1 }) });
}
