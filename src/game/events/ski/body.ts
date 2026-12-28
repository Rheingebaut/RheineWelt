// The racers' bodies: figures of the people pack drawn tight into a racing suit (suits.ts) and set, joint by joint, into the poses of
// skier.ts. Worked out on the processor into one mesh of suits and one small mesh for each head, with the race's existing shader.
import * as THREE from 'three';
import type { FigureLibrary } from '../../../people/library';
import { glowMaterial } from '../../../world/market/look';
import { joint, type P, type Pose } from './skier';
import { onSuit } from './suits';

/** Whose faces they have; short hair that goes under a thin cap. */
const FACES = ['man_denim', 'man_argyle', 'player', 'man_jacket', 'man_vest', 'woman_sport', 'man_senior', 'woman_cardigan'] as const;
const HEAD = /Head|Eye|Jaw|MJaw|Masseter|lip|Lip|Caninus|Cheek|Mouth|Eyebrow|Nose|Tongue/;
/** Points of one suit at most: the finest body has 8000 triangles. */
const SUIT_POINTS = 8600 * 3;

/** Bones between joints, and how thick a tight suit is there, metres: at the upper joint, in the middle, at the lower joint. */
const THICK: Record<string, readonly [string, number, number, number]> = {
  UpperArm: ['Forearm', 0.062, 0.05, 0.043], Forearm: ['Hand', 0.044, 0.041, 0.029],
  Thigh: ['Calf', 0.096, 0.078, 0.057], Calf: ['Foot', 0.056, 0.058, 0.038],
};

interface Part {
  /** Resting points, normals, and for each up to four joints with their shares. */
  p: Float32Array;
  n: Float32Array;
  j: Uint16Array;
  w: Float32Array;
  count: number;
}
interface Body {
  names: string[];
  parent: number[];
  rest: THREE.Vector3[];
  head: Part & { geometry: THREE.BufferGeometry; map: THREE.Texture; face: number };
  suit: Part & { index: Uint32Array; back: Uint8Array };
}
/** Where things are fastened after a pose was taken. */
export interface Taken {
  head: { at: THREE.Vector3; turn: THREE.Quaternion };
  chest: { at: THREE.Vector3; turn: THREE.Quaternion };
  /** How far glasses must stand out to clear the cheeks and brows: 1 = an oval of 0.079 by 0.108 m. */
  face: number;
  /** Middle of the closed hands, and the feet at the ankle. */
  hands: [P, P];
  ankles: [P, P];
}
const UP = new THREE.Vector3(0, 1, 0);
const vec = (p: P): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
const arr = (v: THREE.Vector3): P => [v.x, v.y, v.z];

export class RacerBodies {
  readonly root = new THREE.Group();
  private kinds: Body[] = [];
  private suits: THREE.Mesh;
  private heads: THREE.Mesh[] = [];
  private seen = 0;
  private turn: THREE.Quaternion[] = [];
  private at: THREE.Vector3[] = [];

  constructor(private figures: FigureLibrary, suit: THREE.Material, readonly night: { value: number }, private most: number) {
    const g = new THREE.BufferGeometry();
    const n = most * SUIT_POINTS;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n * 3), 3, true).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(n * 3).fill(255), 3, true));
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Uint8Array(n), 1, true));
    this.suits = new THREE.Mesh(g, suit);
    this.suits.name = 'racing suits';
    this.dressed(this.suits);
    this.root.name = 'racers';
    this.root.add(this.suits);
  }

  private dressed(m: THREE.Mesh): void {
    m.frustumCulled = false;
    m.userData.shadow = 'both';
    m.visible = false;
  }

  get ready(): boolean {
    return this.kinds.length > 0;
  }
  /** True when the bodies on show are the finest ones. */
  fine = false;

  /** Coarse bodies for play, the finest for a large picture. */
  async load(fine: boolean): Promise<void> {
    const list = await Promise.all(FACES.map(async (id) => {
      const info = this.figures.list().find((f) => f.id === id);
      const file = info && (await this.figures.file(info.lod[fine ? 'near' : 'far'].file));
      return file ? read(file.scene) : null;
    }));
    const kinds = list.filter((b): b is Body => !!b);
    if (!kinds.length) return;
    this.kinds = kinds;
    this.fine = fine;
    for (const h of this.heads) {
      h.removeFromParent();
      h.geometry.dispose();
    }
    this.heads = Array.from({ length: this.most }, (_, i) => {
      const b = this.kinds[i % this.kinds.length]!;
      const old = this.heads[i];
      const g = b.head.geometry.clone();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.head.count * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b.head.count * 3), 3, true).setUsage(THREE.DynamicDrawUsage));
      const material = (old?.material as THREE.MeshStandardMaterial | undefined) ?? glowMaterial('racer', b.head.map, this.night);
      material.map = b.head.map;
      const m = new THREE.Mesh(g, material);
      m.name = `racer's head ${i}`;
      this.dressed(m);
      m.layers.mask = this.suits.layers.mask;
      this.root.add(m);
      m.updateMatrixWorld(true);
      return m;
    });
  }

  begin(): void {
    this.seen = 0;
    for (const h of this.heads) h.visible = false;
  }

  /** Sets racer number `slot` into a pose at `m`; null when there is no room for him. */
  add(slot: number, suit: number, q: Pose, m: THREE.Matrix4): Taken | null {
    const head = this.heads[slot];
    if (!head || this.seen >= this.most) return null;
    const b = this.kinds[slot % this.kinds.length]!;
    const taken = this.pose(b, q);
    const g = this.suits.geometry;
    const from = this.seen * SUIT_POINTS;
    const [p, n, uv] = [g.getAttribute('position').array as Float32Array, g.getAttribute('normal').array as Int8Array, g.getAttribute('uv').array as Float32Array];
    const { index } = b.suit;
    const [sp, sn] = this.skin(b.suit, m);
    const count = Math.min(SUIT_POINTS, index.length);
    for (let i = 0; i < count; i++) {
      const [k, o] = [index[i]! * 3, (from + i) * 3];
      p[o] = sp[k]!;
      p[o + 1] = sp[k + 1]!;
      p[o + 2] = sp[k + 2]!;
      n[o] = sn[k]! * 127;
      n[o + 1] = sn[k + 1]! * 127;
      n[o + 2] = sn[k + 2]! * 127;
      const [u, v] = onSuit(suit, !!b.suit.back[(i / 3) | 0], b.suit.p[k]!, b.suit.p[k + 1]!);
      uv[(from + i) * 2] = u;
      uv[(from + i) * 2 + 1] = v;
    }
    p.fill(0, (from + count) * 3, (from + SUIT_POINTS) * 3); // nothing to see of the rest
    const [hp, hn] = this.skin(b.head, m);
    const [a, c] = [head.geometry.getAttribute('position') as THREE.BufferAttribute, head.geometry.getAttribute('normal') as THREE.BufferAttribute];
    (a.array as Float32Array).set(hp.subarray(0, b.head.count * 3));
    for (let i = 0; i < b.head.count * 3; i++) (c.array as Int8Array)[i] = hn[i]! * 127;
    a.needsUpdate = c.needsUpdate = true;
    head.visible = true;
    this.seen++;
    return taken;
  }

  finish(): void {
    const g = this.suits.geometry;
    g.setDrawRange(0, this.seen * SUIT_POINTS);
    for (const k of ['position', 'normal', 'uv'] as const) {
      const a = g.getAttribute(k) as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.seen * SUIT_POINTS * a.itemSize);
      a.needsUpdate = true;
    }
    this.suits.visible = this.seen > 0;
  }

  set layer(l: number) {
    for (const m of [this.suits, ...this.heads]) m.layers.set(l);
  }

  // ---------------------------------------------------------------- joints
  private pose(b: Body, q: Pose): Taken {
    const { rest, parent } = b;
    this.current = rest;
    const id = (n: string): number => b.names.indexOf(n);
    const turn = (this.turn = b.names.map((_, i) => this.turn[i] ?? new THREE.Quaternion()));
    const at = (this.at = b.names.map((_, i) => this.at[i] ?? new THREE.Vector3()));
    const own = new Map<number, THREE.Quaternion>();
    // the trunk bends evenly from the hips to the shoulders; the head looks where he goes
    const lean = new THREE.Quaternion().setFromUnitVectors(UP, vec(q.chest).sub(vec(q.hip)).normalize());
    const part = (k: number): THREE.Quaternion => new THREE.Quaternion().slerp(lean, k);
    const looks = vec(q.head).sub(vec(q.chest)).normalize();
    const nod = new THREE.Quaternion().setFromUnitVectors(UP, looks);
    for (const [n, k] of [['Pelvis', 0.7], ['Spine', 0.86], ['Spine1', 1], ['Spine2', 1.08]] as const) own.set(id(n), part(k));
    own.set(id('Neck'), new THREE.Quaternion().slerp(nod, 0.62));
    own.set(id('Head'), new THREE.Quaternion().slerp(nod, 0.2));
    const place = (i: number): void => {
      const up = parent[i]!;
      if (up < 0) at[i]!.copy(vec(q.hip));
      else at[i]!.copy(rest[i]!).sub(rest[up]!).applyQuaternion(turn[up]!).add(at[up]!);
      turn[i]!.copy(own.get(i) ?? (up < 0 ? new THREE.Quaternion() : turn[up]!));
    };
    // from the hips outwards; arms and legs once their first joint has its place
    const between = (a: string, c: string): { way: THREE.Vector3; long: number } => {
      const way = rest[id(c)]!.clone().sub(rest[id(a)]!);
      return { long: way.length(), way: way.normalize() };
    };
    const hands: [P, P] = [[0, 0, 0], [0, 0, 0]];
    const ankles: [P, P] = [[0, 0, 0], [0, 0, 0]];
    b.names.forEach((name, i) => {
      place(i);
      const side = name[0] === 'R' ? 1 : -1;
      const s = side > 0 ? 1 : 0;
      const bone = name.slice(2);
      if (bone === 'UpperArm') {
        const [u, f] = [between(name, `${name[0]}_Forearm`), between(`${name[0]}_Forearm`, `${name[0]}_Hand`)];
        // the hand goes where the pose has it, seen from this figure's own shoulder; the wrist is a little short of the grip
        const goal = vec(q.hands[s]).sub(vec(q.shoulders[s])).add(at[i]!);
        const elbow = vec(joint(arr(at[i]!), arr(goal), [u.long, f.long], q.rifle ? [side * 0.5, -1, 0] : [side * 0.75, -0.45, 0.6]));
        const wrist = goal.clone().sub(elbow).setLength(f.long).add(elbow);
        own.set(i, new THREE.Quaternion().setFromUnitVectors(u.way, elbow.clone().sub(at[i]!).normalize()));
        const fore = new THREE.Quaternion().setFromUnitVectors(f.way, wrist.clone().sub(elbow).normalize());
        own.set(id(`${name[0]}_Forearm`), fore);
        own.set(id(`${name[0]}_Hand`), fore);
        // fingers closed round the grip: towards the palm, which looks down in the resting figure
        for (const [finger, a, c] of [['Finger0', 0.15, 0.4], ['Finger1', 0.75, 0.95], ['Finger2', 0.8, 1], ['Finger3', 0.85, 1], ['Finger4', 0.9, 1]] as const) for (const [k, angle] of [['', a], ['1', a + c], ['2', a + c * 1.9]] as const) {
          const n = id(`${name[0]}_${finger}${k}`);
          if (n >= 0) own.set(n, fore.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * angle)));
        }
        turn[i]!.copy(own.get(i)!);
        const grip = f.way.clone().multiplyScalar(0.085).add(new THREE.Vector3(-side * 0.025, -0.025, 0)).applyQuaternion(fore).add(wrist);
        hands[s] = arr(grip);
      } else if (bone === 'Thigh') {
        const [u, f] = [between(name, `${name[0]}_Calf`), between(`${name[0]}_Calf`, `${name[0]}_Foot`)];
        const goal = vec(q.feet[s]).add(new THREE.Vector3(0, 0.075, 0.05));
        const knee = vec(joint(arr(at[i]!), arr(goal), [u.long, f.long], [side * 0.12 - Math.sin(q.skis[s]) * 0.7, 0, -1]));
        const ankle = goal.clone().sub(knee).setLength(f.long).add(knee);
        own.set(i, new THREE.Quaternion().setFromUnitVectors(u.way, knee.clone().sub(at[i]!).normalize()));
        own.set(id(`${name[0]}_Calf`), new THREE.Quaternion().setFromUnitVectors(f.way, ankle.clone().sub(knee).normalize()));
        const flat = new THREE.Quaternion().setFromAxisAngle(UP, q.skis[s]);
        own.set(id(`${name[0]}_Foot`), flat);
        own.set(id(`${name[0]}_Toe0`), flat);
        turn[i]!.copy(own.get(i)!);
        ankles[s] = arr(ankle);
      }
    });
    const [h, c] = [id('Head'), id('Spine2')];
    return { head: { at: at[h]!.clone(), turn: turn[h]!.clone() }, chest: { at: at[c]!.clone(), turn: turn[c]!.clone() }, face: b.head.face, hands, ankles };
  }

  private out = new Float32Array(0);
  private outN = new Float32Array(0);
  /** All points of a part where the joints now have them, seen from `m`. */
  private skin(part: Part, m: THREE.Matrix4): [Float32Array, Float32Array] {
    if (this.out.length < part.count * 3) [this.out, this.outN] = [new Float32Array(part.count * 3), new Float32Array(part.count * 3)];
    const { out, outN, at, turn } = this;
    const rest = this.current!;
    // each joint's whole movement as twelve numbers
    const t = new Float32Array(at.length * 12);
    const [e, q] = [new THREE.Matrix4(), new THREE.Vector3()];
    for (let i = 0; i < at.length; i++) {
      e.makeRotationFromQuaternion(turn[i]!);
      q.copy(rest[i]!).applyQuaternion(turn[i]!).negate().add(at[i]!);
      e.setPosition(q).premultiply(m);
      const a = e.elements;
      t.set([a[0]!, a[4]!, a[8]!, a[12]!, a[1]!, a[5]!, a[9]!, a[13]!, a[2]!, a[6]!, a[10]!, a[14]!], i * 12);
    }
    const { p, n, j, w } = part;
    for (let i = 0; i < part.count; i++) {
      const [x, y, z, a, b, c] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!, n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!];
      let [ox, oy, oz, na, nb, nc] = [0, 0, 0, 0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const s = w[i * 4 + k]!;
        if (!s) continue;
        const o = j[i * 4 + k]! * 12;
        ox += s * (t[o]! * x + t[o + 1]! * y + t[o + 2]! * z + t[o + 3]!);
        oy += s * (t[o + 4]! * x + t[o + 5]! * y + t[o + 6]! * z + t[o + 7]!);
        oz += s * (t[o + 8]! * x + t[o + 9]! * y + t[o + 10]! * z + t[o + 11]!);
        na += s * (t[o]! * a + t[o + 1]! * b + t[o + 2]! * c);
        nb += s * (t[o + 4]! * a + t[o + 5]! * b + t[o + 6]! * c);
        nc += s * (t[o + 8]! * a + t[o + 9]! * b + t[o + 10]! * c);
      }
      const l = Math.hypot(na, nb, nc) || 1;
      out.set([ox, oy, oz], i * 3);
      outN.set([na / l, nb / l, nc / l], i * 3);
    }
    return [out, outN];
  }
  private current: THREE.Vector3[] | null = null;
}

/** Reads one body of the pack: the head as it is, everything else drawn tight for the suit. */
function read(scene: THREE.Object3D): Body | null {
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  const first = meshes[0];
  if (!first) return null;
  // parents before children
  const bones = first.skeleton.bones;
  const names = bones.map((b) => b.name);
  const rest = first.skeleton.boneInverses.map((m) => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()));
  // the joints of the face hang from helpers that are no joints themselves: the next joint above counts
  const parent = bones.map((b) => {
    let up = b.parent;
    while (up && !bones.includes(up as THREE.Bone)) up = up.parent;
    return bones.indexOf(up as THREE.Bone);
  });
  if (parent.some((p, i) => p >= i)) return null;
  const heads: { p: number[]; n: number[]; uv: number[]; j: number[]; w: number[]; index: number[] } = { p: [], n: [], uv: [], j: [], w: [], index: [] };
  const suit: typeof heads = { p: [], n: [], uv: [], j: [], w: [], index: [] };
  let map: THREE.Texture | null = null;
  const v = new THREE.Vector3();
  for (const mesh of meshes) {
    const material = mesh.material as THREE.MeshStandardMaterial;
    const kind = material.name;
    if (/opacity|glasses|gear/.test(kind)) continue;
    const g = mesh.geometry;
    const [p, n, uv, ji, jw] = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].map((k) => g.getAttribute(k)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    const whole = /head/.test(kind) ? true : /body/.test(kind) ? false : null; // the coarse body is of one piece
    const isHead = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) {
      let [best, most] = [0, -1];
      for (let k = 0; k < 4; k++) if (jw.getComponent(i, k) > most) [best, most] = [ji.getComponent(i, k), jw.getComponent(i, k)];
      isHead[i] = Number(whole ?? (HEAD.test(names[best]!) || names[best] === 'Neck'));
    }
    if (whole !== false) map = material.map;
    const to: { o: typeof heads; at: Int32Array }[] = [suit, heads].map((o) => ({ o, at: new Int32Array(p.count).fill(-1) }));
    const index = g.index!;
    for (let i = 0; i < index.count; i += 3) {
      const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      const { o, at } = to[tri.some((k) => isHead[k]) ? 1 : 0]!;
      for (const k of tri) {
        if (at[k]! < 0) {
          at[k] = o.p.length / 3;
          v.fromBufferAttribute(p, k).applyMatrix4(mesh.bindMatrix);
          o.p.push(v.x, v.y, v.z);
          v.fromBufferAttribute(n, k);
          o.n.push(v.x, v.y, v.z);
          o.uv.push(uv.getX(k), uv.getY(k));
          for (let c = 0; c < 4; c++) {
            o.j.push(ji.getComponent(k, c));
            o.w.push(jw.getComponent(k, c));
          }
        }
        o.index.push(at[k]!);
      }
    }
  }
  if (!map || !heads.p.length || !suit.p.length) return null;
  const part = (o: typeof heads): Part => ({ p: Float32Array.from(o.p), n: Float32Array.from(o.n), j: Uint16Array.from(o.j), w: Float32Array.from(o.w), count: o.p.length / 3 });
  const [h, s] = [part(heads), part(suit)];
  const id = (n: string): number => names.indexOf(n);
  tight(s, names, rest);
  underCap(h, rest[id('Head')]!);
  smooth(s, suit.index);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(heads.uv), 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(h.count * 3).fill(255), 3, true));
  geometry.setAttribute('aGlow', new THREE.BufferAttribute(new Uint8Array(h.count), 1, true));
  geometry.setIndex(heads.index);
  const index = Uint32Array.from(suit.index);
  const back = Uint8Array.from({ length: index.length / 3 }, (_, i) => Number(s.n[index[i * 3]! * 3 + 2]! + s.n[index[i * 3 + 1]! * 3 + 2]! + s.n[index[i * 3 + 2]! * 3 + 2]! > 0));
  return { names, parent, rest, head: { ...h, geometry, map, face: faceOf(h, rest[id('Head')]!) }, suit: { ...s, index, back } };
}

/** Beyond `most` only a little of the way is left: loose cloth becomes a tight suit. */
const draw = (r: number, most: number): number => (r > most ? most + (r - most) * 0.12 : r);

function tight(o: Part, names: readonly string[], rest: readonly THREE.Vector3[]): void {
  const [v, a, way, off] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < o.count; i++) {
    let [best, most] = [0, -1];
    for (let k = 0; k < 4; k++) if (o.w[i * 4 + k]! > most) [best, most] = [o.j[i * 4 + k]!, o.w[i * 4 + k]!];
    const name = names[best]!;
    v.fromArray(o.p, i * 3);
    const limb = THICK[name.slice(2)];
    if (limb && /^[LR]_/.test(name)) {
      a.copy(rest[best]!);
      way.copy(rest[names.indexOf(`${name[0]}_${limb[0]}`)]!).sub(a);
      const t = Math.max(0, Math.min(1, off.copy(v).sub(a).dot(way) / way.lengthSq()));
      const thick = t < 0.5 ? limb[1] + (limb[2] - limb[1]) * t * 2 : limb[2] + (limb[3] - limb[2]) * (t * 2 - 1);
      a.addScaledVector(way, t);
      off.copy(v).sub(a);
      const r = off.length();
      if (r > 1e-5) v.copy(a).addScaledVector(off, draw(r, thick) / r);
    } else if (/Pelvis|Spine|Clavicle/.test(name)) {
      // an oval that is widest at the chest
      const z0 = 0.012;
      const y = v.y;
      const wide = y < 1 ? 0.158 : y < 1.15 ? 0.158 - (y - 1) * 0.13 : Math.min(0.185, 0.1385 + (y - 1.15) * 0.24);
      const deep = y < 1 ? 0.118 : y < 1.15 ? 0.118 - (y - 1) * 0.12 : Math.min(0.122, 0.1 + (y - 1.15) * 0.16);
      if (y < 1.42) {
        const r = Math.hypot(v.x / wide, (v.z - z0) / deep);
        if (r > 1) {
          const k = draw(r, 1) / r;
          v.x *= k;
          v.z = z0 + (v.z - z0) * k;
        }
      }
    }
    v.toArray(o.p, i * 3);
  }
}

/** The skull under the cap, in the frame of the joint of the head: height of its brim, crown, and half its width and depth. */
export const SKULL = { brim: 0.128, crown: 0.208, wide: 0.08, front: -0.104, back: 0.09 } as const;
/** Hair is pressed in where the cap sits. */
function underCap(o: Part, at: THREE.Vector3): void {
  const mid = (SKULL.front + SKULL.back) / 2;
  const deep = (SKULL.back - SKULL.front) / 2;
  for (let i = 0; i < o.count; i++) {
    const [x, y, z] = [o.p[i * 3]! - at.x, o.p[i * 3 + 1]! - at.y, o.p[i * 3 + 2]! - at.z];
    // the brim lies lower at the back
    const low = SKULL.brim - 0.05 * Math.max(0, Math.min(1, (z + 0.03) / 0.1));
    if (y < low) continue;
    const h = Math.min(1, (y - low) / (SKULL.crown - low));
    const r = Math.sqrt(1 - h * h * 0.92);
    const k = Math.hypot(x / (SKULL.wide * r), (z - mid) / (deep * r));
    const q = k > 1 ? 1 / k : 1;
    o.p[i * 3] = at.x + x * q;
    o.p[i * 3 + 1] = at.y + Math.min(y, SKULL.crown);
    o.p[i * 3 + 2] = at.z + mid + (z - mid) * q;
  }
}

/** See `Taken.face`: the furthest of cheeks and brows where the lens is; the nose has its notch. */
function faceOf(o: Part, at: THREE.Vector3): number {
  let most = 1;
  for (let i = 0; i < o.count; i++) {
    const [x, y, z] = [(o.p[i * 3]! - at.x) / 0.079, o.p[i * 3 + 1]! - at.y, (-0.007 - (o.p[i * 3 + 2]! - at.z)) / 0.108];
    const side = Math.abs(Math.atan2(x, z));
    if (side < 1.12 && y > (side < 0.3 ? 0.09 : 0.072) && y < 0.12) most = Math.max(most, Math.hypot(x, z));
  }
  return Math.min(1.22, most + 0.035);
}

/** New normals after the cloth was drawn in, the same for points that lie on one another. */
function smooth(o: Part, index: readonly number[]): void {
  const at = new Map<string, THREE.Vector3>();
  const key = (i: number): string => `${Math.round(o.p[i * 3]! * 2000)} ${Math.round(o.p[i * 3 + 1]! * 2000)} ${Math.round(o.p[i * 3 + 2]! * 2000)}`;
  const keys = Array.from({ length: o.count }, (_, i) => key(i));
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i]!, index[i + 1]!, index[i + 2]!] as const;
    a.fromArray(o.p, t[0] * 3);
    b.fromArray(o.p, t[1] * 3).sub(a);
    c.fromArray(o.p, t[2] * 3).sub(a);
    b.cross(c);
    for (const k of t) {
      const s = at.get(keys[k]!);
      if (s) s.add(b);
      else at.set(keys[k]!, b.clone());
    }
  }
  for (const s of at.values()) s.normalize();
  for (let i = 0; i < o.count; i++) at.get(keys[i]!)?.toArray(o.n, i * 3);
}
