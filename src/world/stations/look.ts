// The two pictures of all stations: one with everything that is written, painted or patterned, one with the paving. Both
// are drawn here and use the shader program of the Christmas markets. Plain lettering, no company's sign.
import * as THREE from 'three';
import { isOn } from '../../core/switches';
import { glowMaterial } from '../market/look';
import type { Rect } from '../market/shape';
import { STATIONS } from './plan';

const SIZE = 1024;
const rect = (x: number, y: number, w: number, h: number): Rect => [(x + 1) / SIZE, 1 - (y + h - 1) / SIZE, (x + w - 1) / SIZE, 1 - (y + 1) / SIZE];
/** Height of one name in the picture; two columns. */
const ROW = 80;
export const PICTURE = {
  white: rect(0, 0, 32, 32),
  /** Ribs of the strip for the blind. */
  ribs: rect(40, 0, 88, 32),
  /** Screen of the ticket machines (switch `stationBenrath`): blank fields. */
  screen: rect(0, 242, 92, 78),
  clock: rect(0, 40, 200, 200),
  departures: rect(210, 40, 180, 260),
  arrivals: rect(400, 40, 180, 260),
  /** Steps that go down into the dark. */
  stairs: rect(590, 40, 200, 260),
  name: (station: string): Rect => {
    const i = Math.max(0, STATIONS.findIndex((s) => s.name === station));
    return rect((i % 2) * 512, 320 + Math.floor(i / 2) * ROW, 512, ROW);
  },
};

function paint(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const p = c.getContext('2d')!;
  p.fillStyle = '#fff';
  p.fillRect(0, 0, SIZE, SIZE);
  for (let x = 40; x < 128; x += 11) {
    p.fillStyle = '#9a9a96';
    p.fillRect(x + 7, 0, 4, 32);
  }
  // face of the clock: strokes only
  p.save();
  p.translate(100, 140);
  p.fillStyle = '#1c1f22';
  for (let i = 0; i < 60; i++) {
    const [w, l] = i % 5 ? [3, 8] : [9, 26];
    p.fillRect(-w / 2, -92, w, l);
    p.rotate(Math.PI / 30);
  }
  p.restore();
  // timetables: yellow for departures, white for arrivals; the small print is only lines
  for (const [x, colour, title] of [[210, '#f0cf2e', 'Abfahrt'], [400, '#f4f3ee', 'Ankunft']] as const) {
    p.fillStyle = colour;
    p.fillRect(x, 40, 180, 260);
    p.fillStyle = '#16181a';
    p.font = "700 30px 'Arial Narrow', Arial, sans-serif";
    p.textBaseline = 'middle';
    p.fillText(title, x + 12, 62);
    for (let k = 0; k < 3; k++) for (let y = 86; y < 292; y += 6) {
      p.fillStyle = y % 48 < 6 ? '#16181a' : 'rgba(22,24,26,.5)';
      p.fillRect(x + 10 + k * 56, y, y % 48 < 6 ? 22 : 30 + ((y * 7 + k * 13) % 17), 2.4);
    }
  }
  for (let i = 0; i < 13; i++) {
    const light = Math.round(150 * (1 - i / 12) ** 1.5);
    p.fillStyle = `rgb(${light},${light},${light})`;
    p.fillRect(590, 40 + i * 20, 200, 14);
    p.fillStyle = `rgb(${light * 0.4},${light * 0.4},${light * 0.4})`;
    p.fillRect(590, 54 + i * 20, 200, 6);
  }
  if (isOn('stationBenrath')) {
    boards(p);
    concrete(p);
    bricks(p);
    screen(p);
  }
  // name boards
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  STATIONS.forEach((s, i) => {
    const [x, y] = [(i % 2) * 512, 320 + Math.floor(i / 2) * ROW];
    p.fillStyle = '#17317a';
    p.fillRect(x, y, 512, ROW);
    p.fillStyle = '#fff';
    p.font = "700 50px 'Helvetica Neue', Arial, sans-serif";
    p.fillText(s.name, x + 256, y + ROW / 2 + 2, 478);
  });
  return c;
}

/** Old painted boards under a canopy, seen from below, twice: from the middle (left) to the edge of a wing. The places are those of
 *  tools/assets/station-benrath/kit.py. */
function boards(p: CanvasRenderingContext2D): void {
  let seed = 5;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const y of [728, 860]) {
    const w = 32;
    for (let x = 0; x < SIZE; x += w) {
      const v = 214 + rnd() * 34;
      p.fillStyle = `rgb(${v},${v},${v - 2})`;
      p.fillRect(x, y, w, 128);
      for (let k = 0; k < 5; k++) {
        p.fillStyle = `rgba(86,82,74,${0.03 + rnd() * 0.09})`;
        p.fillRect(x + rnd() * (w - 3), y, 1 + rnd() * 2, 128);
      }
      // paint that came off
      if (rnd() < 0.14) {
        p.fillStyle = `rgba(112,98,78,${0.15 + rnd() * 0.25})`;
        p.fillRect(x + 4 + rnd() * (w - 14), y + rnd() * 100, 3 + rnd() * 6, 8 + rnd() * 26);
      }
      p.fillStyle = 'rgba(46,42,36,.62)';
      p.fillRect(x, y, 2.6, 128);
    }
  }
}

/** Three courses of brickwork in a strip of 6.66 m x 21 cm that lies on itself; its middle course begins and ends at the border. */
function bricks(p: CanvasRenderingContext2D): void {
  let seed = 77;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [top, course, long] = [990, 11, 1024 / 27];
  p.fillStyle = 'rgb(118,112,104)';
  p.fillRect(0, top - 1, SIZE, 35);
  for (let k = 0; k < 3; k++) for (let i = -1; i < 27; i++) {
    const v = 176 + rnd() * 72;
    p.fillStyle = `rgb(${v},${v * (0.95 + rnd() * 0.05)},${v * (0.93 + rnd() * 0.07)})`;
    const x = (i + [0, 0.5, 0.25][k]!) * long;
    for (const [y, h] of k ? [[top + k * course - 5, course - 1.6]] : [[top, 4.4], [top + 3 * course - 5, 5]]) p.fillRect(x, y!, long - 1.6, h!);
  }
}

/** What a ticket machine shows as long as nobody uses it: coloured fields without a word. */
function screen(p: CanvasRenderingContext2D): void {
  const [x, y] = [0, 242];
  const field = (colour: string, a: number, b: number, w: number, h: number): void => {
    p.fillStyle = colour;
    p.fillRect(x + a, y + b, w, h);
  };
  field('#dfe8ea', 0, 0, 92, 78);
  field('#566673', 0, 0, 92, 11);
  field('#c4ccd0', 5, 4, 30, 3);
  ['#c9503f', '#7f97a6', '#7f97a6', '#d9a441', '#6d9a78', '#7f97a6'].forEach((colour, i) => field(colour, 6 + (i % 2) * 42, 17 + Math.floor(i / 2) * 15, 38, 11));
  field('#aab4ba', 6, 66, 22, 7);
  field('#4f8a5c', 62, 66, 24, 7);
}

/** Smooth concrete with the joints of its formwork, 3.6 m wide and 3.3 m high. */
function concrete(p: CanvasRenderingContext2D): void {
  let seed = 23;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [x, y, w, h] = [800, 40, 220, 260];
  p.save();
  p.beginPath();
  p.rect(x, y, w, h);
  p.clip();
  p.fillStyle = 'rgb(232,232,230)';
  p.fillRect(x, y, w, h);
  for (let i = 0; i < 90; i++) {
    const r = 8 + rnd() * 30;
    p.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,252' : '120,116,108'},${0.03 + rnd() * 0.06})`;
    p.beginPath();
    p.ellipse(x + rnd() * w, y + rnd() * h, r, r * (0.3 + rnd() * 0.5), 0, 0, 7);
    p.fill();
  }
  // damp from the ground, runs of rain
  const damp = p.createLinearGradient(0, y + h, 0, y + h - 60);
  damp.addColorStop(0, 'rgba(92,88,78,.34)');
  damp.addColorStop(1, 'rgba(92,88,78,0)');
  p.fillStyle = damp;
  p.fillRect(x, y, w, h);
  for (let i = 0; i < 26; i++) {
    p.fillStyle = `rgba(104,100,92,${0.04 + rnd() * 0.08})`;
    p.fillRect(x + rnd() * w, y, 1 + rnd() * 3, 40 + rnd() * 150);
  }
  p.fillStyle = 'rgba(96,94,88,.4)';
  for (const f of [0.26, 0.61]) p.fillRect(x, y + h * f, w, 1.4);
  for (const f of [0.34, 0.7]) p.fillRect(x + w * f, y, 1.2, h * 0.61);
  for (let i = 0; i < 260; i++) {
    p.fillStyle = `rgba(70,68,62,${0.15 + rnd() * 0.35})`;
    p.fillRect(x + rnd() * w, y + rnd() * h, 1, 1);
  }
  p.restore();
}

/** Slabs of 50 cm, four by four. */
export const SLABS = 2;
function paving(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const p = c.getContext('2d')!;
  let seed = 11;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const v = 196 + rnd() * 34;
    p.fillStyle = `rgb(${v},${v},${v - 4})`;
    p.fillRect(i * 128, j * 128, 128, 128);
    p.strokeStyle = 'rgba(40,40,38,.55)';
    p.lineWidth = 3;
    p.strokeRect(i * 128, j * 128, 128, 128);
  }
  for (let i = 0; i < 5200; i++) {
    p.fillStyle = `rgba(${rnd() < 0.5 ? '30,30,28' : '255,255,250'},${rnd() * 0.16})`;
    p.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  return c;
}

/** The light of rooms below the ground, whose lamps burn all day. */
const belowLight = { value: 1 };
const BY_DAY = 0.4;
export const lightBelow = (night: number): void => void (belowLight.value = Math.max(BY_DAY, night));
let below: THREE.MeshStandardMaterial | null = null;
/** For these rooms: the picture and the program of the stations. */
export const belowMaterial = (night: { value: number }, anisotropy: number): THREE.MeshStandardMaterial =>
  (below ??= glowMaterial('below', stationMaterials(night, anisotropy).kit.map!, belowLight));

let shared: { kit: THREE.MeshStandardMaterial; ground: THREE.MeshStandardMaterial } | null = null;
/** `night` 0 = day … 1 = night, the world's own value. */
export function stationMaterials(night: { value: number }, anisotropy: number): { kit: THREE.MeshStandardMaterial; ground: THREE.MeshStandardMaterial } {
  if (shared) return shared;
  const texture = (c: HTMLCanvasElement): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    return t;
  };
  const floor = texture(paving());
  floor.wrapS = floor.wrapT = THREE.RepeatWrapping;
  return (shared = { kit: glowMaterial('station', texture(paint()), night), ground: glowMaterial('platform', floor, night) });
}
