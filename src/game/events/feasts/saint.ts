// The rider at the head of the procession: a Roman officer with a red cloak in two halves and a sword. The figure is anybody
// of the people pack, dressed by dress.ts; the cloak hangs from his neck and lies on the horse's back.
import * as THREE from 'three';
import { poseRider } from '../../../vehicles/rider';
import { officer, Wardrobe } from './dress';
import { coated, jointed, type Horse } from './horse';
import { REST, SADDLE } from './horse-shape';
import { Pieces, piecesMaterial } from './pieces';

const RED = '#a3121a';
const DEEP = '#7d0d14';
const POSE = {
  hip: new THREE.Vector3(...SADDLE),
  crouch: 0.02,
  feet: [new THREE.Vector3(-0.37, 0.98, -0.2), new THREE.Vector3(0.37, 0.98, -0.2)] as [THREE.Vector3, THREE.Vector3],
  hands: [new THREE.Vector3(-0.1, 1.84, -0.47), new THREE.Vector3(0.1, 1.84, -0.47)] as [THREE.Vector3, THREE.Vector3],
  toes: -0.1,
  bars: [new THREE.Vector3(-1, 0.5, 0), new THREE.Vector3(1, 0.5, 0)] as [THREE.Vector3, THREE.Vector3],
};

/** One half of the cloak: from the shoulders over the horse's back. `side` −1 left, 1 right. */
function cloak(side: -1 | 1): THREE.BufferGeometry {
  const [U, V] = [18, 16];
  const at: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const [a, b] = [new THREE.Color(RED), new THREE.Color(DEEP)];
  const c = new THREE.Color();
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const [u, v] = [(i / U) * side, j / V];
    const out = Math.abs(u);
    const fold = Math.sin(u * 15 + v * 1.6 + side) * 0.046 * Math.sqrt(v) * (0.35 + out);
    const width = 0.235 + 0.36 * v ** 0.7;
    const x = Math.sin(u * 1.35) * width * 1.06;
    // from the neck over the shoulders, over the rump in the middle, down its side at the edge
    const y = -0.03 - 0.1 * out ** 1.5 - 0.66 * v ** 0.85 - out ** 2.2 * v * 0.62;
    const z = 0.1 - 0.2 * out ** 2 * (1 - v) + 0.86 * v ** 1.1 - 0.16 * out * v;
    at.push(x + fold * 0.4, y + Math.abs(fold) * 0.8, z + fold);
    c.copy(a).lerp(b, 0.5 - fold * 16).toArray(colour, colour.length);
    colour.push(0);
    if (i < U && j < V) {
      const k = j * (U + 1) + i;
      if (side > 0) index.push(k, k + U + 1, k + 1, k + 1, k + U + 1, k + U + 2);
      else index.push(k, k + 1, k + U + 1, k + 1, k + U + 2, k + U + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The half as the beggar wears it: round his shoulders and closed as far as it goes. Origin between his feet, he looks towards −z. */
function mantle(): THREE.Mesh {
  // height, half width, half depth of the cloth from the neck down
  const rings = [[1.53, 0.085, 0.085], [1.5, 0.13, 0.11], [1.455, 0.225, 0.15], [1.38, 0.275, 0.185], [1.2, 0.3, 0.215], [1, 0.32, 0.24], [0.8, 0.345, 0.265], [0.64, 0.365, 0.285]] as const;
  const [U, OPEN] = [40, 2.55];
  const [at, colour, index]: [number[], number[], number[]] = [[], [], []];
  const [a, b, c] = [new THREE.Color(RED), new THREE.Color(DEEP), new THREE.Color()];
  rings.forEach(([y, w, d], j) => {
    for (let i = 0; i <= U; i++) {
      // from his left front round the back to the right front
      const t = ((i / U) * 2 - 1) * OPEN;
      const fold = Math.sin(t * 9 + j * 0.25) * 0.028 * Math.max(0, (j - 2) / 5);
      at.push(Math.sin(t) * (w + fold), y - 0.05 * Math.max(0, j - 2) * 0.2 * (1 + Math.cos(t * 2)), Math.cos(t) * (d + fold));
      c.copy(a).lerp(b, 0.5 - fold * 17).toArray(colour, colour.length);
      colour.push(0);
      if (i < U && j < rings.length - 1) {
        const k = j * (U + 1) + i;
        index.push(k, k + U + 1, k + 1, k + 1, k + U + 1, k + U + 2);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, piecesMaterial());
  m.name = 'cloak of the beggar';
  m.userData.shadow = 'both';
  m.visible = false;
  return m;
}
/** From this share of the handing over on he wears it. */
const WORN = 0.62;

function sword(): THREE.Mesh {
  const p = new Pieces();
  p.cut([[-0.022, 0], [0.022, 0], [0.024, 0.5], [0, 0.6], [-0.024, 0.5]], 0.007, '#c9ccd2', [0, 0.08, 0]);
  p.box(0.13, 0.024, 0.03, '#c79a45', [0, 0.07, 0]).rod([0, -0.05, 0], [0, 0.06, 0], 0.014, '#3a2214').ball(0.026, '#c79a45', [0, -0.065, 0]);
  return p.mesh('saint sword');
}

/** Shoulders of the rider over the ground, metres. */
export const SHOULDER = SADDLE[1] + 0.53;
/** Where the sword hand is at 0..1 of the stroke: a pull along the cloth from the hip, elbow bent. It never comes up to the shoulder. */
export function swordHand(t: number): [number, number, number] {
  const e = t * t * (3 - 2 * t);
  return [0.36 - 0.1 * Math.sin(Math.PI * t), SHOULDER - 0.4 + 0.12 * Math.sin(Math.PI * t), -0.36 + 0.42 * e];
}

let armour: THREE.MeshStandardMaterial | null = null;
/** Where the free hand holds the half of the cloak out to the beggar, low at the side; `t` 0..1 from the reins. */
export function givingHand(t: number): [number, number, number] {
  const e = t * t * (3 - 2 * t);
  return [-0.1 - 0.42 * e, 1.84 - 0.2 * e, -0.47 + 0.27 * e];
}

/** Bronze: the same program as the horse's coat, only shinier. */
const bronze = (): THREE.MeshStandardMaterial => (armour ??= coated('bronze', 0.34, 0.72));

export class Saint {
  readonly halves: readonly [THREE.Mesh, THREE.Mesh];
  readonly sword = sword();
  readonly mantle = mantle();
  private neck = new THREE.Group();
  private reins: THREE.InstancedMesh;
  private clothes = new Wardrobe((t) => officer(t, jointed(), bronze()));
  private hand = new THREE.Vector3();
  private free = new THREE.Vector3();
  private t = 0;

  constructor(private horse: Horse, private scene: THREE.Object3D) {
    this.halves = [-1, 1].map((k) => {
      const m = new THREE.Mesh(cloak(k as -1 | 1), piecesMaterial());
      m.name = 'saint cloak';
      m.userData.shadow = 'both';
      return m;
    }) as unknown as [THREE.Mesh, THREE.Mesh];
    this.neck.position.set(0, SADDLE[1] + 0.63, SADDLE[2] + 0.02);
    this.neck.add(...this.halves, new Pieces().ball(0.032, '#e0b65a', [0.15, -0.035, -0.09], [1, 1, 0.55]).mesh('brooch'));
    // two reins, each a stretched rod between hand and bit
    this.reins = new THREE.InstancedMesh(new Pieces().rod([0, 0, 0], [0, 1, 0], 1, '#2e1a10', 5).geometry(), piecesMaterial(), 2);
    this.reins.name = 'reins';
    this.reins.userData.shadow = 'none';
    this.reins.frustumCulled = false;
    horse.root.add(this.neck, this.reins);
    scene.add(this.sword, this.mantle);
    this.sword.visible = false;
  }

  /** Lays the seat over the figure's pose; call after its joints were moved (`figure.over`). `strike` 0..1 draws the sword along the seam; `out` 0..1 holds the free hand to the left. */
  sit(person: THREE.Object3D, strike: number | null = null, out = 0): boolean {
    this.clothes.fit(person);
    this.sword.visible = strike !== null;
    const pose = strike === null && !out ? POSE : { ...POSE, bars: undefined, hands: [this.free.set(...givingHand(out)), strike === null ? POSE.hands[1] : this.hand.set(...swordHand(strike))] as [THREE.Vector3, THREE.Vector3] };
    if (!poseRider(person, this.horse.root, pose)) return false;
    const neck = person.getObjectByName('Neck');
    if (neck) this.neck.position.copy(this.horse.root.worldToLocal(this.v.setFromMatrixPosition(neck.matrixWorld)));
    const hands = ['L_Hand', 'R_Hand'].map((n) => person.getObjectByName(n)!);
    this.hold(hands);
    if (this.sword.visible) {
      this.sword.position.setFromMatrixPosition(hands[1]!.matrixWorld);
      // the blade lies along the cloth, its point up and back
      this.sword.quaternion.copy(this.horse.root.quaternion).multiply(this.q.setFromAxisAngle(this.v.set(1, 0, 0), 0.7));
    }
    return true;
  }

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();

  private hold(hands: readonly THREE.Object3D[]): void {
    const { horse } = this;
    if (!horse.bit) return;
    const head = horse.bone('head');
    head.updateWorldMatrix(true, false);
    horse.bit.forEach((ring, i) => {
      this.a.copy(ring);
      this.a.y -= REST.head[0];
      this.a.z -= REST.head[1];
      horse.root.worldToLocal(this.a.applyMatrix4(head.matrixWorld));
      horse.root.worldToLocal(this.b.setFromMatrixPosition(hands[i]!.matrixWorld));
      this.b.y -= 0.03;
      const d = this.b.sub(this.a);
      const long = d.length();
      this.q.setFromUnitVectors(this.v.set(0, 1, 0), d.divideScalar(long));
      this.reins.setMatrixAt(i, this.m.compose(this.a, this.q, this.v.set(0.007, long, 0.007)));
    });
    this.reins.instanceMatrix.needsUpdate = true;
  }

  /** The cloak lives with the walk. */
  update(dt: number, v: number): void {
    this.t += dt;
    const k = Math.min(1, v / 1.5);
    this.halves.forEach((c, i) => (i || !this.from) && c.rotation.set(0.012 * k * Math.sin(this.t * 6.1 + i), 0, (0.012 * k + 0.004) * Math.sin(this.t * 3.1 + i * 0.6)));
  }

  /**
   * The left half leaves his shoulders: `k` 0..1 from there (or from `start`) to `to`, where it hangs from shoulders that
   * look to `heading`, `tall` metres over the ground. There it closes round him.
   */
  handOver(k: number, to: THREE.Vector3, heading: number, start?: THREE.Vector3, tall = 1.47): void {
    const half = this.halves[0];
    const worn = !!start && k > WORN;
    half.visible = !worn;
    this.mantle.visible = worn;
    if (worn) {
      const open = Math.min(1, (k - WORN) / (1 - WORN));
      this.mantle.position.set(to.x, to.y - tall, to.z);
      this.mantle.rotation.y = heading;
      this.mantle.scale.set(1.12 - 0.12 * open, 1, 1.12 - 0.12 * open);
    }
    if (!this.from) {
      half.updateWorldMatrix(true, false);
      this.from = { at: half.getWorldPosition(new THREE.Vector3()), turn: half.getWorldQuaternion(new THREE.Quaternion()) };
      this.scene.add(half);
    }
    const e = k * k * (3 - 2 * k);
    // it hangs down instead of lying over a horse's back
    this.q.setFromEuler(this.turn.set(0.62, heading, 0));
    half.position.lerpVectors(start ?? this.from.at, to, e);
    if (start) half.quaternion.slerp(this.q, e);
    else half.quaternion.slerpQuaternions(this.from.turn, this.q, e);
    half.scale.setScalar(start ? 0.76 : 1 - 0.24 * e);
  }
  private from: { at: THREE.Vector3; turn: THREE.Quaternion } | null = null;
  private turn = new THREE.Euler(0, 0, 0, 'YXZ');

  drop(): void {
    this.halves[0].removeFromParent();
    this.neck.removeFromParent();
    this.reins.removeFromParent();
    this.reins.dispose();
    this.sword.removeFromParent();
    this.mantle.removeFromParent();
    this.mantle.geometry.dispose();
  }
}
