// The one picture of the underground: walls, floors and ceilings, boards, signs, letters. Drawn here; plain lettering, nobody's
// emblem. It uses the shader program of the Christmas markets, but its lamps are on by day and by night.
import * as THREE from 'three';
import { glowMaterial } from '../market/look';
import type { Rect } from '../market/shape';
import { ENTRANCES, STATIONS } from './plan';

const SIZE = 2048;
type Box = readonly [number, number, number, number];
const rect = ([x, y, w, h]: Box): Rect => [(x + 1) / SIZE, 1 - (y + h - 1) / SIZE, (x + w - 1) / SIZE, 1 - (y + 1) / SIZE];
const ROW = 64;
/** What else is written. */
const WORDS = ['Ausgang', 'Zu den Zügen', 'Gleis 1', 'Gleis 2', 'Gleis 3', 'Gleis 4', 'Aufzug', 'Stadtbahn', 'Bäckerei', 'Blumen', 'Presse', 'Imbiss', 'Bücher', 'Reisebedarf', 'Konrad-Adenauer-Platz', 'Bertha-von-Suttner-Platz', 'Nächste Abfahrten', 'Notruf', 'Feuerlöscher', 'Zu den Bahnsteigen', 'Zugang geschlossen'] as const;
export type Word = (typeof WORDS)[number];

/** Names that only a closed stair has: they stand where the picture has room left. */
const SHUT = [...new Set(ENTRANCES.map((s) => s.name))].filter((n) => !STATIONS.some((s) => s.name === n));
const shutAt = (i: number): Box => (i < 4 ? [1024 + (i % 2) * 512, Math.floor(i / 2) * ROW, 512, ROW] : [1360, POSTERS + (i - 4) * ROW, 512, ROW]);

/** Pixels from the top left: x, y, width, height. */
const AT = {
  white: [0, 0, 32, 32], ribs: [40, 0, 88, 32], u: [136, 0, 120, 120], map: [272, 0, 120, 120], clock: [400, 0, 120, 120],
  sleeper: [528, 0, 256, 60], escape: [528, 64, 128, 60], steel: [800, 0, 128, 124], info: [664, 64, 60, 60], fire: [732, 64, 60, 60], times: [936, 0, 88, 120],
  cast: [0, 128, 1024, 512], rings: [1024, 128, 1024, 512], bed: [0, 640, 512, 512], lid: [512, 640, 512, 512],
  tiles: [1024, 640, 256, 256], slabs: [1280, 640, 256, 256], gravel: [1536, 640, 256, 256], studs: [1792, 640, 256, 256],
  slats: [1024, 896, 256, 256], pale: [1280, 896, 256, 256], panel: [1536, 896, 256, 256], granite: [1792, 896, 256, 256],
} as const satisfies Record<string, Box>;
const NAMES = 1152;
const BANDS = NAMES + 3 * ROW;
const WRITTEN = BANDS + 3 * ROW;
const GLYPHS = WRITTEN + 3 * ROW;
const POSTERS = GLYPHS + 96;
const nameAt = (from: number, i: number): Box => [(i % 4) * 512, from + Math.floor(i / 4) * ROW, 512, ROW];
/** The band without a name comes last. */
const BLANK = 11;
const CHARS = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜabcdefghijklmnopqrstuvwxyzäöüß.,-/:!'()+";
const glyphAt = (c: string): Box => {
  const i = Math.max(0, CHARS.indexOf(c));
  return [(i % 64) * 32, GLYPHS + Math.floor(i / 64) * 48, 32, 48];
};
/** Invented, as everything on them. */
const ADS = [['Lebensretter', 'gesucht!', 'Spende Blut.', '#b3261e', '#f6efe4'], ['Eis & heiß', 'Winterabend', 'am Hofgarten', '#1c3f66', '#e9f2f8'], ['Röstkontor', 'Kaffee wie', 'zu Hause', '#4a2a18', '#f1dcae'], ['Umsteigen!', 'Monatskarte', 'im Abo', '#d9a21b', '#22211f'], ['Theater', 'im Keller', 'täglich 20 Uhr', '#3a1f4c', '#f2c5d8'], ['Wohnen', 'am Strom', 'Musterhaus offen', '#2f6b4a', '#f3f1e6'], ['Rhein-Radio', 'Hör hin!', 'rund um die Uhr', '#e0531f', '#fff6e6'], ['Zoohaus', 'Alles fürs', 'Aquarium', '#0f6f86', '#e7fbff']] as const;
const posterAt = (i: number): Box => [(i % ADS.length) * 160, POSTERS, 156, 220];
const stationAt = (station: string): number => Math.max(0, STATIONS.findIndex((s) => s.name === station));

export const PICTURE = {
  ...(Object.fromEntries(Object.entries(AT).map(([k, v]) => [k, rect(v)])) as Record<keyof typeof AT, Rect>),
  name: (station: string): Rect => rect(SHUT.includes(station) ? shutAt(SHUT.indexOf(station)) : nameAt(NAMES, stationAt(station))),
  /** The band with the name along the wall behind the track, and the same without a name. */
  band: (station: string): Rect => rect(nameAt(BANDS, stationAt(station))),
  blank: rect([BLANK % 4 * 512 + 100, BANDS + Math.floor(BLANK / 4) * ROW, 300, ROW]),
  word: (w: string): Rect => {
    const i = Math.max(0, WORDS.indexOf(w as Word));
    return rect([(i % 8) * 256, WRITTEN + Math.floor(i / 8) * ROW, 256, ROW]);
  },
  /** White on nothing: the colour of the letter is that of its quad. */
  glyph: (c: string): Rect => rect(glyphAt(c)),
  poster: (i: number): Rect => rect(posterAt(i)),
  posters: ADS.length,
};

function paint(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const p = c.getContext('2d')!;
  let seed = 11;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grey = (v: number, a = 1): string => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
  /** Draws in its own rectangle and nowhere else. */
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
  /** Soft clouds that go on over the left and the right edge. */
  const clouds = (w: number, h: number, n: number, dark: number, light: number, size: number): void => {
    for (let i = 0; i < n; i++) {
      const [x, y, r] = [rnd() * w, rnd() * h, size * (0.4 + rnd())];
      const v = rnd() < 0.6 ? `20,18,15,${dark * rnd()}` : `255,252,244,${light * rnd()}`;
      for (const k of [-w, 0, w]) {
        if (x + k < -r || x + k > w + r) continue;
        const g = p.createRadialGradient(x + k, y, 0, x + k, y, r);
        g.addColorStop(0, `rgba(${v})`);
        g.addColorStop(1, `rgba(${v.slice(0, v.lastIndexOf(','))},0)`);
        p.fillStyle = g;
        p.fillRect(x + k - r, y - r, 2 * r, 2 * r);
      }
    }
  };
  const grain = (w: number, h: number, n: number, a: number, most = 2.4): void => {
    for (let i = 0; i < n; i++) {
      p.fillStyle = rnd() < 0.55 ? `rgba(25,23,20,${rnd() * a})` : `rgba(255,255,250,${rnd() * a * 0.8})`;
      p.fillRect(rnd() * w, rnd() * h, 0.8 + rnd() * most, 0.8 + rnd() * most);
    }
  };
  /** Water has run down here: dark, with lime at its sides, now and then rust. */
  const runs = (w: number, h: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const [x, from, long, wide] = [rnd() * w, rnd() * h * 0.6, h * (0.15 + rnd() * 0.5), 2 + rnd() * 9];
      const colour = ['14,13,11', '230,226,214', '14,13,11', '110,62,30'][Math.floor(rnd() * 4)]!;
      const g = p.createLinearGradient(0, from, 0, from + long);
      g.addColorStop(0, `rgba(${colour},0)`);
      g.addColorStop(0.12, `rgba(${colour},${0.16 + rnd() * 0.26})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      p.fillStyle = g;
      for (let k = 0; k < 4; k++) p.fillRect(x + (rnd() - 0.5) * wide, from + rnd() * long * 0.15, 1 + rnd() * wide * 0.5, long);
    }
  };
  p.fillStyle = '#fff';
  p.fillRect(0, 0, SIZE, SIZE);
  inside(AT.ribs, '#fff', (w) => {
    for (let x = 0; x < w; x += 11) p.fillStyle = '#8c8c88', p.fillRect(x + 6, 0, 5, 32);
  });
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  inside(AT.u, '#12479b', () => {
    p.fillStyle = '#fff';
    p.font = '700 104px Arial, Helvetica, sans-serif';
    p.fillText('U', 60, 66);
  });
  // a plan of the lines: only strokes
  inside(AT.map, '#fbfaf5', (w, h) => {
    p.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      p.strokeStyle = ['#1c5fb0', '#c33b2c', '#2f8a48', '#d79a1c', '#7a4a93', '#3aa0b5'][i % 6]!;
      p.beginPath();
      const y = 18 + i * 10;
      p.moveTo(4, y);
      p.lineTo(30 + rnd() * 20, y);
      p.lineTo(62 + rnd() * 12, 20 + rnd() * 80);
      p.lineTo(w - 5, 14 + rnd() * 90);
      p.stroke();
    }
    p.fillStyle = '#c9ddea';
    p.fillRect(8, h - 12, w - 16, 5);
  });
  // a timetable: small print is only lines
  inside(AT.times, '#f6f4ea', (w, h) => {
    p.fillStyle = '#c5221b';
    p.fillRect(0, 0, w, 12);
    for (let y = 18; y < h - 4; y += 4) for (let k = 0; k < 4; k++) {
      p.fillStyle = grey(30, y % 20 < 4 ? 0.9 : 0.45);
      p.fillRect(4 + k * 21, y, 8 + rnd() * 9, 1.6);
    }
  });
  inside(AT.clock, '#fbfbf7', () => {
    p.translate(60, 60);
    p.fillStyle = '#1c1f22';
    for (let i = 0; i < 60; i++) {
      const [w, l] = i % 5 ? [1.6, 4] : [4.4, 14];
      p.fillRect(-w / 2, -55, w, l);
      p.rotate(Math.PI / 30);
    }
  });
  // a sleeper with its four plates and their screws
  inside(AT.sleeper, '#6e6257', (w, h) => {
    for (let i = 0; i < 90; i++) p.fillStyle = `rgba(${rnd() < 0.5 ? '30,24,18' : '150,138,122'},${rnd() * 0.3})`, p.fillRect(rnd() * w - 30, rnd() * h, 30 + rnd() * 90, 1 + rnd() * 2);
    for (const k of [-0.7175, 0.7175]) {
      const x = w / 2 + (k / 2.5) * w;
      p.fillStyle = '#3e3732';
      p.fillRect(x - 16, 12, 32, 36);
      p.fillStyle = '#8a7f74';
      for (const s of [-12, 12]) for (const y of [20, 40]) p.beginPath(), p.arc(x + s, y, 3.4, 0, 7), p.fill();
      // grease and rust round the rails
      const g = p.createRadialGradient(x, 30, 4, x, 30, 34);
      g.addColorStop(0, 'rgba(70,38,20,.55)');
      g.addColorStop(1, 'rgba(70,38,20,0)');
      p.fillStyle = g;
      p.fillRect(x - 34, 0, 68, h);
    }
  });
  inside(AT.escape, '#0f7a3e', (w, h) => {
    p.fillStyle = '#f4fff6';
    for (const s of [-1, 1]) {
      p.beginPath();
      p.moveTo(w / 2 + s * 58, h / 2);
      p.lineTo(w / 2 + s * 38, h / 2 - 16);
      p.lineTo(w / 2 + s * 38, h / 2 + 16);
      p.fill();
      p.fillRect(w / 2 + (s > 0 ? 8 : -40), h / 2 - 6, 32, 12);
    }
  });
  inside(AT.info, '#f6f5ef', () => {
    p.fillStyle = '#16181a';
    p.font = '700 44px Georgia, serif';
    p.fillText('i', 30, 32);
  });
  inside(AT.fire, '#c21f19', () => {
    p.fillStyle = '#fff';
    p.fillRect(24, 18, 14, 32);
    p.fillRect(27, 10, 8, 8);
    p.fillRect(16, 12, 12, 4);
  });
  // brushed sheet with the lamps in it as pale bars: it has no true reflection
  inside(AT.steel, '#a9aaa6', (w, h) => {
    for (let x = 0; x < w; x++) p.fillStyle = grey(120 + 70 * Math.sin((x / w) * Math.PI) ** 2 + 26 * Math.sin(x * 0.31) + rnd() * 16), p.fillRect(x, 0, 1, h);
    for (const x of [18, 58, 63, 104]) p.fillStyle = 'rgba(255,255,255,.35)', p.fillRect(x, 0, 3, h);
    p.fillStyle = 'rgba(20,20,20,.5)';
    p.fillRect(0, 0, 1.6, h);
  });

  // concrete cast in place, 8 m by 6.4 (from the foot, which is at the bottom): boards of 50 cm, a joint every 8 m, holes of the ties
  inside(AT.cast, '#a19e96', (w, h) => {
    for (let y = 0; y < h; y += 40) for (let x = 0; x < w; x += 256) p.fillStyle = grey(120 + rnd() * 90, 0.18), p.fillRect(x, y, 256, 40);
    clouds(w, h, 260, 0.2, 0.12, 60);
    p.fillStyle = grey(40, 0.32);
    for (let y = 0; y < h; y += 40) p.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 256) p.fillRect(x, 0, 1.6, h);
    p.fillStyle = grey(24, 0.75);
    p.fillRect(0, 0, 5, h);
    for (let y = 60; y < h; y += 160) for (let x = 64; x < w; x += 128) p.beginPath(), p.arc(x, y, 3, 0, 7), p.fill();
    grain(w, h, 5200, 0.2);
    runs(w, h, 46);
    // splashes at the foot
    const g = p.createLinearGradient(0, h - 90, 0, h);
    g.addColorStop(0, 'rgba(24,20,16,0)');
    g.addColorStop(1, 'rgba(24,20,16,.6)');
    p.fillStyle = g;
    p.fillRect(0, h - 90, w, 90);
  });
  // segments: rings of 1 m 14 with their joints one brick apart, pockets of the bolts, a plugged hole in the middle
  inside(AT.rings, '#aaa8a0', (w, h) => {
    const [ring, seg] = [w / 7, h / 3];
    for (let i = 0; i < 7; i++) for (let k = -1; k < 4; k++) {
      const [x, y] = [i * ring, k * seg + (i % 2 ? seg / 2 : 0)];
      p.fillStyle = grey(110 + rnd() * 110, 0.2);
      p.fillRect(x, y, ring, seg);
      p.fillStyle = grey(16, 0.9);
      p.fillRect(x, y, ring, 4.5);
      p.fillRect(x, y, 5, seg);
      p.fillStyle = 'rgba(255,255,250,.28)';
      p.fillRect(x + 5, y + 5, ring - 5, 1.5);
      p.fillRect(x + 5, y + 5, 1.5, seg);
      for (const [a, b] of [[0.12, 0.2], [0.12, 0.8], [0.88, 0.35], [0.88, 0.65], [0.35, 0.07], [0.65, 0.07], [0.35, 0.93], [0.65, 0.93]] as const) {
        p.fillStyle = grey(34, 0.85);
        p.fillRect(x + a * ring - 7, y + b * seg - 4, 14, 8);
        p.fillStyle = grey(205, 0.4);
        p.fillRect(x + a * ring - 7, y + b * seg + 4, 14, 1.4);
      }
      p.fillStyle = grey(52, 0.6);
      p.beginPath();
      p.arc(x + ring / 2, y + seg / 2, 5, 0, 7);
      p.fill();
    }
    clouds(w, h, 200, 0.22, 0.12, 60);
    grain(w, h, 4200, 0.18);
    runs(w, h, 40);
    const g = p.createLinearGradient(0, h - 70, 0, h);
    g.addColorStop(0, 'rgba(24,20,16,0)');
    g.addColorStop(1, 'rgba(24,20,16,.6)');
    p.fillStyle = g;
    p.fillRect(0, h - 70, w, 70);
  });
  /** Broken stones. */
  const stones = (w: number, h: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const [x, y, r, v] = [rnd() * w, rnd() * h, 2 + rnd() * 3.4, 60 + rnd() * 130];
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        if (x + dx < -6 || x + dx > w + 6 || y + dy < -6 || y + dy > h + 6) continue;
        p.fillStyle = grey(v * 0.35);
        p.fillRect(x + dx - r + 1, y + dy - r * 0.8 + 1.4, 2 * r, 1.7 * r);
        p.fillStyle = `rgb(${v | 0},${(v * 0.96) | 0},${(v * 0.9) | 0})`;
        p.beginPath();
        p.moveTo(x + dx - r, y + dy);
        p.lineTo(x + dx - r * 0.3, y + dy - r * 0.9);
        p.lineTo(x + dx + r, y + dy - r * 0.4);
        p.lineTo(x + dx + r * 0.7, y + dy + r * 0.7);
        p.lineTo(x + dx - r * 0.5, y + dy + r * 0.8);
        p.fill();
      }
    }
  };
  // the bed: 4 m of track (from left to right) by 3.8 across; brown at the rails, black with grease in the middle
  inside(AT.bed, '#4a4641', (w, h) => {
    stones(w, h, 9000);
    for (const [at, wide, colour] of [[0.5, 0.17, '10,9,8,.62'], [0.5 - 0.7175 / 3.8, 0.07, '66,36,20,.6'], [0.5 + 0.7175 / 3.8, 0.07, '66,36,20,.6']] as const) {
      const g = p.createLinearGradient(0, (at - wide) * h, 0, (at + wide) * h);
      g.addColorStop(0, `rgba(${colour.slice(0, colour.lastIndexOf(','))},0)`);
      g.addColorStop(0.5, `rgba(${colour})`);
      g.addColorStop(1, `rgba(${colour.slice(0, colour.lastIndexOf(','))},0)`);
      p.fillStyle = g;
      p.fillRect(0, (at - wide) * h, w, 2 * wide * h);
    }
  });
  inside(AT.gravel, '#4a4641', (w, h) => stones(w, h, 2300));
  // the underside of a lid, 4 m by 3.8: smoother, black with soot over the wire
  inside(AT.lid, '#8f8c85', (w, h) => {
    clouds(w, h, 120, 0.22, 0.1, 60);
    p.fillStyle = grey(30, 0.35);
    for (let x = 0; x < w; x += 128) p.fillRect(x, 0, 1.4, h);
    p.fillRect(0, 0, w, 1.4);
    grain(w, h, 2600, 0.2);
    for (let i = 0; i < 26; i++) {
      p.strokeStyle = `rgba(225,221,208,${0.06 + rnd() * 0.16})`;
      p.lineWidth = 1 + rnd() * 3;
      p.beginPath();
      const [x, y] = [rnd() * w, rnd() * h];
      p.moveTo(x, y);
      p.lineTo(x + (rnd() - 0.5) * 90, y + (rnd() - 0.5) * 60);
      p.stroke();
    }
    const g = p.createLinearGradient(0, h * 0.2, 0, h * 0.8);
    g.addColorStop(0, 'rgba(12,11,10,0)');
    g.addColorStop(0.5, 'rgba(12,11,10,.6)');
    g.addColorStop(1, 'rgba(12,11,10,0)');
    p.fillStyle = g;
    p.fillRect(0, 0, w, h);
  });

  // tiles of 25 cm by 12.5, 3 m each way: with an edge that takes the light
  inside(AT.tiles, grey(150), (w, h) => {
    for (let j = 0; j < 24; j++) for (let i = 0; i < 12; i++) {
      const [x, y, a, b] = [(i * w) / 12, (j * h) / 24, w / 12 - 1.6, h / 24 - 1.6];
      p.fillStyle = grey(226 + rnd() * 22);
      p.fillRect(x + 0.8, y + 0.8, a, b);
      p.fillStyle = 'rgba(255,255,255,.7)';
      p.fillRect(x + 0.8, y + 0.8, a, 1);
      p.fillStyle = 'rgba(60,55,45,.16)';
      p.fillRect(x + 0.8, y + b - 0.4, a, 1.2);
    }
  });
  // slabs of 60 cm
  inside(AT.slabs, grey(140), (w, h) => {
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) p.fillStyle = grey(205 + rnd() * 34), p.fillRect(i * 51.2 + 0.8, j * 51.2 + 0.8, 49.6, 49.6);
    grain(w, h, 2600, 0.22, 1.4);
  });
  // rubber with studs, 3 m: every stud 6 cm from the next, worn light where people walk
  inside(AT.studs, '#8d8f90', (w, h) => {
    clouds(w, h, 60, 0.2, 0.2, 60);
    for (let j = 0; j < 48; j++) for (let i = 0; i < 48; i++) {
      const [x, y] = [(i + (j % 2) / 2) * (w / 48) + 1.6, j * (h / 48) + 2.6];
      p.fillStyle = 'rgba(10,10,12,.6)';
      p.fillRect(x - 1.2, y - 0.4, 3, 2.6);
      p.fillStyle = 'rgba(255,255,255,.55)';
      p.fillRect(x - 1.2, y - 1.4, 2.6, 1.5);
    }
    p.fillStyle = 'rgba(0,0,0,.3)';
    p.fillRect(0, 0, 1, h);
    p.fillRect(0, 0, w, 1);
  });
  // a ceiling of dark slats, 3 m: 30 of them, every third metre a cross bar
  inside(AT.slats, '#0b0c0d', (w, h) => {
    for (let i = 0; i < 32; i++) {
      p.fillStyle = grey(116 + rnd() * 26);
      p.fillRect(0, i * 8, w, 4.4);
      p.fillStyle = grey(190, 0.7);
      p.fillRect(0, i * 8, w, 1);
    }
    p.fillStyle = grey(70);
    for (const x of [0, w / 2]) p.fillRect(x, 0, 3, h);
  });
  // pale plates of 1 m with thin joints
  inside(AT.pale, '#e8e8e4', (w, h) => {
    clouds(w, h, 40, 0.05, 0.2, 60);
    p.fillStyle = grey(90, 0.8);
    for (let i = 0; i < 3; i++) p.fillRect(0, (i * h) / 3, w, 1.4), p.fillRect((i * w) / 3, 0, 1.4, h);
  });
  // enamelled sheet between two ribs: uneven light, scratches, darker at the foot
  inside(AT.panel, '#e4e4e4', (w, h) => {
    const g = p.createLinearGradient(0, 0, 0, h);
    for (const [at, v] of [[0, 150], [0.1, 235], [0.2, 255], [0.32, 226], [0.8, 210], [1, 150]] as const) g.addColorStop(at, grey(v));
    p.fillStyle = g;
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) p.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.12})`, p.fillRect(rnd() * w, 26 + rnd() * 36, 8 + rnd() * 40, 1 + rnd() * 5);
    clouds(w, h, 30, 0.09, 0.08, 60);
    grain(w, h, 900, 0.09, 1.2);
  });
  inside(AT.granite, '#a5a5a3', (w, h) => {
    for (let i = 0; i < 9000; i++) p.fillStyle = grey(50 + rnd() * 200, 0.4), p.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
    p.fillStyle = grey(30, 0.8);
    for (const k of [0, 128]) p.fillRect(0, k, w, 1.2), p.fillRect(k, 0, 1.2, h);
  });

  const fit = (text: string, w: number, most: number, font: (n: number) => string): void => {
    let size = most;
    do p.font = font(size);
    while (p.measureText(text).width > w && --size > 12);
  };
  const plain = (n: number): string => `700 ${n}px Arial, Helvetica, sans-serif`;
  const written = (text: string, at: Box, ground: string, ink: string, most: number): void => inside(at, ground, (w, h) => {
    p.fillStyle = ink;
    fit(text, w - 24, most, plain);
    p.fillText(text, w / 2, h / 2 + 2);
  });
  STATIONS.forEach((s, i) => {
    written(s.name, nameAt(NAMES, i), '#12479b', '#ffffff', 44);
    band(nameAt(BANDS, i), s.name);
  });
  SHUT.forEach((n, i) => written(n, shutAt(i), '#12479b', '#ffffff', 44));
  band(nameAt(BANDS, BLANK), '');
  /** White between two red lines, the name in black. */
  function band(at: Box, text: string): void {
    inside(at, '#f3f1ec', (w, h) => {
      p.fillStyle = '#a5201c';
      p.fillRect(0, 0, w, 11);
      p.fillRect(0, h - 11, w, 11);
      p.fillStyle = '#17181a';
      fit(text, w - 20, 40, (n) => `700 ${n}px 'Arial Narrow', Arial, Helvetica, sans-serif`);
      p.fillText(text, w / 2, h / 2 + 1);
    });
  }
  WORDS.forEach((w, i) => written(w, [(i % 8) * 256, WRITTEN + Math.floor(i / 8) * ROW, 256, ROW], w === 'Ausgang' ? '#f2f1ea' : w === 'Notruf' ? '#c21f19' : w === 'Zu den Bahnsteigen' ? '#1557b0' : '#1f2326', w === 'Ausgang' ? '#16181a' : '#f4f3ee', 38));
  p.fillStyle = '#000';
  p.fillRect(0, GLYPHS, SIZE, 96);
  p.fillStyle = '#fff';
  [...CHARS].forEach((g) => {
    const [x, y, w, h] = glyphAt(g);
    p.font = '700 44px "Arial Narrow", Arial, sans-serif';
    p.save();
    p.beginPath(); // the dots of Ä, Ö and Ü would stand on the word above
    p.rect(x, y, w, h);
    p.clip();
    p.translate(x + w / 2, y + h / 2 + 2);
    const wide = p.measureText(g).width;
    if (wide > w - 5) p.scale((w - 5) / wide, 1);
    p.fillText(g, 0, 0);
    p.restore();
  });
  ADS.forEach(([a, b, d, ground, ink], i) => inside(posterAt(i), ground, (w, h) => {
    const g = p.createRadialGradient(w * (0.3 + rnd() * 0.4), h * 0.6, 8, w / 2, h * 0.6, 110);
    g.addColorStop(0, ink);
    g.addColorStop(0.35, `${ink}66`);
    g.addColorStop(1, `${ink}00`);
    p.fillStyle = g;
    p.fillRect(0, 40, w, h - 40);
    p.fillStyle = ground;
    for (let k = 0; k < 7; k++) p.beginPath(), p.ellipse(rnd() * w, h * (0.5 + rnd() * 0.25), 6 + rnd() * 20, 5 + rnd() * 26, rnd() * 3, 0, 7), p.fill();
    p.fillStyle = ink;
    fit(a, w - 14, 34, plain);
    p.fillText(a, w / 2, 26);
    fit(b, w - 20, 26, plain);
    p.fillText(b, w / 2, h - 50);
    fit(d, w - 24, 17, plain);
    p.fillText(d, w / 2, h - 20);
  }));
  return c;
}

let shared: THREE.MeshStandardMaterial | null = null;
/** Lamps burn all day down there: a night of its own that never ends. */
export function undergroundMaterial(anisotropy: number): THREE.MeshStandardMaterial {
  if (shared) return shared;
  const map = new THREE.CanvasTexture(paint());
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return (shared = glowMaterial('underground', map, { value: 1 }));
}
