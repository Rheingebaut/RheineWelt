// Barrier, beacon and cross of a closed exit. One material with one painted picture for all of it; the lamps are a place in a second picture
// that shines, so they need no light of their own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BARRIER, BEACON, NOTICE, NOTICES } from './rules';

type Rect = [x: number, y: number, width: number, height: number];
/** Places in the picture, in shares of it; y from below. */
const BOARD: Rect = [0, 0.82, 1, 0.16];
const BEACON_FACE: Rect = [0.02, 0.02, 0.18, 0.72];
const CLOSED: Rect = [0.24, 0.52, 0.22, 0.22];
const GREY: Rect = [0.3, 0.05, 0.02, 0.02];
const BLACK: Rect = [0.4, 0.05, 0.02, 0.02];
const ORANGE: Rect = [0.5, 0.05, 0.02, 0.02];
const LAMP: Rect = [0.62, 0.05, 0.02, 0.02];
/** The three boards that tell a closed carriageway, at the right edge, one over the other. */
const AHEAD: Rect[] = NOTICES.map((_, i) => [0.71, 0.55 - i * 0.24, 0.28, 0.22]);
/** The sign "exit closed", for an exit to the right and one to the left. */
const SIGNS: Record<1 | -1, Rect> = { 1: [0.3, 0.31, 0.275, 0.189], [-1]: [0.3, 0.1, 0.275, 0.189] };
const SIZE = 1024;
const SHINE = 256;

function painted(size: number, draw: (box: (r: Rect, colour: string, grow?: number) => void, p: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const p = c.getContext('2d')!;
  draw((r, colour, grow = 0) => {
    p.fillStyle = colour;
    p.fillRect((r[0] - grow) * size, (1 - r[1] - r[3] - grow) * size, (r[2] + 2 * grow) * size, (r[3] + 2 * grow) * size);
  }, p);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const RED = '#b3211c';
const WHITE = '#e9e7e0';
const LIMITS = [100, 80, 60];
const picture = (): THREE.Texture => painted(SIZE, (box, p) => {
  box([0, 0, 1, 1], '#8d9091');
  for (let i = 0; i < 8; i++) box([i / 8, BOARD[1] - 0.01, 1 / 8, BOARD[3] + 0.02], i % 2 ? WHITE : RED);
  // the beacon: stripes that fall to the left, the side one passes on
  box(BEACON_FACE, WHITE, 0.01);
  p.save();
  p.beginPath();
  const [x, y, w, h] = [BEACON_FACE[0] * SIZE, (1 - BEACON_FACE[1] - BEACON_FACE[3]) * SIZE, BEACON_FACE[2] * SIZE, BEACON_FACE[3] * SIZE];
  p.rect(x, y, w, h);
  p.clip();
  p.fillStyle = RED;
  // the picture is four times as high as wide, as the board is: 45 degrees there are 45 degrees here
  for (let k = -1; k < 5; k++) {
    const top = y + k * w;
    p.beginPath();
    p.moveTo(x, top + w);
    p.lineTo(x + w, top);
    p.lineTo(x + w, top + w / 2);
    p.lineTo(x, top + w * 1.5);
    p.fill();
  }
  p.restore();
  // closed to all vehicles: white with a red ring
  const [cx, cy, r] = [(CLOSED[0] + CLOSED[2] / 2) * SIZE, (1 - CLOSED[1] - CLOSED[3] / 2) * SIZE, (CLOSED[2] / 2) * SIZE];
  for (const [part, colour] of [[1.02, RED], [0.74, WHITE]] as const) {
    p.fillStyle = colour;
    p.beginPath();
    p.arc(cx, cy, r * part, 0, 2 * Math.PI);
    p.fill();
  }
  // yellow, as boards of roadworks are: what is closed, where to go, how far, how fast until there
  AHEAD.forEach((r, i) => {
    box(r, '#1b1b1c');
    box([r[0] + 0.004, r[1] + 0.004, r[2] - 0.008, r[3] - 0.008], '#f2b705');
    const [l, t, bw, bh] = [r[0] * SIZE, (1 - r[1] - r[3]) * SIZE, r[2] * SIZE, r[3] * SIZE];
    p.fillStyle = '#1b1b1c';
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    const say = (text: string, y: number, high: number, x = 0.5): void => {
      p.font = `bold ${Math.round(high * bh)}px Arial, sans-serif`;
      p.fillText(text, l + x * bw, t + y * bh, bw * 0.92);
    };
    say('Autobahn gesperrt', 0.16, 0.17);
    say('Bitte ausfahren', 0.37, 0.15);
    say(`${NOTICES[i]} m`, 0.72, 0.27, 0.32);
    const [sx, sy, sr] = [l + 0.78 * bw, t + 0.71 * bh, 0.235 * bh];
    for (const [part, colour] of [[1, RED], [0.76, WHITE]] as const) {
      p.fillStyle = colour;
      p.beginPath();
      p.arc(sx, sy, sr * part, 0, 2 * Math.PI);
      p.fill();
    }
    p.fillStyle = '#1b1b1c';
    say(String(LIMITS[i]), 0.72, 0.19, 0.78);
  });
  for (const side of [1, -1] as const) notice(p, SIGNS[side], side);
  box(BLACK, '#1b1b1c', 0.02);
  box(ORANGE, '#f06a12', 0.02);
  box(LAMP, '#ffc23c', 0.02);
});
/** Black on the yellow of the works, the arrow to the exit crossed out. */
function notice(p: CanvasRenderingContext2D, [x, y, w, h]: Rect, side: 1 | -1): void {
  const [W, H] = [w * SIZE, h * SIZE];
  p.save();
  p.translate(x * SIZE, (1 - y - h) * SIZE);
  p.fillStyle = '#f2b21a';
  p.fillRect(-4, -4, W + 8, H + 8);
  p.strokeStyle = p.fillStyle = '#17171a';
  p.lineWidth = W * 0.014;
  p.strokeRect(W * 0.025, W * 0.025, W * 0.95, H - W * 0.05);
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.font = `bold ${Math.round(W * 0.155)}px Arial, Helvetica, sans-serif`;
  p.fillText('Ausfahrt', W / 2, H * 0.2, W * 0.86);
  p.fillText('gesperrt', W / 2, H * 0.43, W * 0.86);
  // the arrow, up and to its side
  p.translate(W / 2, H * 0.76);
  p.scale(side, 1);
  const a = H * 0.15;
  p.lineWidth = H * 0.055;
  p.beginPath();
  p.moveTo(-a, a);
  p.lineTo(a * 0.6, -a * 0.6);
  p.stroke();
  p.beginPath();
  p.moveTo(a * 1.15, -a * 1.15);
  p.lineTo(a * 1.05, a * 0.1);
  p.lineTo(-a * 0.1, -a * 1.05);
  p.fill();
  p.strokeStyle = RED;
  p.lineWidth = H * 0.045;
  p.beginPath();
  for (const k of [-1, 1]) (p.moveTo(-a * 1.7, -a * 1.1 * k), p.lineTo(a * 1.7, a * 1.1 * k));
  p.stroke();
  p.restore();
}
const shine = (): THREE.Texture => painted(SHINE, (box) => {
  box([0, 0, 1, 1], '#000');
  box(LAMP, '#ffb52a', 0.02);
});

function shows<G extends THREE.BufferGeometry>(g: G, r: Rect): G {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * r[2], r[1] + uv.getY(i) * r[3]);
  return g;
}
const block = (w: number, h: number, d: number, x: number, y: number, z: number, r: Rect): THREE.BufferGeometry => shows(new THREE.BoxGeometry(w, h, d), r).translate(x, y, z);
/** With −1 its picture is seen the wrong way round. */
function mirrored(g: THREE.PlaneGeometry, side: 1 | -1): THREE.PlaneGeometry {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  if (side < 0) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  return g;
}
/** A plate whose picture is seen from −z, where he comes from; grey behind. */
const plate = (g: () => THREE.BufferGeometry, r: Rect, x: number, y: number, z: number): THREE.BufferGeometry[] => [shows(g(), r).rotateY(Math.PI).translate(x, y, z), shows(g(), GREY).translate(x, y, z + 0.02)];
const lamp = (x: number, y: number): THREE.BufferGeometry[] => [
  shows(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), LAMP).rotateX(Math.PI / 2).translate(x, y + 0.13, 0),
  block(0.14, 0.1, 0.1, x, y + 0.02, 0, BLACK),
];

/** One metre wide, made as wide as its piece by the matrix: boards on both sides, so that it is a barrier from behind too. */
const barrier = (): THREE.BufferGeometry => mergeGeometries([
  block(1, 0.25, 0.05, 0, BARRIER.height - 0.125, 0, BOARD), block(1, 0.25, 0.05, 0, 0.5, 0, BOARD),
  ...[-0.4, 0.4].flatMap((x) => [block(0.025, BARRIER.height, 0.05, x, BARRIER.height / 2, 0.06, GREY), block(0.12, 0.1, 0.8, x, 0.05, 0.04, BLACK)]),
])!;
/** What keeps its shape whatever the width: a lamp on every piece. */
const light = (): THREE.BufferGeometry => mergeGeometries(lamp(0, BARRIER.height))!;
/** `side`: the exit lies to the right (1) or to the left (-1); the stripes fall to the other side, where one passes. */
const beaconFor = (side: 1 | -1) => (): THREE.BufferGeometry => mergeGeometries([
  ...plate(() => mirrored(new THREE.PlaneGeometry(2 * BEACON.half, 1), side), BEACON_FACE, 0, 0.62, -0.02),
  block(0.4, 0.1, 0.6, 0, 0.05, 0, BLACK), ...lamp(0, 1.12),
])!;
const sign = (): THREE.BufferGeometry => mergeGeometries([
  block(0.06, 2.3, 0.06, 0, 1.15, 0, GREY), ...plate(() => new THREE.CircleGeometry(0.375, 28), CLOSED, 0, 2, -0.05),
])!;
const noticeOn = (side: 1 | -1) => (): THREE.BufferGeometry => mergeGeometries([
  ...plate(() => new THREE.PlaneGeometry(2 * NOTICE.half, NOTICE.face), SIGNS[side], 0, NOTICE.top - NOTICE.face / 2, -0.04),
  ...[-0.55, 0.55].flatMap((x) => [block(0.06, NOTICE.top, 0.05, x, NOTICE.top / 2, 0.02, GREY), block(0.16, 0.12, 0.9, x, 0.06, 0.02, BLACK)]),
  ...[-0.7, 0.7].flatMap((x) => lamp(x, NOTICE.top)),
])!;
/** Two bars over a board of one by one metre. */
const cross = (): THREE.BufferGeometry => {
  const bar = (up: number): THREE.BufferGeometry => {
    const g = shows(new THREE.PlaneGeometry(1, 1), ORANGE);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const [thick, reach] = [0.075, 0.5];
    // corners along the diagonal, seen from −z
    const at = [[-reach, -up * reach + thick], [reach, up * reach + thick], [-reach, -up * reach - thick], [reach, up * reach - thick]] as const;
    at.forEach(([x, y], i) => p.setXYZ(i, -x, Math.max(-0.5, Math.min(0.5, y)), 0));
    return g;
  };
  const g = mergeGeometries([bar(1), bar(-1).translate(0, 0, -0.004)])!;
  g.computeVertexNormals();
  return g;
};

/** A board on two posts beside the road, 2.6 by 2 metres. */
const ahead = (i: number) => (): THREE.BufferGeometry => mergeGeometries([
  ...[-0.9, 0.9].map((x) => block(0.09, 3.4, 0.09, x, 1.7, 0.08, GREY)), ...plate(() => new THREE.PlaneGeometry(2.6, 2.04), AHEAD[i]!, 0, 2.5, 0), ...[-1.1, 1.1].flatMap((x) => lamp(x, 3.52)),
])!;

export const SHAPES = { barrier, light, beacon: beaconFor(1), beaconLeft: beaconFor(-1), sign, cross, notice: noticeOn(1), noticeLeft: noticeOn(-1), notice800: ahead(0), notice400: ahead(1), notice200: ahead(2) } as const;
export type Shape = keyof typeof SHAPES;

export function makeMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: picture(), emissive: 0xffffff, emissiveMap: shine(), emissiveIntensity: 0, roughness: 0.7 });
  m.name = 'closed exit';
  return m;
}
