// What stands and lies round a big fire, for pictures only: more hoses, the crews, open lockers, floodlights,
// puddles, fallen slates. Nothing of it exists before a picture asks for it (`ChurchFire.dress()`); the playing game never carries it.
import * as THREE from 'three';
import type { FigureLibrary } from '../../../people/library';
import { MAT, Sketch, type V3 } from '../../../vehicles/sketch';
import { bake } from '../concert/bake';
import { fist, reach } from '../concert/limbs';
import type { FireValues } from './church-look';
import { dice, DOWN, elbow, FOLDED, Heap, holding, hoses, look, type At, type Ground, type Hose, type Pose, type Rgb } from './gear';
import { out, type Frame } from './place';

const HOSE: Pose = { hands: [[-0.08, 1.06, -0.46], [0.16, 1.0, -0.2]] };
const RADIO: Pose = { hands: [[-0.26, 0.9, -0.1], [0.13, 1.5, -0.17]], holds: 'radio' };
const POINTS: Pose = { hands: [[-0.2, 1.02, -0.06], [0.24, 1.66, -0.5]] };
const LEVERS: Pose = { hands: [[-0.17, 1.16, -0.42], [0.17, 1.16, -0.42]] };

/** Turnout gear of the time: dark blue with bright bands, helmets that shine by themselves in the dark. */
const [NAVY, BAND, BOOT, HELMET, BOTTLE]: Rgb[] = [[0.018, 0.022, 0.042], [0.72, 0.76, 0.46], [0.012, 0.012, 0.013], [0.62, 0.7, 0.12], [0.5, 0.4, 0.05]];

const CREW: readonly { at: At; to: At; pose: Pose; look: string; bottle?: boolean }[] = [
  { at: [-6371.4, -6868.2], to: [-6366, -6870], pose: LEVERS, look: 'man_worker' },
  { at: [-6373.2, -6876.5], to: [-6352, -6862], pose: RADIO, look: 'man_jacket' },
  { at: [-6374.4, -6875.4], to: [-6352, -6864], pose: POINTS, look: 'man_sweater' },
  { at: [-6358.2, -6880.6], to: [-6346, -6868], pose: HOSE, look: 'man_denim', bottle: true },
  { at: [-6359.4, -6881.7], to: [-6346, -6869], pose: HOSE, look: 'man_worker', bottle: true },
  { at: [-6361.0, -6858.4], to: [-6346, -6850], pose: HOSE, look: 'man_vest', bottle: true },
  { at: [-6362.3, -6859.2], to: [-6346, -6851], pose: HOSE, look: 'man_jacket', bottle: true },
  { at: [-6371.3, -6884.4], to: [-6371, -6882.6], pose: LEVERS, look: 'man_sweater' },
  { at: [-6368.6, -6894.6], to: [-6365.6, -6894.2], pose: LEVERS, look: 'man_denim' },
  { at: [-6369.6, -6889.4], to: [-6360, -6875], pose: DOWN, look: 'man_worker', bottle: true },
  { at: [-6370.9, -6888.6], to: [-6369.4, -6889.6], pose: DOWN, look: 'man_vest', bottle: true },
  { at: [-6379.6, -6889.0], to: [-6378.8, -6890], pose: LEVERS, look: 'man_jacket' },
  { at: [-6376.0, -6863.0], to: [-6352, -6860], pose: FOLDED, look: 'man_senior' },
];
/** Hoses to the crews on the ground; those of the job are in gear.ts. */
const HOSES: readonly Hose[] = [
  { way: [[-6370.4, -6882.0], [-6367.0, -6880.6], [-6364.8, -6883.2], [-6361.6, -6882.8], [-6359.6, -6881.8]], r: 0.034, colour: [0.34, 0.05, 0.035] },
  { way: [[-6370.6, -6881.8], [-6365.4, -6878.4], [-6364.4, -6871.0], [-6366.2, -6864.6], [-6363.8, -6860.6], [-6362.4, -6859.2]], r: 0.034, colour: [0.34, 0.05, 0.035] },
];
const PUDDLES: readonly [number, number, number][] = [[-6371.2, -6882.4, 2.3], [-6377.9, -6890.8, 1.7], [-6367.6, -6886.4, 1.5], [-6352.0, -6870.5, 3.2], [-6351.2, -6862.4, 3.4], [-6354.4, -6878.2, 2.6], [-6372.2, -6873.4, 1.4], [-6361.2, -6860.8, 1.9], [-6366.4, -6876.4, 1.6]];
/** Floodlights on stands: where, and at what they look. */
const LAMPS: readonly { at: At; to: V3 }[] = [{ at: [-6376.8, -6880.2], to: [-6350, 52, -6866] }, { at: [-6373.6, -6857.6], to: [-6350, 52, -6856] }];

const BEAM = {
  vertexShader: 'varying float vL; varying vec3 vN; varying vec3 vE;\nvoid main() { vL = uv.y; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vE = normalize( - p.xyz ); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying float vL; varying vec3 vN; varying vec3 vE; uniform float cfShown;\nvoid main() { float a = pow( abs( dot( normalize( vN ), vE ) ), 2.0 ) * pow( vL, 2.2 ) * 0.11; gl_FragColor = vec4( vec3( 1.0, 0.93, 0.8 ) * cfShown * a, a ); }',
};

export class Dressing {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  private readonly next = dice(77);

  constructor(private readonly library: FigureLibrary, private readonly ground: Ground, private readonly frame: Frame, values: FireValues) {
    this.group.name = 'fire dressing (pictures only)';
    this.group.add(hoses(HOSES, this.ground), this.things(), this.puddles(), this.rubble(), ...this.lamps(values));
    this.ready = this.people();
  }

  /** Standpipe, distributor, cones, crates, and what is taken out of the lockers. */
  private things(): THREE.Group {
    const s = new Sketch();
    const on = (x: number, z: number, y = 0): V3 => [x, this.ground(x, z) + y, z];
    const [dx, dz] = [-6370.8, -6882.2];
    s.ball(MAT.red, [0.17, 0.13, 0.17], on(dx, dz, 0.2));
    for (const a of [-0.9, 0, 0.9]) s.tube(MAT.steel, on(dx, dz, 0.2), [dx + Math.sin(a) * 0.36, this.ground(dx, dz) + 0.16, dz + Math.cos(a) * 0.36], 0.045, 12).tube(MAT.black, on(dx + Math.sin(a) * 0.2, dz + Math.cos(a) * 0.2, 0.24), on(dx + Math.sin(a) * 0.2, dz + Math.cos(a) * 0.2, 0.36), 0.014);
    for (const [x, z] of [[-6381.5, -6886], [-6382.2, -6879], [-6382.4, -6871], [-6381.6, -6863]] as const) {
      s.box(MAT.black, [0.36, 0.04, 0.36], on(x, z, 0.02), undefined, 0.01).tube(MAT.red, on(x, z, 0.03), on(x, z, 0.24), 0.13, 16, 0.1).tube(MAT.white, on(x, z, 0.24), on(x, z, 0.38), 0.1, 16, 0.07).tube(MAT.red, on(x, z, 0.38), on(x, z, 0.52), 0.07, 16, 0.035);
    }
    // beside the pump: a tarpaulin with tools, rolled hoses, crates, a canister
    const [tx, tz] = [-6371.8, -6896.6];
    s.box(MAT.frame, [2.6, 0.015, 1.7], on(tx, tz, 0.02), [0, 0.5, 0]);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) s.add(i % 2 ? MAT.red : MAT.cream, new THREE.TorusGeometry(0.06 + k * 0.045, 0.021, 7, 26), on(tx - 0.9 + i * 0.52, tz - 0.3 + (i % 2) * 0.55, 0.06), [Math.PI / 2, 0, 0]);
    s.box(MAT.red, [0.6, 0.32, 0.4], on(tx + 1.9, tz + 0.5, 0.17), [0, 0.3, 0], 0.03).box(MAT.dullSteel, [0.6, 0.3, 0.4], on(tx + 1.95, tz + 0.48, 0.49), [0, 0.45, 0], 0.03).box(MAT.lampAmber, [0.2, 0.32, 0.3], on(tx + 1.4, tz + 1.2, 0.17), [0, 0.2, 0], 0.04)
      .tube(MAT.wood, on(tx - 0.8, tz + 0.75, 0.05), on(tx + 0.4, tz + 0.95, 0.05), 0.018).box(MAT.steel, [0.2, 0.03, 0.14], on(tx + 0.45, tz + 0.96, 0.06), [0, 0.2, 0]);
    return s.build('fire tools');
  }

  private puddles(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    const [at, index]: [number[], number[]] = [[], []];
    for (const [x, z, r] of PUDDLES) {
      const [first, a, b] = [at.length / 3, this.next() * 6, this.next() * 6];
      at.push(x, this.ground(x, z) + 0.018, z);
      for (let i = 0; i < 40; i++) {
        const t = (i / 40) * Math.PI * 2;
        const far = r * (0.72 + 0.2 * Math.sin(t * 2 + a) + 0.13 * Math.sin(t * 5 + b) + 0.06 * Math.sin(t * 9 + a));
        const [px, pz] = [x + Math.cos(t) * far, z + Math.sin(t) * far * 0.7];
        at.push(px, this.ground(px, pz) + 0.018, pz);
        index.push(first, first + 1 + ((i + 1) % 40), first + 1 + i);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x090a0c, roughness: 0.05, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.name = 'puddles';
    m.userData.shadow = 'none';
    return m;
  }

  /** Slates and burnt battens below the eaves. */
  private rubble(): THREE.Mesh {
    const heap = new Heap();
    const [m, q, e] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler()];
    for (let i = 0; i < 620; i++) {
      const [x, , z] = out(this.frame, -13 - this.next() ** 2.2 * 7, 0, -21 + this.next() * 34);
      const beam = i % 14 === 0;
      const size = beam ? new THREE.Vector3(0.07, 0.06, 0.5 + this.next() * 1.3) : new THREE.Vector3(0.1 + this.next() * 0.2, 0.012, 0.08 + this.next() * 0.17);
      m.compose(new THREE.Vector3(x, this.ground(x, z) + 0.02 + this.next() * 0.03, z), q.setFromEuler(e.set((this.next() - 0.5) * 0.5, this.next() * 6.3, (this.next() - 0.5) * 0.5)), size);
      const c = beam ? 0.012 : 0.03 + this.next() * 0.035;
      heap.shape(new THREE.BoxGeometry(1, 1, 1), m, [c, c, c * 1.12]);
    }
    return heap.mesh('fallen slates', 0.55);
  }

  /** Floodlights and the way their light takes through the smoke. They light nothing themselves. */
  private lamps(values: FireValues): THREE.Object3D[] {
    const s = new Sketch();
    const beams: THREE.Object3D[] = [];
    const glow = new THREE.ShaderMaterial({ name: 'floodlight', uniforms: { cfShown: values.shown }, ...BEAM, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const face = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.7, 4.1) });
    for (const { at: [x, z], to } of LAMPS) {
      const y = this.ground(x, z);
      const head: V3 = [x, y + 4.3, z];
      for (const a of [0, 2.1, 4.2]) s.tube(MAT.dullSteel, [x, y + 0.9, z], [x + Math.sin(a) * 0.8, y, z + Math.cos(a) * 0.8], 0.02);
      s.tube(MAT.dullSteel, [x, y + 0.4, z], head, 0.03, 10).box(MAT.dullSteel, [1.1, 0.05, 0.05], head);
      const way = new THREE.Vector3(to[0] - x, to[1] - head[1], to[2] - z).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way);
      for (const side of [-0.32, 0.32]) {
        const lamp = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.16), MAT.black);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.25), face);
        pane.position.z = 0.085;
        lamp.add(box, pane);
        lamp.position.set(head[0], head[1] + 0.2, head[2]).add(new THREE.Vector3(side, 0, 0).applyQuaternion(q));
        lamp.quaternion.copy(q);
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 6.5, 26, 40, 1, true), glow);
        // its narrow end (uv.y = 1) at the lamp
        cone.rotation.x = -Math.PI / 2;
        cone.position.z = 13;
        cone.renderOrder = 22;
        cone.userData.shadow = 'none';
        lamp.add(cone);
        beams.push(lamp);
      }
    }
    return [s.build('lamp stands'), ...beams];
  }

  private async people(): Promise<void> {
    const crew = new Heap();
    for (const [i, c] of CREW.entries()) await this.person(crew, c.look, c.at, look(c.at, c.to), c.pose, 0.7 + i, 1, c.bottle ? 'bottle' : 'gear');
    this.group.add(crew.mesh('fire crews', 0.7));
  }

  private async person(heap: Heap, id: string, at: At, heading: number, pose: Pose, moment: number, size: number, gear: 'gear' | 'bottle'): Promise<void> {
    const b = await bake(this.library, id, 'near', 'idle', moment, (root) => pose.hands.forEach((hand, i) => {
      reach(root, i ? 'R' : 'L', hand, elbow(i ? 1 : -1, hand));
      if (pose === HOSE || pose === LEVERS || pose.holds) fist(root, i ? 'R' : 'L');
    }));
    if (!b) return;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(at[0], this.ground(at[0], at[1]), at[1]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading), new THREE.Vector3(size, size, size));
    const p = b.position;
    const own = (i: number): Rgb => [b.colour[i * 3]!, b.colour[i * 3 + 1]!, b.colour[i * 3 + 2]!];
    let top = 0;
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]!) < 0.16) top = Math.max(top, p[i + 1]!);
    const [head, count] = [new THREE.Vector3(), { n: 0 }];
    for (let i = 0; i < p.length; i += 3) if (p[i + 1]! > top - 0.16 && Math.abs(p[i]!) < 0.2) head.add(new THREE.Vector3(p[i], 0, p[i + 2])), count.n++;
    head.divideScalar(count.n || 1);
    const neck = top - 0.29;
    const bare = (i: number): boolean => p[i * 3 + 1]! > neck && Math.hypot(p[i * 3]! - head.x, p[i * 3 + 2]! - head.z) < 0.18;
    const thick = Float32Array.from(p);
    for (let i = 0; i < p.length / 3; i++) if (!bare(i)) for (let k = 0; k < 3; k++) thick[i * 3 + k]! += b.normal[i * 3 + k]! * 0.022;
    heap.add({ position: thick, normal: b.normal, index: b.index }, m, (i) => {
      if (bare(i)) return own(i);
      const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
      if (y < 0.13 || pose.hands.some((h) => Math.hypot(h[0] - x, h[1] - y, h[2] - z) < 0.12)) return BOOT!;
      const trunk = Math.abs(x) < 0.27 || y < 0.7;
      return trunk && ((y > 0.3 && y < 0.36) || (y > 0.84 && y < 0.9) || (y > 1.2 && y < 1.25)) ? BAND! : NAVY!;
    });
    const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, c: Rgb, sx = 1, sy = 1, sz = 1): void => heap.shape(g, m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeScale(sx, sy, sz)), c);
    put(new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), head.x, top - 0.1, head.z, HELMET!, 0.128, 0.15, 0.152);
    put(new THREE.CylinderGeometry(1, 1.06, 0.03, 24), head.x, top - 0.105, head.z - 0.012, HELMET!, 0.142, 1, 0.176);
    put(new THREE.BoxGeometry(0.2, 0.05, 0.02), head.x, top - 0.05, head.z - 0.145, [0.02, 0.02, 0.025]);
    // the cloth that covers the neck
    put(new THREE.CylinderGeometry(0.115, 0.14, 0.17, 18, 1, true, -Math.PI / 2, Math.PI), head.x, top - 0.2, head.z + 0.015, NAVY!);
    if (gear === 'bottle') {
      put(new THREE.CapsuleGeometry(0.085, 0.36, 6, 16), 0, 1.16, 0.25, BOTTLE!);
      put(new THREE.BoxGeometry(0.3, 0.5, 0.05), 0, 1.17, 0.165, BOOT!);
    }
    holding(heap, m, pose);
  }
}
