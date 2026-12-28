// Lanterns as children make them: black card cut out and pasted over with coloured tissue, a light inside, hanging from
// a stick. One drawing per shape for all of them, one for the sticks, one for the shine round each, one for the shine on the ground.
import * as THREE from 'three';
import { dark, NIGHT_EXPOSURE } from '../../../world/night/dark';
import { dice, Pieces, piecesMaterial } from './pieces';

const CARD = '#14121a';
type P2 = readonly [number, number];
const star = (n: number, r: number, r2: number): P2[] => Array.from({ length: n * 2 }, (_, i) => [Math.sin((i * Math.PI) / n) * (i % 2 ? r2 : r), Math.cos((i * Math.PI) / n) * (i % 2 ? r2 : r)] as const);
const moon: P2[] = [...Array.from({ length: 13 }, (_, i) => { const a = 0.45 + (i / 12) * (2 * Math.PI - 0.9); return [Math.sin(a) * 0.17, Math.cos(a) * 0.17] as const; }), ...Array.from({ length: 9 }, (_, i) => { const a = 2 * Math.PI - 0.75 - (i / 8) * (2 * Math.PI - 1.5); return [0.055 + Math.sin(a) * 0.118, Math.cos(a) * 0.125] as const; })];
const fish: P2[] = [[-0.2, 0.0], [-0.1, 0.09], [0.02, 0.1], [0.11, 0.03], [0.2, 0.1], [0.18, 0], [0.2, -0.1], [0.11, -0.03], [0.02, -0.1], [-0.1, -0.09]];
const goose: P2[] = [[-0.21, 0.1], [-0.15, 0.17], [-0.09, 0.15], [-0.08, 0.02], [0.02, 0.04], [0.19, 0.09], [0.13, -0.08], [0.0, -0.14], [-0.12, -0.09], [-0.14, 0.05], [-0.15, 0.1]];

/** A box lantern: two cut-out faces, tissue behind them, a rim of card between. */
function faces(outline: readonly P2[], paper: string, deep: number, more?: (p: Pieces, side: number) => void): THREE.BufferGeometry {
  const p = new Pieces().place(0, -0.27, 0);
  p.shine(0).cut(outline, deep, CARD);
  for (const k of [-1, 1]) {
    p.shine(1).cut(outline, 0.004, paper, [0, 0, (k * deep) / 2 + k * 0.004], undefined, [0.86, 0.86, 1]);
    more?.(p, k * (deep / 2 + 0.01));
  }
  return p.geometry();
}

/** Paper round a card ring above and below, dabbed with a cork or a finger. */
function tube(paper: string, dabs: readonly string[], seed: number): THREE.BufferGeometry {
  const random = dice(seed * 91);
  const p = new Pieces().place(0, -0.27, 0).shine(1).add(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 22, 6, true), paper);
  for (const y of [-0.15, 0.15]) p.shine(0).add(new THREE.CylinderGeometry(0.104, 0.104, 0.024, 22, 1, true), CARD, [0, y, 0]);
  p.add(new THREE.CircleGeometry(0.1, 16).rotateX(Math.PI / 2), '#e8dcc0', [0, -0.148, 0]);
  const dab = new THREE.CircleGeometry(1, 9);
  for (let i = 0; i < 34; i++) {
    const [turn, y, r] = [random() * 6.283, (Math.floor(random() * 6) - 2.5) * 0.045, 0.012 + 0.009 * random()];
    p.shine(0.7).add(dab, dabs[i % dabs.length]!, [Math.sin(turn) * 0.1025, y, Math.cos(turn) * 0.1025], [0, turn, 0], [r, r * (0.8 + 0.4 * random()), 1]);
  }
  // the wire it hangs from
  for (const k of [-1, 1]) p.shine(0).rod([k * 0.1, 0.15, 0], [0, 0.27, 0], 0.0018, '#8d8d90', 3);
  return p.geometry();
}

const SHAPES: Record<string, () => THREE.BufferGeometry> = {
  moon: () => faces(moon, '#ffc21a', 0.08, (p, z) => p.shine(0).ball(0.013, CARD, [-0.085, 0.045, z])),
  star: () => faces(star(5, 0.2, 0.095), '#ff9d12', 0.08, (p, z) => p.shine(1).cut(star(5, 0.09, 0.042), 0.004, '#ff3a16', [0, 0, z])),
  sun: () => {
    const p = new Pieces().place(0, -0.27, 0).shine(1).ball(0.115, '#ffb81c', undefined, [1, 1, 0.75], 14);
    for (let i = 0; i < 12; i++) p.shine(0.9).add(new THREE.ConeGeometry(0.028, 0.08, 4), '#ff5a14', [Math.sin((i * Math.PI) / 6) * 0.15, Math.cos((i * Math.PI) / 6) * 0.15, 0], [0, 0, (-i * Math.PI) / 6]);
    for (const z of [-0.088, 0.088]) p.shine(0).ball(0.014, CARD, [-0.04, 0.03, z]).ball(0.014, CARD, [0.04, 0.03, z]).box(0.07, 0.012, 0.01, '#b01212', [0, -0.045, z]);
    return p.geometry();
  },
  fish: () => faces(fish, '#23b7d9', 0.09, (p, z) => p.shine(1).cut(star(6, 0.045, 0.03), 0.004, '#ff6a1c', [0.02, 0, z]).shine(0).ball(0.014, '#ffffff', [-0.12, 0.03, z])),
  goose: () => faces(goose, '#ffd79a', 0.09, (p, z) => p.shine(0.8).box(0.055, 0.026, 0.01, '#ff7a12', [-0.215, 0.115, z]).shine(0).ball(0.011, CARD, [-0.14, 0.125, z])),
  house: () => {
    const p = new Pieces().place(0, -0.3, 0).shine(0).box(0.21, 0.02, 0.21, CARD, [0, -0.13, 0]);
    for (const x of [-0.1, 0.1]) for (const z of [-0.1, 0.1]) p.box(0.018, 0.24, 0.018, CARD, [x, -0.01, z]);
    p.shine(1).box(0.19, 0.21, 0.19, '#ffa02c', [0, -0.015, 0]);
    for (const k of [-1, 1]) p.shine(0).box(0.2, 0.014, 0.205, CARD, [0, 0, 0]).box(0.014, 0.22, 0.205, CARD, [0, -0.01, 0]).shine(0.7).box(0.05, 0.075, 0.004, '#f2331a', [k * 0.05, -0.06, 0.105]).box(0.05, 0.075, 0.004, '#2a8cf0', [k * 0.05, 0.05, 0.105]).box(0.05, 0.075, 0.004, '#2a8cf0', [k * 0.05, 0.05, -0.105]).box(0.05, 0.075, 0.004, '#3dbb4a', [k * 0.05, -0.06, -0.105]);
    return p.shine(0.35).add(new THREE.ConeGeometry(0.18, 0.13, 4), '#c22016', [0, 0.165, 0], [0, Math.PI / 4, 0]).geometry();
  },
  // a round paper lantern, pleated
  round: () => {
    const p = new Pieces().place(0, -0.28, 0);
    for (let i = 0; i < 6; i++) {
      const [a, b] = [(i / 6) * Math.PI, ((i + 1) / 6) * Math.PI];
      p.shine(1).lathe([[Math.sin(a) * 0.145, Math.cos(a) * 0.145], [Math.sin((a + b) / 2) * 0.152, Math.cos((a + b) / 2) * 0.152], [Math.sin(b) * 0.145, Math.cos(b) * 0.145]], ['#ff4a1a', '#ffc824', '#ff4a1a', '#ffc824', '#35c05a', '#ffc824'][i]!);
    }
    return p.shine(0).lathe([[0.04, 0.15], [0.05, 0.13]], CARD).lathe([[0.04, -0.15], [0.05, -0.13]], CARD).geometry();
  },
  // tubes of paper with dabs of paint, as every nursery makes them: the commonest kind
  tubeA: () => tube('#ffb52a', ['#e92a2a', '#1f7a3c', '#e92a2a'], 1),
  tubeB: () => tube('#ff4a1c', ['#5a1020', '#ffc21a', '#ffffff'], 2),
  tubeC: () => tube('#4aa8f0', ['#ffe04a', '#ffffff', '#1b3f9a'], 3),
  tubeD: () => tube('#9ad83a', ['#e92a2a', '#1f7a3c', '#ffc21a'], 4),
  tubeE: () => tube('#fff0c8', ['#e92a2a', '#e060a0', '#ff8a1c'], 5),
  // a turnip, hollowed, with a face: the old kind
  turnip: () => {
    const p = new Pieces().place(0, -0.28, 0).shine(0.55).lathe([[0.001, 0.12], [0.08, 0.115], [0.135, 0.04], [0.125, -0.05], [0.06, -0.12], [0.012, -0.19]], '#e07a1c');
    for (const k of [-1, 1]) p.shine(1.3).cut([[-0.022, 0], [0.022, 0], [0, 0.04]], 0.006, '#ffe08a', [k * 0.045, 0.02, 0.129]).cut([[-0.022, 0], [0.022, 0], [0, 0.04]], 0.006, '#ffe08a', [k * 0.045, 0.02, -0.129]);
    return p.shine(1.3).box(0.075, 0.016, 0.006, '#ffe08a', [0, -0.04, 0.128]).box(0.075, 0.016, 0.006, '#ffe08a', [0, -0.04, -0.128]).geometry();
  },
};
export const LANTERNS = Object.keys(SHAPES);
/** Lots for the drawing of shapes: two of three are tubes. */
const DRAWN = LANTERNS.flatMap((s) => (s.startsWith('tube') ? [s, s, s] : [s]));

/** The hand that holds one: place of the hand in the world, the way it points, size of the child. */
export interface Holder {
  x: number;
  y: number;
  z: number;
  heading: number;
  size: number;
}
/** Hand and tip of the stick in front of a child of size 1. */
const HAND = { y: 1.03, z: -0.4 };
const TIP = { y: 1.42, z: -0.92 };

function softDot(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const p = c.getContext('2d')!;
  const g = p.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,.42)');
  g.addColorStop(0.6, 'rgba(255,255,255,.09)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  p.fillStyle = g;
  p.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Lanterns {
  readonly root = new THREE.Group();
  private shapes: { mesh: THREE.InstancedMesh; who: number[] }[] = [];
  private sticks: THREE.InstancedMesh;
  private halo: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private pools: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private phase: number[];
  private t = 0;

  constructor(readonly count: number, seed = 11) {
    const random = dice(seed);
    this.root.name = 'lanterns';
    const who = new Map<string, number[]>(LANTERNS.map((s) => [s, []]));
    this.phase = Array.from({ length: count }, () => random() * 9);
    for (let i = 0; i < count; i++) who.get(DRAWN[Math.floor(random() * DRAWN.length)]!)!.push(i);
    for (const [s, list] of who) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(SHAPES[s]!(), piecesMaterial(), list.length);
      mesh.name = `lantern ${s}`;
      this.shapes.push({ mesh, who: list });
    }
    const stick = new Pieces().shine(0).rod([0, -0.03, 0.1], [0, TIP.y - HAND.y, TIP.z - HAND.z], 0.011, '#8a6236', 5).rod([0, TIP.y - HAND.y, TIP.z - HAND.z], [0, TIP.y - HAND.y - 0.12, TIP.z - HAND.z], 0.004, '#d8d2c0', 3);
    this.sticks = new THREE.InstancedMesh(stick.geometry(), piecesMaterial(), count);
    this.sticks.name = 'lantern sticks';
    const dot = softDot();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.halo = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: 2.1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.name = 'lantern shine';
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), count);
    this.pools.name = 'lantern pools';
    this.halo.renderOrder = 21;
    this.pools.renderOrder = 3;
    for (const o of [this.sticks, ...this.shapes.map((s) => s.mesh), this.halo, this.pools]) (o.frustumCulled = false), (o.userData.shadow = 'none'), this.root.add(o);
  }

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private lean = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  /** Place and turn of every lantern, four numbers each. */
  tips = new Float32Array(0);

  /** Puts them all where their children are. `sway` 0..1: how much they swing. */
  update(dt: number, list: readonly Holder[], sway: number): void {
    this.t += dt;
    if (this.tips.length !== this.count * 4) this.tips = new Float32Array(this.count * 4);
    const shine = this.halo.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.count; i++) {
      const h = list[i];
      if (!h) {
        this.tips[i * 4 + 3] = 0;
        this.sticks.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        this.pools.setMatrixAt(i, this.m);
        shine.setXYZ(i, 0, -999, 0);
        continue;
      }
      const [sin, cos] = [Math.sin(h.heading), Math.cos(h.heading)];
      const ahead = (d: number): [number, number] => [h.x + d * h.size * sin, h.z + d * h.size * cos];
      const [hx, hz] = ahead(HAND.z);
      const [tx, tz] = ahead(TIP.z);
      this.q.setFromAxisAngle(this.v.set(0, 1, 0), h.heading);
      this.sticks.setMatrixAt(i, this.m.compose(this.v.set(hx, h.y + HAND.y * h.size, hz), this.q, this.s.setScalar(h.size)));
      this.tips.set([tx, h.y + TIP.y * h.size - 0.1, tz, h.heading], i * 4);
      shine.setXYZ(i, tx, h.y + TIP.y * h.size - 0.4, tz);
      this.pools.setMatrixAt(i, this.m.makeScale(4.4, 1, 4.4).setPosition(tx, h.y + 0.04, tz));
    }
    for (const { mesh, who } of this.shapes) {
      who.forEach((i, n) => {
        const [x, y, z, heading] = [this.tips[i * 4]!, this.tips[i * 4 + 1]!, this.tips[i * 4 + 2]!, this.tips[i * 4 + 3]!];
        const f = this.phase[i]!;
        const k = 0.05 + 0.16 * sway;
        // the flat ones show their face to the side of the street, more or less
        this.lean.setFromEuler(this.e.set(k * Math.sin(this.t * 4.3 + f * 5), Math.PI / 2 + 0.9 * Math.sin(f * 3) + 0.5 * Math.sin(this.t * 0.9 + f), k * Math.sin(this.t * 3.1 + f * 7)));
        this.q.setFromAxisAngle(this.v.set(0, 1, 0), heading).multiply(this.lean);
        mesh.setMatrixAt(n, this.m.compose(this.v.set(x, y, z), this.q, this.s.setScalar(list[i] ? 1.12 : 0)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.sticks.instanceMatrix.needsUpdate = this.pools.instanceMatrix.needsUpdate = shine.needsUpdate = true;
    const [d, open] = [Math.min(1, dark.value * 1.6), 1 / (1 + (NIGHT_EXPOSURE - 1) * dark.open)];
    this.halo.material.color.setRGB(0.2 * d * open, 0.075 * d * open, 0.017 * d * open);
    this.pools.material.color.setRGB(0.24 * d * open, 0.092 * d * open, 0.022 * d * open);
  }

  drop(): void {
    this.root.removeFromParent();
    for (const { mesh } of this.shapes) mesh.dispose();
    this.sticks.dispose();
    this.pools.dispose();
  }
}
/** How bright paper shines, by the hour: a trace by day, full from dusk on. Written once per picture (`shine` in pieces.ts). */
export const paperNow = (): number => (0.12 + 1.15 * Math.min(1, dark.value * 1.6)) / (1 + (NIGHT_EXPOSURE - 1) * dark.open);
