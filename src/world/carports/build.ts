// Turns the list of parts of a carport into one mesh, so that it costs one draw call. Parts and picture come from
// tools/assets/carports/build.py. Here a part gets its finished length, its place in the picture, its colour and its age.
import * as THREE from 'three';
import type { Placement } from './fit';

/** First row, rows (of 1024) and repeats per metre along the grain; as BANDS in tools/assets/carports/build.py. */
const BANDS = [
  [0, 256, 1 / 2], // wood
  [256, 256, 1 / 4], // concrete
  [512, 128, 1 / 2], // zinc
  [640, 64, 1 / 2], // plain
  [704, 128, 1 / 8], // felt
  [832, 64, 1 / 6], // clay
  [896, 64, 1 / 6], // sheet
  [960, 64, 1 / 4], // moss
] as const;
const [WOOD, CONCRETE, ZINC, PLAIN, FELT, CLAY] = [0, 1, 2, 3, 4, 5];
/** Rows at both edges of a band that are not used: smaller versions of the picture mix them with the neighbour. */
const EDGE = 5;

export type Parts = ReadonlyMap<string, THREE.BufferGeometry>;

const fraction = (v: number): number => v - Math.floor(v);

/** One mesh from many parts. `wear` 0 … 1; `roof` = height above which rain and moss sit. */
export function assemble(list: readonly Placement[], parts: Parts, wear: number, seed: number): THREE.BufferGeometry {
  let [corners, indices] = [0, 0];
  for (const p of list) {
    const g = parts.get(p.part);
    if (!g) throw new Error(`carports: no part "${p.part}"`);
    corners += g.getAttribute('position').count;
    indices += g.index!.count;
  }
  const position = new Float32Array(corners * 3);
  const normal = new Int8Array(corners * 3);
  const color = new Uint8Array(corners * 4);
  const uv = new Float32Array(corners * 2);
  const index = new Uint32Array(indices);
  const [m, e, q, n, v] = [new THREE.Matrix4(), new THREE.Euler(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()];
  const [at, one] = [new THREE.Vector3(), new THREE.Vector3()];
  let [c, k] = [0, 0];
  for (const [i, p] of list.entries()) {
    const g = parts.get(p.part)!;
    const [P, N, C, U] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('color'), g.getAttribute('uv')];
    const box = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox!);
    const scale = p.scale ?? [1, 1, 1];
    q.setFromEuler(e.set(p.turn?.[1] ?? 0, p.turn?.[0] ?? 0, p.turn?.[2] ?? 0, 'YXZ'));
    m.compose(at.set(...p.at), q, one.set(1, 1, 1));
    // how far each half moves outwards
    const grow = [0, 1, 2].map((a) => (p.size?.[a] ? (p.size[a]! - (box.max.getComponent(a) - box.min.getComponent(a))) / 2 : 0));
    // every piece shows another stretch of the picture
    const luck = [fraction(Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453), fraction(Math.sin(i * 39.3468 + seed * 11.135) * 24634.6345)];
    for (let j = 0; j < P.count; j++) {
      const l = [0, 1, 2].map((a) => {
        const s = P.getComponent(j, a);
        return (s + (s > 1e-4 ? grow[a]! : s < -1e-4 ? -grow[a]! : 0)) * scale[a]!;
      });
      n.set(N.getX(j) / scale[0], N.getY(j) / scale[1], N.getZ(j) / scale[2]).normalize();
      const code = Math.round(U.getX(j));
      const [band, grain] = [code % 8, code >> 3];
      const [first, rows, repeat] = BANDS[band]!;
      // across the grain: of the two other axes the one that lies in the face
      const others = [0, 1, 2].filter((a) => a !== grain) as [number, number];
      const across = Math.abs(n.getComponent(others[0])) > Math.abs(n.getComponent(others[1])) ? others[1] : others[0];
      const high = (rows - 2 * EDGE) / 1024 / repeat; // metres of picture across
      const wide = Math.max(1e-6, (box.max.getComponent(across) - box.min.getComponent(across) + 2 * grow[across]!) * scale[across]!);
      const low = (box.min.getComponent(across) - grow[across]!) * scale[across]!;
      const from = wide < high ? luck[1]! * (high - wide) : 0;
      const t = (l[across]! - low) * Math.min(1, high / wide) + from;
      // a bent sheet: the way along the bow, or its sides would show drawn-out spots
      const along = p.part.startsWith('arch') ? Math.atan2(l[1]! / scale[1], l[0]! / scale[0]) * ((scale[0] + scale[1]) / 2) : l[grain]!;
      uv[c * 2] = along * repeat + luck[0]!;
      uv[c * 2 + 1] = (first + EDGE) / 1024 + t * repeat;

      v.set(l[0]!, l[1]!, l[2]!).applyMatrix4(m).toArray(position, c * 3);
      n.applyQuaternion(q);
      normal[c * 3] = Math.round(n.x * 127);
      normal[c * 3 + 1] = Math.round(n.y * 127);
      normal[c * 3 + 2] = Math.round(n.z * 127);
      const painted = U.getY(j) > 0.5;
      const rgb = [C.getX(j), C.getY(j), C.getZ(j)].map((s, a) => (painted ? s * p.tint[a]! : s * (p.part.startsWith('mat') || p.part.startsWith('grass') ? p.tint[a]! : 1)));
      // light gathers on the crests of a corrugated sheet; far away the mean of both
      if (p.part === 'arch') for (let a = 0; a < 3; a++) rgb[a]! *= Math.abs(Math.abs(P.getZ(j)) - 0.045) < 0.01 ? 1.12 : 0.62;
      else if (p.part === 'arch0') for (let a = 0; a < 3; a++) rgb[a]! *= 0.87;
      age(rgb, band, v, n, wear, seed);
      for (let a = 0; a < 3; a++) color[c * 4 + a] = Math.round(255 * Math.min(1, Math.max(0, rgb[a]!)));
      c++;
    }
    const I = g.index!;
    for (let j = 0; j < I.count; j++) index[k++] = c - P.count + I.getX(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); // fourth channel 0 = what the picture shows (dressing/materials.ts)
  out.setIndex(new THREE.BufferAttribute(corners < 65536 ? new Uint16Array(index) : index, 1));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

/** What years do: wood goes grey where sun and rain reach it, feet get dark, moss sits on what looks up. */
function age(c: number[], band: number, at: THREE.Vector3, n: THREE.Vector3, wear: number, seed: number): void {
  const spot = 0.5 + 0.5 * Math.sin(at.x * 2.1 + seed * 40) * Math.cos(at.z * 1.7 + at.y * 2.3 + seed * 17);
  const mix = (to: readonly [number, number, number], k: number): void => void c.forEach((v, i) => (c[i] = v + (to[i]! - v) * k));
  if (band === WOOD) {
    const lum = (c[0]! + c[1]! + c[2]!) / 3;
    mix([lum * 1.5 + 0.05, lum * 1.45 + 0.05, lum * 1.35 + 0.045], wear * 0.6 * (0.4 + 0.6 * spot));
  }
  if (band === ZINC || band === PLAIN) mix([c[0]! * 0.75, c[1]! * 0.72, c[2]! * 0.66], wear * 0.6 * spot);
  if (n.y > 0.35 && (band === FELT || band === CLAY || band === CONCRETE)) mix([0.12, 0.15, 0.05], Math.max(0, wear * 1.3 - 0.25) * 0.75 * spot);
  // splashes from the ground
  if (at.y < 0.5 && band !== ZINC) {
    const wet = (1 - Math.max(0, at.y) / 0.5) * (0.25 + 0.35 * wear);
    mix([c[0]! * 0.45, c[1]! * 0.47, c[2]! * 0.38], wet);
  }
}
