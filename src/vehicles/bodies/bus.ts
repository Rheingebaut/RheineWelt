// The solo bus from its finer body: signs with line and destination, fleet number and the operator's plain name.
// Livery and shape come from the file (tools/vendor/ruhrside_cars.py); no emblem.
import * as THREE from 'three';
import type { Models } from '../../core/models';
import { operatorName } from '../../core/names';
import { isOn } from '../../core/switches';
import { warmLater } from '../../core/warm';
import type { Car } from '../../player/car';
import { sign } from '../../traffic/stock/view';
import { grimeOne } from '../grime';
import { SOLO_BUS, streetView } from '../street';
import type { VehicleView } from '../view';

/** Number of the bus, as on the ones in the street (src/traffic/stock/view.ts). */
const NUMBER = '6870';
export const SILVER = '#b2b6b9';
const FIRST = { line: '730', to: 'BENRATH S' };

/** Middle, size, turn about the upright and how far it leans back; `whole` = line and destination, else the line alone. */
export const SIGNS: readonly { at: [number, number, number]; size: [number, number]; turn: number; lean: number; whole: boolean }[] = [
  { at: [0, 2.67, -5.9], size: [1.54, 0.24], turn: Math.PI, lean: 0.17, whole: true },
  { at: [1.268, 2.26, -3.27], size: [0.96, 0.15], turn: Math.PI / 2, lean: 0.016, whole: true },
  { at: [-1.268, 2.26, -3.98], size: [0.26, 0.15], turn: -Math.PI / 2, lean: 0.016, whole: false },
  { at: [0, 2.62, 5.965], size: [0.42, 0.25], turn: 0, lean: 0.053, whole: false },
];

/** Fleet number and name on both sides and the number behind, as [middle, size, turn, lean]. */
const on = (side: number, z: number, size: [number, number]): { at: [number, number, number]; size: [number, number]; turn: number; lean: number } => ({ at: [side * 1.262, 2.53, z], size, turn: (side * Math.PI) / 2, lean: 0.02 });
export const LETTERS = {
  numbers: [on(-1, -4.75, [0.34, 0.13]), on(1, 1.35, [0.34, 0.13]), { at: [0.62, 2.62, 5.965] as [number, number, number], size: [0.34, 0.13] as [number, number], turn: 0, lean: 0.053 }],
  names: [on(-1, -1.6, [1.05, 0.175]), on(1, -1.6, [1.05, 0.175])],
};
/** Where its seats are: the feet of whoever sits there, and of the driver. */
const ROWS: readonly (readonly [y: number, z: number, xs: readonly number[]])[] = [
  [0.41, -2, [0.94, 0.51, -0.51, -0.94]], [0.41, 1.24, [0.94, 0.51, -0.51, -0.94]], [0.71, 2.48, [0.94, 0.51, -0.51, -0.94]],
  [0.41, 3.44, [0.94, 0.51, -0.51, -0.94]], [0.41, 4.31, [0.94, 0.51, -0.51, -0.94]], [0.41, 5.21, [0.94, 0.51, 0, -0.51, -0.94]],
];
export const FINE_SEATS = ROWS.flatMap(([y, z, xs]) => xs.map((x) => ({ x, y, z: z - 0.02 })));
export const FINE_DRIVER = { x: -0.386, y: 0.66, z: -4.83 };

const labels = new Map<string, THREE.MeshStandardMaterial>();
/** Plain lettering on a ground in the colour of what it sits on. */
function label(text: string, ink: string, ground: string, wide: number): THREE.MeshStandardMaterial {
  const key = [text, ink, ground, wide].join('|');
  const known = labels.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.height = 64;
  canvas.width = Math.round(64 * wide);
  const g = canvas.getContext('2d')!;
  g.fillStyle = ground;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = ink;
  g.font = '600 50px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, canvas.width / 2, 34, canvas.width - 6);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const made = new THREE.MeshStandardMaterial({ map, roughness: 0.5 });
  labels.set(key, made);
  return made;
}

function put(body: THREE.Object3D, mat: THREE.Material, at: readonly [number, number, number], size: readonly [number, number], turn: number, lean = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), mat);
  m.position.set(...at);
  m.rotation.set(-lean, turn, 0, 'YXZ');
  m.userData['shadow'] = 'none';
  body.add(m);
  return m;
}

/** Fleet number on both sides, behind and on the roof, the name on the black band over the windows. */
function lettering(body: THREE.Object3D): void {
  const [white, black] = ['#e8e9e6', '#101113'];
  const small = label(NUMBER, white, black, 2.6);
  for (const l of LETTERS.numbers) put(body, small, l.at, l.size, l.turn, l.lean);
  const roof = put(body, label(NUMBER, black, '#d2d2cc', 2.6), [0, 3.012, -4.35], [0.62, 0.24], 0);
  roof.rotation.set(-Math.PI / 2, 0, 0);
  const name = operatorName();
  if (name) for (const l of LETTERS.names) put(body, label(name, white, black, 6), l.at, l.size, l.turn, l.lean);
}

/** Signs that shine by themselves are drawn by nothing else in this way. */
if (isOn('ruhrsideCars')) warmLater('bus signs', () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: sign('730', false) })));

export function fineBusView(models: Models): VehicleView {
  return streetView(models, SOLO_BUS, SILVER, (view) => {
    lettering(view.body);
    let shown = '';
    let soiled: THREE.Object3D | undefined;
    const planes = SIGNS.map((s) => ({ whole: s.whole, mesh: put(view.body, new THREE.MeshBasicMaterial({ map: sign('', false) }), s.at, s.size, s.turn, s.lean) }));
    return (car) => {
      // the near and the fine shape take turns
      if (view.body.children[0] !== soiled) {
        soiled = view.body.children[0];
        grimeOne(view.body, 1, [-3.3, 2.6]);
      }
      const { line, to } = (car as Car).look?.line ? (car as Car).look! : FIRST;
      const text = [line, to].filter(Boolean).join(' ');
      if (text === shown) return;
      shown = text;
      for (const { whole, mesh } of planes) {
        (mesh.material as THREE.MeshBasicMaterial).map = sign(whole ? text : (line ?? ''), false);
      }
    };
  });
}
