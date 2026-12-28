// What a riding horse wears, laid round its skin as it was sculpted: bridle, reins, saddle cloth.
import * as THREE from 'three';
import { REST } from './horse-shape';
import { Pieces } from './pieces';

type Skin = THREE.BufferGeometry;
const LEATHER = '#2e1a10';

/** How far the skin reaches from a point in every direction of a plane; `at(turn)` 0 = up, a quarter = to the right (+x). */
function section(skin: Skin, middle: THREE.Vector3, along: THREE.Vector3, reach: number, off: number): (turn: number) => THREE.Vector3 {
  const BINS = 40;
  const right = new THREE.Vector3(1, 0, 0);
  const up = right.clone().cross(along).normalize();
  if (up.y < 0) up.negate();
  const far = new Array<number>(BINS).fill(0);
  const p = skin.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(middle);
    if (Math.abs(v.dot(along)) > 0.024) continue;
    const [x, y] = [v.dot(right), v.dot(up)];
    const r = Math.hypot(x, y);
    if (r > reach) continue;
    const k = Math.round((Math.atan2(x, y) / (2 * Math.PI)) * BINS + BINS) % BINS;
    far[k] = Math.max(far[k]!, r);
  }
  for (let k = 0; k < BINS; k++) if (!far[k]) {
    let [a, b] = [k, k];
    while (!far[(a + BINS) % BINS] && k - a < BINS) a--;
    while (!far[b % BINS] && b - k < BINS) b++;
    far[k] = ((far[(a + BINS) % BINS] || 0.1) + (far[b % BINS] || 0.1)) / 2;
  }
  const even = far.map((r, k) => Math.max(r, (far[(k + BINS - 1) % BINS]! + r + far[(k + 1) % BINS]!) / 3) + off);
  return (turn) => {
    const t = ((turn / (2 * Math.PI)) * BINS + BINS * 4) % BINS;
    const k = Math.floor(t);
    const r = even[k % BINS]! * (1 - t + k) + even[(k + 1) % BINS]! * (t - k);
    return middle.clone().addScaledVector(right, Math.sin(turn) * r).addScaledVector(up, Math.cos(turn) * r);
  };
}

function sheet(points: THREE.Vector3[][]): THREE.BufferGeometry {
  const wide = points[0]!.length;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat().flatMap((q) => [q.x, q.y, q.z]), 3));
  const index: number[] = [];
  for (let j = 0; j + 1 < points.length; j++) for (let i = 0; i + 1 < wide; i++) index.push(j * wide + i, (j + 1) * wide + i, j * wide + i + 1, j * wide + i + 1, (j + 1) * wide + i, (j + 1) * wide + i + 1);
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** `onHead` moves with the head's joint (given in the resting horse), `onBody` with the trunk. */
export function tack(skin: Skin): { onHead: THREE.Mesh; onBody: THREE.Mesh; bit: readonly [THREE.Vector3, THREE.Vector3] } {
  const [poll, mouth] = [new THREE.Vector3(0, 1.94, -1.05), new THREE.Vector3(0, 1.68, -1.4)];
  const along = mouth.clone().sub(poll).normalize();
  const ring = (t: number) => section(skin, poll.clone().lerp(mouth, t), along, 0.19, 0.007);
  const head = new Pieces();
  const band = (at: (turn: number) => THREE.Vector3, wide: number, paint: string): void => {
    const turns = Array.from({ length: 33 }, (_, i) => (i / 32) * 2 * Math.PI);
    head.add(sheet([-0.5, 0.5].map((k) => turns.map((a) => at(a).addScaledVector(along, k * wide)))), paint);
  };
  const [nose, brow] = [ring(0.7), ring(0.2)];
  band(nose, 0.024, LEATHER);
  band(brow, 0.022, LEATHER);
  const steps = [0.2, 0.33, 0.45, 0.58, 0.7, 0.86].map(ring);
  for (const k of [-1, 1]) {
    const turn = k * (Math.PI / 2 + 0.1);
    for (let i = 0; i + 1 < steps.length; i++) head.rod(steps[i]!(turn).toArray(), steps[i + 1]!(turn).toArray(), 0.0075, LEATHER, 5);
    head.add(new THREE.TorusGeometry(0.026, 0.005, 5, 14), '#c9a24a', steps[5]!(turn).toArray(), [0, Math.PI / 2, 0]);
    head.ball(0.013, '#c9a24a', brow(turn).toArray());
  }
  const bit = [steps[5]!(-Math.PI / 2 - 0.1), steps[5]!(Math.PI / 2 + 0.1)] as const;
  const onHead = head.mesh('bridle');
  onHead.position.set(0, -REST.head[0], -REST.head[1]);

  // the saddle cloth: over the back and down the sides, with a golden hem
  const body = new Pieces();
  const [N, M] = [16, 30];
  const rows = Array.from({ length: N + 1 }, (_, j) => section(skin, new THREE.Vector3(0, 1.2, -0.36 + (0.74 * j) / N), new THREE.Vector3(0, 0, 1), 0.42, 0.016));
  const DOWN = 1.95;
  const cloth = (a0: number, a1: number, j0: number, j1: number, n: number): THREE.BufferGeometry => sheet(rows.slice(j0, j1 + 1).map((r) => Array.from({ length: n + 1 }, (_, i) => r(a0 + ((a1 - a0) * i) / n))));
  body.add(cloth(-DOWN, DOWN, 1, N - 1, M), '#8e1518');
  body.add(cloth(-DOWN, DOWN, 0, 1, M), '#c9a24a').add(cloth(-DOWN, DOWN, N - 1, N, M), '#c9a24a');
  for (const k of [-1, 1]) body.add(cloth(k * DOWN, k * (DOWN + 0.13), 0, N, 2), '#c9a24a');
  // saddle of leather, girth, breast strap with a boss, stirrups
  const seat = Array.from({ length: 11 }, (_, j) => section(skin, new THREE.Vector3(0, 1.2, -0.24 + 0.05 * j), new THREE.Vector3(0, 0, 1), 0.42, 0.034 + 0.05 * Math.abs(j / 5 - 1) ** 3));
  const leather = (a0: number, a1: number, j0 = 0, j1 = 10): THREE.BufferGeometry => sheet(seat.slice(j0, j1 + 1).map((r) => Array.from({ length: 15 }, (_, i) => r(a0 + ((a1 - a0) * i) / 14))));
  body.add(leather(-0.95, 0.95), '#4a2a17');
  for (const k of [-1, 1]) body.add(leather(k * 0.9, k * 1.5, 1, 6), '#3d2213');
  const strap = (points: readonly THREE.Vector3[], r: number, paint = LEATHER): void => {
    for (let i = 0; i + 1 < points.length; i++) body.rod(points[i]!.toArray(), points[i + 1]!.toArray(), r, paint, 5);
  };
  const belly = section(skin, new THREE.Vector3(0, 1.2, -0.14), new THREE.Vector3(0, 0, 1), 0.48, 0.008);
  for (const dz of [-0.018, 0, 0.018]) strap(Array.from({ length: 21 }, (_, i) => belly(1.9 + (i / 20) * (2 * Math.PI - 3.8)).add(new THREE.Vector3(0, 0, dz))), 0.011);
  const chest = section(skin, new THREE.Vector3(0, 1.27, -0.3), new THREE.Vector3(0, 1, 0), 0.62, 0.012);
  const front = Array.from({ length: 23 }, (_, i) => chest(Math.PI / 2 + 0.12 + (i / 22) * (Math.PI - 0.24)));
  for (const dy of [-0.014, 0, 0.014]) strap(front.map((q) => q.clone().add(new THREE.Vector3(0, dy, 0))), 0.01);
  body.ball(0.036, '#c9a24a', front[11]!.toArray(), [1, 1, 0.5]);
  for (const i of [3, 6, 16, 19]) body.ball(0.016, '#c9a24a', front[i]!.toArray());
  for (const k of [-1, 1]) {
    body.rod([k * 0.33, 1.42, -0.12], [k * 0.4, 1.03, -0.19], 0.01, LEATHER, 5);
    body.add(new THREE.TorusGeometry(0.062, 0.008, 6, 16), '#b9bcc2', [k * 0.4, 0.975, -0.19], [0, 0.25 * k, 0]).box(0.12, 0.012, 0.05, '#b9bcc2', [k * 0.4, 0.92, -0.19]);
  }
  return { onHead, onBody: body.mesh('saddle cloth'), bit };
}
