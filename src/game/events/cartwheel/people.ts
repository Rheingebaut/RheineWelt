// People for one picture (`forPhoto`): the detailed bodies of the people pack, each posed once and then left alone. They
// get summer clothes laid over what the file gives them: the skin of the body itself, a little fatter, in a painted cloth.
// The playing game never loads this file.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { FigureLibrary } from '../../../people/library';
import { handsTo } from '../../../vehicles/rider';
import { SEEN_BENT, seenBent, stretched } from '../shared/crowd/moves';

/** Painted in metres: x to the wearer's left as one sees him from the front, y up from 0.75 m under the neck. */
export interface Shirt {
  base: string;
  /** A band from one shoulder to the other hip. */
  sash?: string;
  /** Rings round the body. */
  rings?: string;
  /** The start number, before the chest and on the back. */
  number?: number;
  club?: string;
}
export interface Look {
  kind: string;
  size: number;
  variant?: number;
  child?: boolean;
  shirt?: Shirt;
  /** Colour, and share of the thigh they cover. */
  shorts?: [string, number];
  /** Colour of the bare skin, where the file has long sleeves or trousers. */
  arms?: string;
  legs?: string;
  hat?: 'straw' | 'cap' | 'sun';
  hatColour?: string;
}
export type Doing = 'stands' | 'claps' | 'films' | 'cheers' | 'times' | 'writes' | 'leans' | 'free';

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const PX = 1024;
const WIDE = 1.2;
const SLEEVE = 0.62;
const NECK = 0.75;

function shirtPicture(s: Shirt, hem: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = PX;
  const p = c.getContext('2d')!;
  p.fillStyle = s.base;
  p.fillRect(0, 0, PX, PX);
  const m = PX / WIDE;
  const y = (v: number): number => (1 - v) * PX;
  for (const k of [0, 1]) {
    p.save();
    p.beginPath();
    p.rect(k * PX * 0.5, y(0.8), PX / 2, y(0) - y(0.8));
    p.clip();
    p.translate((k + 0.5) * PX * 0.5, 0);
    if (s.rings) for (let i = 0; i < 9; i++) (p.fillStyle = s.rings), p.fillRect(-m, y(0.74 - i * 0.075), 2 * m, 0.032 * PX);
    if (s.sash) {
      p.save();
      p.translate(0, y(0.46));
      p.rotate(k ? 0.72 : -0.72);
      p.fillStyle = s.sash;
      p.fillRect(-m, -0.06 * PX, 2 * m, 0.12 * PX);
      p.fillStyle = 'rgba(255,255,255,.75)';
      p.fillRect(-m, -0.046 * PX, 2 * m, 5), p.fillRect(-m, 0.041 * PX, 2 * m, 5);
      p.restore();
    }
    if (s.number !== undefined) {
      const [w, h] = [0.2 * m, 0.165 * PX];
      const top = y(0.575);
      p.fillStyle = 'rgba(0,0,0,.25)';
      p.fillRect(-w / 2 + 4, top + 5, w, h);
      p.fillStyle = '#fbfbf7';
      p.fillRect(-w / 2, top, w, h);
      p.fillStyle = '#b8231c';
      p.fillRect(-w / 2, top, w, h * 0.17);
      p.textAlign = 'center';
      p.textBaseline = 'middle';
      p.fillStyle = '#ffffff';
      p.font = `700 ${Math.round(h * 0.125)}px Helvetica, Arial, sans-serif`;
      p.fillText('RADSCHLAG 2006', 0, top + h * 0.095, w * 0.94);
      p.fillStyle = '#15161a';
      p.font = `700 ${Math.round(h * 0.68)}px Helvetica, Arial, sans-serif`;
      p.fillText(String(s.number), 0, top + h * 0.6, w * 0.92);
      p.fillStyle = '#8b8f94';
      for (const a of [-1, 1]) for (const b of [0.05, 0.95]) p.beginPath(), p.arc(a * w * 0.46, top + h * b, 4, 0, 7), p.fill();
    } else if (s.club) {
      p.textAlign = 'center';
      p.fillStyle = 'rgba(255,255,255,.9)';
      p.font = '700 34px "Trebuchet MS", sans-serif';
      s.club.split('|').forEach((t, i) => p.fillText(t, 0, y(0.52) + i * 38, 0.26 * m));
    }
    // seam and end of the cloth, and the opening for the neck
    p.fillStyle = 'rgba(0,0,0,.16)';
    p.fillRect(-m, y(hem + 0.022), 2 * m, 3);
    p.globalCompositeOperation = 'destination-out';
    p.fillStyle = '#000';
    p.fillRect(-m, y(hem), 2 * m, PX);
    p.beginPath();
    p.ellipse(0, y(NECK + 0.03), 0.082 * m, (k ? 0.05 : 0.095) * PX, 0, 0, 7);
    p.fill();
    p.restore();
  }
  // sleeves: the strip above, from the shoulder up to the cut
  const end = 0.8 + 0.2 * (0.5 / SLEEVE);
  p.fillStyle = 'rgba(0,0,0,.18)';
  p.fillRect(0, y(end - 0.012), PX, 4);
  p.clearRect(0, 0, PX, y(end));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** One colour, ending cleanly at `cut` (share of the picture's height). */
function plainPicture(colour: string, cut: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  [c.width, c.height] = [8, 256];
  const p = c.getContext('2d')!;
  p.fillStyle = colour;
  p.fillRect(0, 0, 8, 256);
  p.fillStyle = 'rgba(0,0,0,.2)';
  p.fillRect(0, (1 - cut) * 256 + 5, 8, 2);
  p.clearRect(0, 0, 8, (1 - cut) * 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const q0 = new THREE.Quaternion();
function turnWorld(o: THREE.Object3D, by: THREE.Quaternion): void {
  const parent = o.parent!.getWorldQuaternion(new THREE.Quaternion());
  o.quaternion.premultiply(q0.copy(parent).invert().multiply(by).multiply(parent));
  o.updateWorldMatrix(false, true);
}

/** Somebody who stands in the picture. */
export class Person {
  readonly root = new THREE.Group();
  doing: Doing = 'free';
  private bones = new Map<string, THREE.Bone>();
  private rest = new Map<string, THREE.Vector3>();
  private back = new Map<string, THREE.Matrix4>();

  constructor(readonly look: Look, body: THREE.Object3D) {
    this.root.add(body);
    this.root.name = `picture ${look.kind}`;
    body.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.frustumCulled = false;
      m.userData.shadow = 'both';
      if (/gear/.test((m.material as THREE.Material).name)) m.visible = false; // bags of the story's young people
      m.skeleton.bones.forEach((b, i) => {
        this.bones.set(b.name, b);
        this.back.set(b.name, m.skeleton.boneInverses[i]!);
        this.rest.set(b.name, V().setFromMatrixPosition(m.skeleton.boneInverses[i]!.clone().invert()));
      });
    });
  }

  bone(name: string): THREE.Bone {
    return this.bones.get(name)!;
  }
  /** Where a joint is, in the world. */
  at(name: string): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return V().setFromMatrixPosition(this.bone(name).matrixWorld);
  }
  /** Moves along with a joint: places are those of the upright figure, metres from the joint. */
  frame(name: string): THREE.Matrix4 {
    this.root.updateWorldMatrix(true, true);
    return this.bone(name).matrixWorld.clone().multiply(this.back.get(name)!).multiply(new THREE.Matrix4().setPosition(this.rest.get(name)!));
  }

  /** A child is no small grown-up: larger head, narrow shoulders, short arms. */
  young(): void {
    this.bone('Head').scale.setScalar(1.2);
    for (const s of ['L', 'R']) {
      this.bone(`${s}_UpperArm`).position.multiplyScalar(0.84);
      this.bone(`${s}_Hand`).scale.setScalar(0.94);
    }
  }

  /** Lays a hand that carries flat on the ground, fingers pointing to `way` (level). */
  plant(side: 'L' | 'R', way: THREE.Vector3): void {
    const [hand, first, middle, little] = ['Hand', 'Finger1', 'Finger2', 'Finger4'].map((n) => this.bones.get(`${side}_${n}`)) as [THREE.Bone, THREE.Bone | undefined, THREE.Bone | undefined, THREE.Bone | undefined];
    if (!first || !middle || !little) return;
    const place = (o: THREE.Object3D): THREE.Vector3 => V().setFromMatrixPosition(o.matrixWorld);
    this.root.updateWorldMatrix(true, true);
    const f = way.clone().setY(-0.28).normalize();
    turnWorld(hand, new THREE.Quaternion().setFromUnitVectors(place(middle).sub(place(hand)).normalize(), f));
    const flat = (d: THREE.Vector3): THREE.Vector3 => d.addScaledVector(f, -d.dot(f)).normalize();
    // palm down: the first finger lies on the side of the other hand
    const inward = V(0, 1, 0).cross(f).multiplyScalar(side === 'R' ? 1 : -1);
    turnWorld(hand, new THREE.Quaternion().setFromUnitVectors(flat(place(first).sub(place(little))), flat(inward)));
    // and the fingers follow the ground
    for (const n of ['Finger1', 'Finger2', 'Finger3', 'Finger4']) for (const [a, b] of [['', '1'], ['1', '2']] as const) {
      const [o, tip] = [this.bones.get(`${side}_${n}${a}`), this.bones.get(`${side}_${n}${b}`)];
      if (o && tip) turnWorld(o, new THREE.Quaternion().setFromUnitVectors(place(tip).sub(place(o)).normalize(), way.clone().setY(a ? -0.02 : -0.12).normalize()));
    }
  }

  turnHead(to: THREE.Vector3): void {
    const head = this.at('Head');
    const h = this.root.rotation.y;
    const d = to.clone().sub(head);
    let yaw = Math.atan2(-d.x, -d.z) - h;
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    yaw = Math.max(-1, Math.min(1, yaw));
    const pitch = Math.max(-0.45, Math.min(0.3, Math.atan2(d.y - 0.1, Math.hypot(d.x, d.z))));
    const right = V(Math.cos(h + yaw), 0, -Math.sin(h + yaw));
    for (const [n, k] of [['Neck', 0.4], ['Head', 0.6]] as const) turnWorld(this.bone(n), new THREE.Quaternion().setFromAxisAngle(right, pitch * k).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw * k)));
  }

  /** Lays cloth over the body: `take` says for a corner (joint, place at rest) whether it is covered. */
  cover(material: (normal: THREE.Texture | null) => THREE.Material, fat: number, take: (joint: string, p: THREE.Vector3) => boolean, place: (joints: string[], p: THREE.Vector3[], front: boolean) => number[]): void {
    const found: THREE.SkinnedMesh[] = [];
    this.root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && !o.userData.cloth && /body/.test(((o as THREE.SkinnedMesh).material as THREE.Material).name) && found.push(o as THREE.SkinnedMesh));
    for (const mesh of found) {
      const from = mesh.geometry;
      const [pos, nor, uv, si, sw] = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].map((k) => from.getAttribute(k)) as THREE.BufferAttribute[];
      const index = from.index!;
      const names = mesh.skeleton.bones.map((b) => b.name);
      const [P, N, U, W, I, S]: number[][] = [[], [], [], [], [], []];
      const joint = new Map<number, string>();
      const main = (i: number): string => {
        let j = joint.get(i);
        if (j === undefined) {
          let best = 0;
          for (let k = 1; k < 4; k++) if (sw!.getComponent(i, k) > sw!.getComponent(i, best)) best = k;
          joint.set(i, (j = names[si!.getComponent(i, best)]!));
        }
        return j;
      };
      for (let t = 0; t < index.count; t += 3) {
        const c = [0, 1, 2].map((k) => index.getX(t + k));
        const p = c.map((i) => V().fromBufferAttribute(pos!, i));
        const js = c.map(main);
        if (!js.every((j, k) => take(j, p[k]!))) continue;
        const n = c.map((i) => V().fromBufferAttribute(nor!, i));
        const at = place(js, p, n[0]!.z + n[1]!.z + n[2]!.z < 0);
        c.forEach((i, k) => {
          const o = p[k]!.addScaledVector(n[k]!, fat);
          P!.push(o.x, o.y, o.z);
          N!.push(n[k]!.x, n[k]!.y, n[k]!.z);
          U!.push(at[k * 2]!, at[k * 2 + 1]!);
          W!.push(uv!.getX(i), uv!.getY(i));
          for (let q = 0; q < 4; q++) I!.push(si!.getComponent(i, q)), S!.push(sw!.getComponent(i, q));
        });
      }
      if (!P!.length) continue;
      const g = new THREE.BufferGeometry();
      for (const [k, a, w] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['uv1', W, 2], ['skinWeight', S, 4]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a!, w));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I!, 4));
      const o = new THREE.SkinnedMesh(g, material((mesh.material as THREE.MeshStandardMaterial).normalMap));
      o.bind(mesh.skeleton, mesh.bindMatrix);
      o.userData = { cloth: true, shadow: 'both' };
      o.frustumCulled = false;
      mesh.parent!.add(o);
      o.position.copy(mesh.position), o.quaternion.copy(mesh.quaternion), o.scale.copy(mesh.scale);
    }
  }

  dress(): void {
    const l = this.look;
    const [hip, neck] = [this.rest.get('Pelvis')!.y, this.rest.get('Neck')!.y];
    /** How far along a limb, 0 at its upper joint and 1 at the next. */
    const along = (upper: string, lower: string, p: THREE.Vector3): number => {
      const [a, b] = [this.rest.get(upper)!, this.rest.get(lower)!.clone()];
      const way = b.sub(a);
      return p.clone().sub(a).dot(way) / way.lengthSq();
    };
    const limb = (j: string, p: THREE.Vector3): [string, number] | null => {
      const s = j[0]!;
      return /UpperArm/.test(j) ? ['upper', along(`${s}_UpperArm`, `${s}_Forearm`, p)] : /Forearm/.test(j) ? ['fore', along(`${s}_Forearm`, `${s}_Hand`, p)]
        : /Thigh/.test(j) ? ['thigh', along(`${s}_Thigh`, `${s}_Calf`, p)] : /Calf/.test(j) ? ['calf', along(`${s}_Calf`, `${s}_Foot`, p)] : null;
    };
    const cloth = (map: THREE.Texture, rough = 0.82) => (normal: THREE.Texture | null): THREE.Material => {
      const n = normal?.clone() ?? null;
      if (n) (n.channel = 1), (n.needsUpdate = true);
      const m = new THREE.MeshStandardMaterial({ map, normalMap: n, roughness: rough, alphaTest: 0.5, side: THREE.DoubleSide });
      m.normalScale.setScalar(1.7);
      m.name = 'picture cloth';
      return m;
    };
    const flat = (colour: string): ((normal: THREE.Texture | null) => THREE.Material) => cloth(plainPicture(colour, 1), 0.62);
    const none = (): number[] => [0.5, 0.4, 0.5, 0.4, 0.5, 0.4];
    if (l.legs) this.cover(flat(l.legs), 0.002, (j, p) => {
      const q = limb(j, p);
      return !!q && ((q[0] === 'thigh' && q[1] > (l.shorts?.[1] ?? 0.4) - 0.2) || (q[0] === 'calf' && q[1] < 0.9));
    }, none);
    if (l.arms) this.cover(flat(l.arms), 0.002, (j, p) => {
      const q = limb(j, p);
      return !!q && (q[0] === 'upper' || (q[0] === 'fore' && q[1] < 1));
    }, none);
    if (l.shorts) {
      const [colour, cut] = l.shorts;
      this.cover(cloth(plainPicture(colour, 0.5 + cut * 0.5)), 0.009, (j, p) => (j === 'Pelvis' && p.y < hip + 0.12) || (limb(j, p)?.[0] === 'thigh' && limb(j, p)![1] < cut + 0.18), (js, p) =>
        js.flatMap((j, k) => [0.5, limb(j, p[k]!) ? 0.5 + Math.max(0, limb(j, p[k]!)![1]) * 0.5 : 0.5]));
    }
    if (l.shirt) {
      const hem = hip - 0.05 - (neck - NECK);
      this.cover(cloth(shirtPicture(l.shirt, hem)), 0.011, (j, p) => /Spine|Clavicle/.test(j) || (j === 'Neck' && p.y < neck + 0.05) || (/Pelvis|Thigh/.test(j) && p.y > hip - 0.13) || (limb(j, p)?.[0] === 'upper' && limb(j, p)![1] < SLEEVE), (js, p, front) => {
        if (js.filter((j) => /UpperArm/.test(j)).length > 1) return p.flatMap((v, k) => [0.5 + v.z, 0.8 + 0.2 * Math.min(1, Math.max(0.03, /UpperArm/.test(js[k]!) ? limb(js[k]!, v)![1] / SLEEVE : 0.03))]);
        return p.flatMap((v) => [front ? 0.25 - v.x / WIDE : 0.75 + v.x / WIDE, Math.min(0.79, v.y - (neck - NECK))]);
      });
    }
  }

  /** A mesh in the world that goes with a joint. */
  fasten(name: string, mesh: THREE.Object3D): void {
    mesh.matrixAutoUpdate = false;
    // under the root, so that it is taken away with it
    this.root.updateWorldMatrix(true, true);
    mesh.matrix.copy(this.root.matrixWorld).invert().multiply(this.frame(name));
    this.root.add(mesh);
  }

  /** Does he break the rule that nobody in a crowd stretches an arm out, or holds one that looks straight from some side? */
  get wrong(): boolean {
    return ['L', 'R'].some((s) => {
      const [a, b, c] = [this.at(`${s}_UpperArm`), this.at(`${s}_Forearm`), this.at(`${s}_Hand`)];
      const [upper, fore] = [b.clone().sub(a).toArray(), c.sub(b).toArray()];
      return stretched(upper, fore) || seenBent(upper, fore) <= SEEN_BENT;
    });
  }

  /** `t` = a number of his own, 0..1. */
  act(as: Doing, t: number, props: Props): void {
    this.doing = as;
    const k = this.look.size * (this.look.child ? 0.98 : 1);
    this.root.updateWorldMatrix(true, true);
    const chest = this.at('Spine2');
    const eyes = V(0, 0.105, -0.13).applyMatrix4(this.frame('Head'));
    const turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.root.rotation.y);
    const from = (o: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 => o.clone().add(V(x * k, y * k, z * k).applyQuaternion(turn));
    const head = this.bone('Head').getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(this.back.get('Head')!)));
    const face = (o: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 => o.clone().add(V(x * k, y * k, z * k).applyQuaternion(head));
    if (as === 'claps') {
      const apart = 0.02 + 0.11 * t;
      handsTo(this.root, from(chest, -apart - 0.02, 0.03 + 0.06 * t, -0.25), from(chest, apart + 0.02, 0.05 + 0.06 * t, -0.25));
    } else if (as === 'films') {
      const big = t > 0.55;
      const away = big ? 0.055 : 0.15;
      const at = face(eyes, 0, -0.005, -away);
      handsTo(this.root, face(at, -0.075, -0.045, 0.03), face(at, 0.075, -0.045, 0.03));
      const m = props.camera(big);
      m.position.copy(at);
      m.quaternion.copy(head);
      m.scale.setScalar(k);
      this.root.attach(m);
    } else if (as === 'cheers') {
      // fists beside the chin, elbows low, as the crowd in play does it
      handsTo(this.root, from(chest, -0.15, 0.15 + 0.03 * t, -0.17), from(chest, 0.15, 0.18 - 0.03 * t, -0.17));
    } else if (as === 'times') {
      const at = from(chest, 0.02, 0.05, -0.24);
      handsTo(this.root, from(chest, -0.1, -0.12, -0.24), at.clone());
      const m = props.watch();
      m.position.copy(from(at, -0.03, 0.05, -0.05));
      m.quaternion.copy(turn);
      this.root.attach(m);
      this.turnHead(from(at, 0, 0, -0.2));
    } else if (as === 'writes') {
      handsTo(this.root, from(chest, -0.16, -0.21, -0.32), from(chest, 0.12, -0.2, -0.34), 0.12);
    } else if (as === 'leans') {
      handsTo(this.root, from(chest, -0.22, -0.2, -0.3), from(chest, 0.22, -0.2, -0.3), 0.1);
    }
  }
}

/** Things in people's hands, made once. */
export interface Props {
  camera(big: boolean): THREE.Object3D;
  watch(): THREE.Object3D;
}

/** Makes people out of the pack; its pictures are shared by all of one kind. */
export class Casting {
  /** The bodies in use, by file: walkers of the same kind let go of theirs once nobody sees them, and the faces here would turn black. */
  private held = new Map<string, () => void>();

  constructor(private library: FigureLibrary) {}

  /** When the picture's people are gone. */
  drop(): void {
    for (const letGo of this.held.values()) letGo();
    this.held.clear();
  }

  async make(look: Look, clip: string, at: number): Promise<Person | null> {
    const info = this.library.list().find((f) => f.id === look.kind);
    if (!info) return null;
    const near = info.lod.near.file;
    if (!this.held.has(near)) this.held.set(near, this.library.hold(near));
    const [file, clips] = await Promise.all([this.library.file(near), this.library.clips(info)]);
    const c = clips.get(clip);
    if (!file || !c) return null;
    const body = cloneSkinned(file.scene);
    body.scale.multiplyScalar(look.size);
    const inner = new THREE.Group();
    inner.add(body);
    body.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) m.material = this.library.material(near, m.material as THREE.MeshStandardMaterial, look.variant ?? 0);
    });
    const mixer = new THREE.AnimationMixer(body);
    mixer.clipAction(c.near).play();
    mixer.setTime(at * c.info.seconds);
    const p = new Person(look, inner);
    p.dress();
    if (look.child) p.young();
    return p;
  }
}
