// What the people of the St Martin's procession wear and carry in November, beside the clothes of the shared crowd.
// Frames: head with the crown at y 0.235, sides at ±0.085, face at z −0.1; hands with the fingers towards −z.
import * as THREE from 'three';
import { ball, box, drape, lathe, Sewing, tube, type Paint } from '../shared/crowd/wear';

const HI_VIS = '#ff6a14';
const SILVER = 'glow #6d7278';
const LEATHER = '#3b2618';
const GOLD = '#d8a531';

/** A knitted cap over the ears, ribbed at the hem. */
function knitted(top: Paint, hem: Paint, bobble: boolean): Sewing {
  const s = new Sewing('head').add(new THREE.SphereGeometry(0.114, 18, 11, 0, 2 * Math.PI, 0, Math.PI * 0.62), top, [0, 0.158, 0.022], [0.34, 0, 0], [0.97, bobble ? 1.14 : 1.1, 1.16]);
  s.add(new THREE.CylinderGeometry(0.114, 0.116, 0.045, 20, 1, true), hem, [0, 0.146, 0.018], [0.34, 0, 0], [0.99, 1, 1.12]);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * 2 * Math.PI;
    s.add(box(0.012, 0.044, 0.007), hem, [Math.sin(a) * 0.115, 0.146 - 0.044 * Math.cos(a), 0.018 + Math.cos(a) * 0.124], [0.34 * Math.cos(a), a, 0]);
  }
  if (bobble) for (const [x, y, z] of [[0, 0.293, 0.07], [0.02, 0.28, 0.055], [-0.022, 0.283, 0.08], [0.006, 0.278, 0.095]]) s.add(ball(0.031, 7), hem, [x!, y!, z!]);
  return s;
}
/** A thick scarf: round the neck, one end down the front with a fringe. */
function scarf(paint: Paint, stripe: Paint): Sewing {
  const s = new Sewing('chest');
  for (const [y, r] of [[0.14, 0.1], [0.175, 0.092]] as const) s.add(new THREE.TorusGeometry(r, 0.034, 7, 18), y < 0.15 ? paint : stripe, [0, y, 0.012], [Math.PI / 2 - 0.2, 0.05, 0], [1.05, 1.05, 1]);
  for (let i = 0; i < 5; i++) s.add(box(0.075, 0.062, 0.024), i % 2 ? stripe : paint, [0.05, 0.085 - i * 0.06, -0.135 - 0.006 * Math.min(i, 2)], [0.06, 0, 0.05]);
  for (let i = 0; i < 6; i++) s.add(box(0.006, 0.05, 0.006), paint, [0.02 + i * 0.012, -0.235, -0.147]);
  return s;
}
const hands = (make: (s: Sewing) => void): Sewing => {
  const s = new Sewing('left');
  make(s);
  make(s.on('right'));
  return s;
};

export const CLOTHES: Record<string, () => Sewing> = {
  cap: () => knitted('B', 'A', true),
  beanie: () => knitted('A', 'B', false),
  collar: () => new Sewing('chest').add(new THREE.TorusGeometry(0.098, 0.05, 7, 16), 'A', [0, 0.15, 0.015], [Math.PI / 2 - 0.22, 0, 0], [1.05, 1, 1]),
  scarfA: () => scarf('B', 'A'),
  scarfB: () => scarf('B', 'B'),
  mittens: () => hands((s) => s.add(ball(0.046, 9), 'B', [0, 0, -0.045], [0, 0, 0], [0.85, 0.75, 1.35]).add(ball(0.02, 6), 'B', [0, 0.03, -0.03]).add(new THREE.CylinderGeometry(0.036, 0.04, 0.045, 10, 1, true), 'A', [0, 0, 0.02], [Math.PI / 2, 0, 0])),
  gloves: () => hands((s) => s.add(ball(0.042, 8), '#1d1b1d', [0, 0, -0.045], [0, 0, 0], [0.8, 0.7, 1.4]).add(new THREE.CylinderGeometry(0.035, 0.038, 0.04, 10, 1, true), '#1d1b1d', [0, 0, 0.018], [Math.PI / 2, 0, 0])),
  /** The hem of a winter jacket and the ribs of its padding. */
  jacket: () => {
    const s = new Sewing('hip').add(drape([[0.185, 0.14, 0], [0.2, 0.02, 0], [0.19, -0.07, 0]], 1, 0.05), 'A', [0, 0, 0], [0, 0, 0], [1, 1, 1.05]);
    return s.add(new THREE.TorusGeometry(0.188, 0.011, 5, 22), 'B', [0, -0.07, 0], [Math.PI / 2, 0, 0], [1, 0.76, 1]).add(box(0.008, 0.2, 0.006), '#c9ccd0', [0, 0.04, -0.152]);
  },
  /** The skirts of a long coat, open in front. */
  overcoat: () => new Sewing('hip').add(drape([[0.195, 0.16, 0.002], [0.215, 0.0, 0.005], [0.235, -0.22, 0.012], [0.25, -0.42, 0.02]], 0.94, 0.09), 'A', [0, 0, 0], [0, 0, 0], [1, 1, 1.08]).add(box(0.05, 0.07, 0.008), 'A', [0.12, 0.02, -0.135], [0, -0.5, 0]).add(box(0.05, 0.07, 0.008), 'A', [-0.12, 0.02, -0.135], [0, 0.5, 0]),
  /** A marshal's vest with its silver bands, over the coat. */
  vest: () => {
    const s = new Sewing('chest').add(lathe([[0.186, -0.38], [0.18, -0.24], [0.196, -0.06], [0.182, 0.06], [0.13, 0.125]], 20), HI_VIS, [0, 0, 0.005], [0, 0, 0], [1, 1, 0.8]);
    for (const y of [-0.3, -0.18]) s.add(lathe([[0.1905, y], [0.1895, y + 0.045]], 20), SILVER, [0, 0, 0.005], [0, 0, 0], [1, 1, 0.8]);
    return s.both((k) => s.add(box(0.045, 0.3, 0.006), SILVER, [k * 0.09, -0.03, -0.147], [0.04, k * -0.3, 0]));
  },
  satchel: () => new Sewing('chest').add(box(0.26, 0.3, 0.13), 'B', [0, -0.12, 0.2]).add(box(0.27, 0.13, 0.14), 'A', [0, -0.03, 0.202]).add(box(0.24, 0.016, 0.004), SILVER, [0, -0.12, 0.268]),
  rucksack: () => new Sewing('chest').add(ball(0.17, 12), '#2f3b30', [0, -0.12, 0.2], [0, 0, 0], [0.9, 1.25, 0.6]).add(box(0.2, 0.12, 0.04), '#26302a', [0, -0.2, 0.29]),
  handbag: () => new Sewing('chest').add(box(0.24, 0.17, 0.08), LEATHER, [0.24, -0.52, 0.02]).add(tube([[0.24, -0.43, 0.02], [0.13, -0.1, -0.17], [-0.08, 0.13, -0.08]], 0.008, 10, 5), LEATHER).add(tube([[0.24, -0.43, 0.05], [0.12, -0.1, 0.17], [-0.08, 0.13, 0.08]], 0.008, 10, 5), LEATHER),
  camera: () => new Sewing('right').add(box(0.096, 0.06, 0.026), '#a9adb3', [-0.05, 0.035, -0.02]).add(new THREE.CylinderGeometry(0.019, 0.021, 0.02, 10), '#2a2c30', [-0.06, 0.035, -0.042], [Math.PI / 2, 0, 0]).add(box(0.048, 0.036, 0.002), 'glow #9fc4ff', [-0.055, 0.035, -0.006]),
  /** Stick and bowl of a wax torch; the flame is flames.ts. */
  torch: () => new Sewing('right').add(tube([[0, -0.22, 0.02], [0, 0.36, -0.1]], 0.014, 2, 7), '#8a6236').add(lathe([[0.012, 0], [0.034, 0.02], [0.036, 0.05]], 10), '#4a3a2c', [0, 0.3, -0.088]).add(new THREE.CylinderGeometry(0.02, 0.022, 0.12, 8), '#d9c9a0', [0, 0.36, -0.1]),
  /** Uniform of the band: a peaked cap with a golden cord, cords on the shoulders, buttons. No badge. */
  bandcap: () => new Sewing('head').add(lathe([[0.001, 0.285], [0.105, 0.28], [0.142, 0.255], [0.136, 0.24], [0.108, 0.2], [0.108, 0.165]], 22), 'A', [0, -0.005, 0.012], [0.05, 0, 0], [0.95, 1, 1.05]).add(lathe([[0.1105, 0.168], [0.1105, 0.2]], 22), '#8a1a1e', [0, -0.005, 0.012], [0.05, 0, 0], [0.95, 1, 1.05]).add(new THREE.CylinderGeometry(0.108, 0.118, 0.008, 16, 1, false, Math.PI - 1.05, 2.1), '#101013', [0, 0.155, -0.03], [-0.3, 0, 0], [0.95, 1, 1.15]).add(new THREE.TorusGeometry(0.111, 0.005, 5, 20, Math.PI), GOLD, [0, 0.168, 0.01], [Math.PI / 2, Math.PI, 0], [0.95, 1.08, 1]),
  epaulettes: () => {
    const s = new Sewing('chest');
    s.both((k) => s.add(box(0.12, 0.014, 0.055), GOLD, [k * 0.145, 0.115, 0.0], [0, 0, k * -0.3]));
    for (let i = 0; i < 6; i++) s.both((k) => s.add(ball(0.011, 6), GOLD, [k * 0.045, 0.04 - i * 0.07, -0.146 - 0.004 * i]));
    return s.add(tube([[0.15, 0.1, -0.06], [0.1, -0.02, -0.15], [0.02, 0.0, -0.16]], 0.007, 8, 5), GOLD);
  },
  /** The small lamp and the sheet of music every player has before him at night. */
  scorelight: () => new Sewing('chest').add(box(0.14, 0.1, 0.004), 'glow #c9b68c', [-0.16, 0.05, -0.36], [-0.5, 0.3, 0]).add(tube([[-0.16, 0.0, -0.34], [-0.1, -0.08, -0.16]], 0.005, 3, 4), '#8d8d90').add(ball(0.013, 6), 'glow #ffe9b0', [-0.16, 0.115, -0.38]),
};
