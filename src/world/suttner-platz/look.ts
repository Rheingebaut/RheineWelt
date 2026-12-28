// The one picture of the square behind the station: stone, windows, mirrored glass, paving, granite, lettering. Drawn here, nobody's
// emblem, nobody's photograph. Its material has the shader program of the Christmas markets, glass and water that of the shelters.
import * as THREE from 'three';
import { glowMaterial } from '../market/look';
import type { Rect } from '../market/shape';
import { LOOK } from './plan';

const SIZE = 1024;
type Box = readonly [number, number, number, number];
const rect = ([x, y, w, h]: Box): Rect => [(x + 1) / SIZE, 1 - (y + h - 1) / SIZE, (x + w - 1) / SIZE, 1 - (y + 1) / SIZE];
const AT = {
  white: [0, 0, 16, 16], stone: [0, 20, 256, 128], window: [260, 20, 256, 128], blinds: [520, 20, 256, 128], shop: [780, 20, 240, 128],
  paving: [0, 152, 256, 256], mirror: [260, 152, 512, 256], granite: [776, 152, 128, 128], steel: [908, 152, 112, 128], leaves: [776, 284, 128, 124], panel: [908, 284, 112, 124],
  face: [0, 412, 256, 256],
} as const satisfies Record<string, Box>;
const WORDS = LOOK.signs.map((s) => s.word);
export const PICTURE = {
  ...(Object.fromEntries(Object.entries(AT).map(([k, v]) => [k, rect(v)])) as Record<keyof typeof AT, Rect>),
  word: (w: string): Rect => rect([260, 412 + Math.max(0, WORDS.indexOf(w)) * 52, 512, 48]),
};

function paint(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const p = c.getContext('2d')!;
  let seed = 71;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fill = (colour: string, x: number, y: number, w: number, h: number): void => {
    p.fillStyle = colour;
    p.fillRect(x, y, w, h);
  };
  const inside = ([x, y, w, h]: Box, ground: string, draw: (w: number, h: number) => void): void => {
    p.save();
    p.beginPath();
    p.rect(x, y, w, h);
    p.clip();
    p.translate(x, y);
    fill(ground, 0, 0, w, h);
    draw(w, h);
    p.restore();
  };
  const specks = (w: number, h: number, n: number, a: number): void => {
    for (let i = 0; i < n; i++) fill(rnd() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(30,20,10,${a})`, rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  };
  const slope = (w: number, h: number, stops: readonly (readonly [number, string])[]): void => {
    const g = p.createLinearGradient(0, 0, w * 0.4, h);
    for (const [at, colour] of stops) g.addColorStop(at, colour);
    p.fillStyle = g;
    p.fillRect(0, 0, w, h);
  };
  fill('#fff', 0, 0, SIZE, SIZE);
  // plates of stone, 1.2 by 0.6 m
  inside(AT.stone, '#c4ab93', (w, h) => {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const v = 0.93 + rnd() * 0.12;
      fill(`rgb(${(196 * v) | 0},${(171 * v) | 0},${(147 * v) | 0})`, i * 64, j * 32, 63, 31);
    }
    specks(w, h, 900, 0.07);
    for (let j = 0; j < 4; j++) fill('rgba(70,50,36,.55)', 0, j * 32 + 31, w, 1);
    for (let i = 0; i < 4; i++) fill('rgba(70,50,36,.55)', i * 64 + 63, 0, 1, h);
  });
  // three panes in white frames; the lower one with its blinds half down
  for (const [at, down] of [[AT.window, false], [AT.blinds, true]] as const) inside(at, '#e9e9e4', (_, h) => {
    for (let i = 0; i < 3; i++) {
      p.save();
      p.translate(10 + i * 82, 9);
      slope(70, h - 18, [[0, '#8ea6b8'], [0.45, '#4d6070'], [0.55, '#33424e'], [1, '#1f2a32']]);
      p.fillStyle = '#e9e9e4';
      p.fillRect(70, -9, 40, h);
      if (down) for (let y = 0; y < 34 + i * 18; y += 4) fill(y % 8 ? '#cfcdc4' : '#b9b7ae', 0, y, 70, 4);
      fill('#dcdcd6', 0, 30, 70, 4);
      p.restore();
    }
  });
  // glass of the ground floor, dark, with something of the rooms behind it
  inside(AT.shop, '#26302f', (w, h) => {
    slope(w, h, [[0, '#5d6c70'], [0.35, '#39464a'], [1, '#1d2424']]);
    for (let i = 0; i < 24; i++) fill(['rgba(196,176,140,.28)', 'rgba(120,140,150,.3)', 'rgba(140,96,76,.24)', 'rgba(210,206,194,.26)'][i % 4]!, rnd() * w, h * (0.35 + rnd() * 0.45), 5 + rnd() * 16, 5 + rnd() * 26);
    for (const x of [0, w / 2 - 3, w - 6]) fill('#d9dad5', x, 0, 6, h);
    fill('#d9dad5', 0, 26, w, 4);
  });
  // long grey slabs, four square metres and eight more; a darker line of small stones on two sides
  inside(AT.paving, '#a19c94', (w, h) => {
    for (let j = 0; j < 12; j++) for (let i = -1; i < 7; i++) {
      const v = 142 + rnd() * 26;
      fill(`rgb(${v | 0},${(v * 0.975) | 0},${(v * 0.93) | 0})`, i * 42.7 + (j % 2) * 21.3, j * 21.33, 41.5, 20.2);
    }
    specks(w, h, 2200, 0.06);
    for (const [x, y, a, b] of [[0, 0, w, 9], [0, 0, 9, h]] as const) {
      fill('#6d6861', x, y, a, b);
      for (let k = 0; k < 260; k += 9) fill('#837d74', a > b ? k : 1, a > b ? 1 : k, 7, 7);
    }
  });
  // the wall of mirrors: sky with clouds, below it the dark houses across the square, in panes of 1.4 m
  inside(AT.mirror, '#7ea2c4', (w, h) => {
    slope(w, h, [[0, '#4d7fb4'], [0.5, '#86acca'], [1, '#a9c0cf']]);
    for (let i = 0; i < 70; i++) {
      const [x, y, r] = [rnd() * w, h * (0.1 + rnd() * 0.42), 12 + rnd() * 34];
      p.fillStyle = `rgba(236,241,244,${0.1 + rnd() * 0.18})`;
      p.beginPath();
      p.ellipse(x, y, r * 1.6, r * 0.5, 0, 0, 7);
      p.fill();
    }
    for (let i = 0, x = 0; x < w; i++) {
      const [wide, high] = [40 + rnd() * 60, h * (0.28 + 0.2 * Math.abs(Math.sin(i * 1.3)))];
      fill('rgba(74,66,60,.82)', x, h - high, wide, high);
      for (let y = h - high + 8; y < h; y += 13) for (let q = x + 5; q < x + wide - 6; q += 11) fill('rgba(140,160,176,.5)', q, y, 7, 6);
      x += wide;
    }
    for (let j = 0; j < 12; j++) for (let i = 0; i < 21; i++) fill(rnd() < 0.5 ? `rgba(255,255,255,${rnd() * 0.12})` : `rgba(10,30,50,${rnd() * 0.16})`, (i * w) / 21, (j * h) / 12, w / 21, h / 12);
    for (let i = 0; i <= 21; i++) fill('#38444e', (i * w) / 21 - 1, 0, 2, h);
    for (let j = 0; j <= 12; j++) fill('#38444e', 0, (j * h) / 12 - 1, w, 2);
  });
  inside(AT.granite, '#a7a299', (w, h) => {
    specks(w, h, 1800, 0.16);
    fill('rgba(50,46,40,.5)', 0, 0, w, 1.5);
    fill('rgba(50,46,40,.5)', 0, 0, 1.5, h);
  });
  inside(AT.steel, '#b9bcbd', (w, h) => {
    for (let i = 0; i < 260; i++) fill(rnd() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(60,66,70,.05)', rnd() * w - 20, rnd() * h, 20 + rnd() * 50, 1);
  });
  inside(AT.leaves, '#3d4a26', (w, h) => {
    for (let i = 0; i < 700; i++) {
      p.strokeStyle = ['#5c7034', '#7c8a44', '#46552a', '#93854a'][i % 4]!;
      p.lineWidth = 1 + rnd() * 2;
      const [x, y, a] = [rnd() * w, rnd() * h, rnd() * 6.3];
      p.beginPath();
      p.moveTo(x, y);
      p.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 9);
      p.stroke();
    }
  });
  // white sheet of the arches, in panels
  inside(AT.panel, '#e4e3dd', (w, h) => {
    specks(w, h, 120, 0.05);
    for (const y of [0, h / 2]) fill('rgba(90,90,86,.6)', 0, y, w, 1.6);
    fill('rgba(90,90,86,.6)', 0, 0, 1.6, h);
  });
  // face of the clock: strokes on dark glass
  inside(AT.face, '#51697e', (w) => {
    slope(w, w, [[0, '#7d9db8'], [1, '#41586b']]);
    p.translate(w / 2, w / 2);
    for (let i = 0; i < 12; i++) {
      p.save();
      p.rotate((i * Math.PI) / 6);
      fill('#f6f6f2', i % 3 ? -5 : -8, -118, i % 3 ? 10 : 16, i % 3 ? 26 : 34);
      p.restore();
    }
  });
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  WORDS.forEach((word, i) => inside([260, 412 + i * 52, 512, 48], '#e9e8e2', (w, h) => {
    p.font = '700 34px Arial, Helvetica, sans-serif';
    p.fillStyle = '#26292b';
    p.fillText(word, w / 2, h / 2 + 2, w - 24);
  }));
  return c;
}

export interface Materials {
  solid: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
}
let made: Materials | null = null;
export function materials(night: { value: number }, anisotropy: number): Materials {
  if (made) return made;
  const map = new THREE.CanvasTexture(paint());
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  // the same settings as the glass of the bus shelters (dressing/materials.ts): no program of its own
  const clear = { transparent: true, side: THREE.DoubleSide, depthWrite: false } as const;
  made = {
    solid: glowMaterial('suttner platz', map, night),
    glass: new THREE.MeshStandardMaterial({ ...clear, color: 0xcfe0db, opacity: 0.2, roughness: 0.06 }),
    water: new THREE.MeshStandardMaterial({ ...clear, color: 0x3c4a28, opacity: 0.8, roughness: 0.18, envMapIntensity: 0.35 }),
  };
  made.glass.name = 'suttner platz glass';
  made.water.name = 'suttner platz water';
  return made;
}
