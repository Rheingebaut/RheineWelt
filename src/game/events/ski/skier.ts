// The skiers of a race: figures made in code, posed anew in every picture and all drawn as one mesh. Smooth limbs between joints that
// follow from the technique: skating with both poles, double poling, the tuck, and lying or standing at the range.
import * as THREE from 'three';
import type { RacerBodies } from './body';
import { wear } from './kit';
import { rgb, type Rect, type Rgb } from '../../../world/market/shape';

export type Technique = 'skate' | 'pole' | 'tuck' | 'prone' | 'aim' | 'stand';
export interface SkierState {
  x: number;
  y: number;
  z: number;
  /** Radians, 0 = −z, positive to the left; pitch > 0 = uphill. */
  heading: number;
  pitch: number;
  technique: Technique;
  /** 0..1 through one cycle: a stroke with the left ski and one with the right. */
  phase: number;
  /** 0..1, how hard he works. */
  effort: number;
  /** Suit, second colour, cap. */
  colours: readonly [number, number, number];
  number: number;
  /** Which painted suit (suits.ts); without it he is drawn in plain colours. */
  suit?: number;
}

export type P = readonly [number, number, number];
const SIDES = 10;
const SKIN: Rgb = rgb(0xdba884);
const LIP: Rgb = rgb(0x9c5548);
const BLACK: Rgb = rgb(0x17191d);
const STOCK: Rgb = rgb(0x6b4a2c);
const ALLOY: Rgb = rgb(0xb8bcc2);
/** Skier's own height, metres, and limbs. */
const LEG = [0.45, 0.45] as const;
const ARM = [0.29, 0.28] as const;

const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: P): number => Math.hypot(...a);
const unit = (a: P): P => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The joint between two bones that reach from a to b, bent towards `to`; when b is too far the limb is straight. */
export function joint(a: P, b: P, [l0, l1]: readonly [number, number], to: P): P {
  const way = sub(b, a);
  const d = Math.min(len(way), (l0 + l1) * 0.999);
  const w = unit(way);
  const k = (l0 * l0 - l1 * l1 + d * d) / (2 * d || 1);
  const h = Math.sqrt(Math.max(0, l0 * l0 - k * k));
  const dot = to[0] * w[0] + to[1] * w[1] + to[2] * w[2];
  const n = unit([to[0] - w[0] * dot, to[1] - w[1] * dot, to[2] - w[2] * dot]);
  return [a[0] + w[0] * k + n[0] * h, a[1] + w[1] * k + n[1] * h, a[2] + w[2] * k + n[2] * h];
}

export interface Pose {
  hip: P;
  chest: P;
  head: P;
  shoulders: [P, P];
  hands: [P, P];
  feet: [P, P];
  /** Which way each ski points, radians to the left. */
  skis: [number, number];
  /** Lower ends of the poles; null = they hang from the wrists. */
  baskets: [P, P] | null;
  /** Rifle: from the butt to the muzzle, in the hands; null = on the back. */
  rifle: [P, P] | null;
}

/** Joints in the skier's own frame: x right, y up, −z ahead, feet at 0. */
export function pose(technique: Technique, phase: number, effort = 1): Pose {
  const turn = phase * 2 * Math.PI;
  if (technique === 'prone') {
    return {
      hip: [0.05, 0.16, 0.55], chest: [0, 0.3, 0.05], head: [0.02, 0.4, -0.2], shoulders: [[-0.2, 0.3, 0], [0.18, 0.3, 0.02]],
      hands: [[-0.08, 0.27, -0.4], [0.09, 0.3, -0.2]], feet: [[-0.34, 0.06, 1.4], [0.4, 0.06, 1.38]], skis: [0.5, -0.5], baskets: null, rifle: [[0.12, 0.34, -0.02], [0.02, 0.36, -1.12]],
    };
  }
  if (technique === 'aim') {
    return {
      hip: [0.02, 0.9, 0.04], chest: [0.05, 1.3, 0.08], head: [0.02, 1.56, -0.02], shoulders: [[-0.14, 1.4, -0.08], [0.2, 1.4, 0.12]],
      hands: [[-0.05, 1.32, -0.34], [0.12, 1.42, -0.12]], feet: [[-0.2, 0.06, -0.14], [0.2, 0.06, 0.16]], skis: [1.1, 1.1], baskets: null, rifle: [[0.14, 1.46, 0.08], [0.02, 1.5, -1.02]],
    };
  }
  if (technique === 'stand') {
    return {
      hip: [0, 0.92, 0.02], chest: [0, 1.33, -0.02], head: [0, 1.6, -0.05], shoulders: [[-0.2, 1.4, -0.01], [0.2, 1.4, -0.01]],
      hands: [[-0.32, 1.02, -0.22], [0.32, 1.02, -0.22]], feet: [[-0.12, 0.06, 0], [0.12, 0.06, 0]], skis: [0, 0], baskets: [[-0.38, 0, -0.2], [0.38, 0, -0.2]], rifle: null,
    };
  }
  if (technique === 'tuck') {
    return {
      hip: [0, 0.62, 0.24], chest: [0, 0.86, -0.12], head: [0, 0.98, -0.38], shoulders: [[-0.19, 0.92, -0.18], [0.19, 0.92, -0.18]],
      hands: [[-0.1, 0.72, -0.5], [0.1, 0.72, -0.5]], feet: [[-0.13, 0.06, 0], [0.13, 0.06, 0]], skis: [0, 0], baskets: [[-0.24, 0.62, 0.75], [0.24, 0.62, 0.75]], rifle: null,
    };
  }
  // both arms work together: once a cycle in double poling, once a stroke in skating
  const pull = technique === 'pole' ? phase : (phase * 2) % 1;
  const drive = pull < 0.42 ? pull / 0.42 : 1 - (pull - 0.42) / 0.58; // 0 = planted in front, 1 = pushed through
  const bow = 0.5 - 0.5 * Math.cos(drive * Math.PI);
  const w = technique === 'pole' ? 0 : Math.sin(turn); // weight: −1 on the left ski, 1 on the right
  const lean = (technique === 'pole' ? 0.42 + 0.66 * bow : 0.56 + 0.3 * bow) * (0.75 + 0.25 * effort);
  const low = (technique === 'pole' ? 0.05 + 0.13 * bow : 0.17 + 0.05 * bow) * (0.7 + 0.3 * effort);
  const hip: P = [0.15 * w, 0.9 - low, 0.1 + 0.11 * bow];
  const chest: P = [hip[0] * 0.8, hip[1] + 0.43 * Math.cos(lean), hip[2] - 0.43 * Math.sin(lean)];
  const twist = w * 0.05;
  const shoulders: [P, P] = [[chest[0] - 0.2, chest[1] + 0.07, chest[2] - 0.03 - twist], [chest[0] + 0.2, chest[1] + 0.07, chest[2] - 0.03 + twist]];
  const head: P = [chest[0], chest[1] + 0.29 * Math.cos(lean * 0.55), chest[2] - 0.05 - 0.27 * Math.sin(lean * 0.75)];
  const reach = (side: number): P => {
    const fore: P = [chest[0] + side * 0.25, chest[1] + 0.04, chest[2] - 0.46];
    const aft: P = [chest[0] + side * 0.32, hip[1] - 0.12, hip[2] + 0.34];
    const q = lerp(fore, aft, bow);
    // back in front with bent arms, close to the body
    return pull < 0.42 ? [q[0], q[1] - 0.1 * Math.sin(drive * Math.PI), q[2]] : [q[0], q[1] - 0.06 * Math.sin(drive * Math.PI), q[2]];
  };
  // no arm is longer than it is
  const hands = ([0, 1] as const).map((i) => {
    const way = sub(reach(i ? 1 : -1), shoulders[i]);
    const k = Math.min(1, ((ARM[0] + ARM[1]) * 0.98) / len(way));
    return [shoulders[i][0] + way[0] * k, shoulders[i][1] + way[1] * k, shoulders[i][2] + way[2] * k];
  }) as unknown as [P, P];
  const plant = (h: P, side: number): P => (pull < 0.42 ? [side * 0.42, 0, h[2] + 0.28 + 0.5 * bow] : [h[0] + side * 0.08, Math.max(0.12, h[1] - 0.95 + 0.4 * bow), h[2] + 1.0]);
  const feet: [P, P] = [[0, 0, 0], [0, 0, 0]];
  const skis: [number, number] = [0, 0];
  [-1, 1].forEach((side, i) => {
    if (technique === 'pole') {
      feet[i] = [side * 0.11, 0.06, 0.04 * bow];
      return;
    }
    const load = side * w; // 1 = he glides on this one, −1 = it comes back in the air
    const push = Math.max(0, Math.cos(turn - (side > 0 ? 0 : Math.PI)) * -1); // it pushes away to the side at the end of its glide
    const air = Math.max(0, -load);
    feet[i] = [side * (0.11 + 0.32 * push + 0.1 * air) + 0.06 * Math.max(0, load) * side, 0.06 + 0.1 * air, 0.02 + 0.2 * push + 0.2 * air];
    skis[i] = -side * (0.13 + 0.2 * push + 0.12 * air) * (0.8 + 0.2 * effort);
  });
  return { hip, chest, head, shoulders, hands, feet, skis, baskets: [plant(hands[0], -1), plant(hands[1], 1)], rifle: null };
}

/** Triangles of any number of skiers, written anew in every picture. */
export class SkierMesh {
  readonly mesh: THREE.Mesh;
  private p: Float32Array;
  private nn: Int8Array;
  private c: Uint16Array;
  private uv: Uint16Array;
  private plain: readonly [number, number];
  private n = 0;
  private m = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private w = new THREE.Vector3();
  private glow: Uint16Array;

  /** `white` = a place in the material's picture without a pattern, `bib` = where a number is. */
  constructor(material: THREE.Material, readonly most: number, white: Rect, private bib: (n: number) => Rect) {
    const points = most * PER;
    const g = new THREE.BufferGeometry();
    [this.p, this.nn, this.c] = [new Float32Array(points * 3), new Int8Array(points * 3), new Uint16Array(points * 3)];
    this.uv = new Uint16Array(points * 2);
    this.glow = new Uint16Array(points);
    this.plain = [((white[0] + white[2]) / 2) * 65535, ((white[1] + white[3]) / 2) * 65535];
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nn, 3, true).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2, true).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.c, 3, true).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aGlow', new THREE.BufferAttribute(this.glow, 1, true).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.userData.shadow = 'both';
    this.mesh.name = 'skiers';
  }

  /** `origin`: where the mesh itself is. With `bodies` they are figures of the people pack, without them made of plain limbs. */
  draw(list: readonly SkierState[], origin: { x: number; y: number; z: number }, bodies: RacerBodies | null = null): void {
    this.n = 0;
    bodies?.begin();
    list.slice(0, this.most).forEach((s, i) => {
      this.m.makeRotationFromEuler(new THREE.Euler(s.pitch, s.heading, 0, 'YXZ')).setPosition(s.x - origin.x, s.y - origin.y, s.z - origin.z);
      const q = pose(s.technique, s.phase, s.effort);
      const taken = bodies && s.suit !== undefined ? bodies.add(i, s.suit, q, this.m) : null;
      if (taken) wear(this.pen, s, q, taken, bodies!.fine, bodies!.night.value);
      else this.skier(s, q);
    });
    bodies?.finish();
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n);
    for (const k of ['position', 'normal', 'color', 'uv', 'aGlow'] as const) {
      const a = g.getAttribute(k) as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
    this.mesh.visible = this.n > 0;
  }

  private readonly pen = { point: (p: P, n: P, c: Rgb, glow = 0): void => this.point(p, n, c, undefined, undefined, glow), limb: (rings: readonly (readonly [P, number])[], colours: readonly Rgb[], flat?: number, sides?: number): void => this.limb(rings, colours, flat, sides) };

  private skier(s: SkierState, q: Pose): void {
    const [suit, second, cap] = s.colours.map(rgb) as [Rgb, Rgb, Rgb];
    const { hip, chest, shoulders, head } = q;
    // trunk with a bib over it
    const waist = lerp(hip, chest, 0.35);
    this.limb([[hip, 0.15], [waist, 0.145], [chest, 0.185], [lerp(chest, head, 0.35), 0.11]], [suit, [0.92, 0.92, 0.9], [0.92, 0.92, 0.9]], 1.18);
    this.number(hip, chest, s.number);
    this.limb([[lerp(chest, head, 0.3), 0.06], [lerp(chest, head, 0.75), 0.055]], [SKIN]);
    const face = unit(sub(head, chest));
    this.limb([[lerp(chest, head, 0.68), 0.05], [head, 0.096], [[head[0] + face[0] * 0.05, head[1] + face[1] * 0.05, head[2] + face[2] * 0.05], 0.094]], [SKIN, SKIN]);
    // a knitted cap down over the ears, its band in the second colour; nose, mouth and chin
    this.limb([[[head[0], head[1] + 0.012, head[2] + 0.016], 0.106], [[head[0], head[1] + 0.05, head[2] + 0.016], 0.108], [[head[0], head[1] + 0.052, head[2] + 0.016], 0.105], [[head[0], head[1] + 0.1, head[2] + 0.018], 0.086], [[head[0], head[1] + 0.135, head[2] + 0.024], 0.03]], [second, second, cap, cap]);
    this.limb([[[head[0], head[1] + 0.012, head[2] - 0.095], 0.011], [[head[0], head[1] - 0.022, head[2] - 0.112], 0.015]], [SKIN], 1, 5);
    this.limb([[[head[0] - 0.024, head[1] - 0.05, head[2] - 0.092], 0.007], [[head[0] + 0.024, head[1] - 0.05, head[2] - 0.092], 0.007]], [LIP], 1, 4);
    this.limb([[[head[0], head[1] - 0.06, head[2] - 0.055], 0.045], [[head[0], head[1] - 0.075, head[2] - 0.07], 0.03]], [SKIN], 1, 6);
    this.limb([[[head[0] - 0.075, head[1] + 0.025, head[2] - 0.075], 0.024], [[head[0] + 0.075, head[1] + 0.025, head[2] - 0.075], 0.024]], [BLACK]);
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      const [sh, ha, ft] = [shoulders[i], q.hands[i], q.feet[i]];
      const elbow = joint(sh, ha, ARM, s.technique === 'prone' || s.technique === 'aim' ? [side * 0.5, -1, 0] : [side * 0.8, -0.35, 0.6]);
      this.limb([[lerp(chest, sh, 0.55), 0.085], [sh, 0.075], [elbow, 0.05]], [suit, suit]);
      this.limb([[elbow, 0.05], [ha, 0.038]], [second]);
      this.limb([[ha, 0.046], [lerp(elbow, ha, 1.22), 0.04]], [BLACK]);
      const hipSide: P = [hip[0] + side * 0.09, hip[1] - 0.03, hip[2]];
      const ankle: P = [ft[0], ft[1] + 0.09, ft[2] + 0.04];
      const knee = joint(hipSide, ankle, LEG, s.technique === 'prone' ? [side, -0.2, 0] : [side * 0.15, 0, -1]);
      this.limb([[hipSide, 0.1], [lerp(hipSide, knee, 0.5), 0.088], [knee, 0.06]], [suit, suit]);
      this.limb([[knee, 0.06], [lerp(knee, ankle, 0.35), 0.062], [ankle, 0.042]], [second, suit]);
      const yaw = q.skis[i];
      const d: P = [-Math.sin(yaw), 0, -Math.cos(yaw)];
      const on = (k: number, y: number): P => [ft[0] + d[0] * k, y, ft[2] + d[2] * k];
      const sole = ft[1] - 0.045;
      if (s.technique !== 'prone') {
        this.limb([[on(-0.12, sole + 0.05), 0.045], [on(0.02, sole + 0.05), 0.05], [on(0.17, sole + 0.035), 0.03]], [BLACK, BLACK]);
        this.ski(on, sole, second, d);
      } else this.limb([[on(-0.05, 0.07), 0.05], [on(-0.2, 0.05), 0.035]], [BLACK]);
      if (q.baskets) {
        this.limb([[lerp(ha, q.baskets[i], -0.05), 0.011], [q.baskets[i], 0.008]], [i ? second : ALLOY], 1, 4);
      }
    }
    const [butt, muzzle]: [P, P] = q.rifle ?? [[chest[0] + 0.16, hip[1] - 0.02, hip[2] + 0.25], [chest[0] - 0.14, chest[1] + 0.42, chest[2] + 0.12]];
    const along = (t: number): P => lerp(butt, muzzle, t);
    this.limb([[along(0), 0.034], [along(0.26), 0.03], [along(0.55), 0.024]], [STOCK, STOCK], 1, 5);
    this.limb([[along(0.3), 0.013], [along(1), 0.011]], [BLACK], 1, 4);
  }

  /** His number, on the chest and on the back, where the bib is flat. */
  private number(hip: P, chest: P, n: number): void {
    const up = unit(sub(chest, hip));
    const ahead = unit(cross(up, [1, 0, 0]));
    const f = ahead[2] < 0 ? 1 : -1;
    const mid = lerp(hip, chest, 0.8);
    const [u0, v0, u1, v1] = this.bib(n);
    for (const side of [1, -1]) {
      const d: P = [ahead[0] * f * side, ahead[1] * f * side, ahead[2] * f * side];
      const at = (x: number, y: number, out: number): P => [mid[0] + d[0] * out + x * side, mid[1] + d[1] * out + up[1] * y, mid[2] + d[2] * out + up[2] * y];
      // bent round the trunk in three strips
      const cut = [[-0.13, 0.152], [-0.05, 0.19], [0.05, 0.19], [0.13, 0.152]] as const;
      for (let k = 0; k < 3; k++) {
        const [[xa, oa], [xb, ob]] = [cut[k]!, cut[k + 1]!];
        const [ua, ub] = [u1 + ((u0 - u1) * (xa + 0.13)) / 0.26, u1 + ((u0 - u1) * (xb + 0.13)) / 0.26];
        const q: [P, number, number][] = [[at(xb, -0.11, ob), ub, v0], [at(xa, -0.11, oa), ua, v0], [at(xa, 0.13, oa), ua, v1], [at(xb, 0.13, ob), ub, v1]];
        for (const i of [0, 1, 2, 0, 2, 3]) this.point(q[i]![0], d, [0.96, 0.96, 0.95], q[i]![1], q[i]![2]);
      }
    }
  }

  private ski(on: (k: number, y: number) => P, y: number, colour: Rgb, d: P): void {
    const r: P = [-d[2] * 0.022, 0, d[0] * 0.022];
    const cut: [number, number, number][] = [[-0.86, 0, 0.8], [0.62, 0, 1], [0.86, 0.02, 0.9], [1.02, 0.09, 0.45]];
    for (let i = 0; i + 1 < cut.length; i++) {
      const [a, b] = [cut[i]!, cut[i + 1]!];
      const at = (c: [number, number, number], side: number, up: number): P => {
        const m = on(c[0], y + c[1] + up);
        return [m[0] + r[0] * side * c[2], m[1], m[2] + r[2] * side * c[2]];
      };
      const up: P = [0, 1, 0];
      const right = unit(r);
      const face = (n: P, a0: P, a1: P, b1: P, b0: P, c: Rgb): void => {
        for (const p of [a0, a1, b1, a0, b1, b0]) this.point(p, n, c);
      };
      face(up, at(a, -1, 0.014), at(a, 1, 0.014), at(b, 1, 0.014), at(b, -1, 0.014), i % 2 ? [0.9, 0.9, 0.88] : colour);
      face(right, at(a, 1, 0.014), at(a, 1, -0.006), at(b, 1, -0.006), at(b, 1, 0.014), BLACK);
      face([-right[0], 0, -right[2]], at(b, -1, 0.014), at(b, -1, -0.006), at(a, -1, -0.006), at(a, -1, 0.014), BLACK);
    }
  }

  /** A smooth round body along points with radii; `flat` > 1 makes it wider than deep. */
  private limb(rings: readonly (readonly [P, number])[], colours: readonly Rgb[], flat = 1, sides = SIDES): void {
    const axes = rings.map((_, i) => unit(sub(rings[Math.min(rings.length - 1, i + 1)]![0], rings[Math.max(0, i - 1)]![0])));
    const around = axes.map((d): [P, P] => {
      const u = unit(cross(Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], d));
      return [u, cross(d, u)];
    });
    const at = (i: number, k: number): [P, P] => {
      const a = (k / sides) * 2 * Math.PI;
      const [[c, r], [u, v]] = [rings[i]!, around[i]!];
      const [cu, cv] = [Math.cos(a) * flat, Math.sin(a)];
      const n: P = [u[0] * cu + v[0] * cv, u[1] * cu + v[1] * cv, u[2] * cu + v[2] * cv];
      return [[c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], unit(n)];
    };
    for (let i = 0; i + 1 < rings.length; i++) {
      const colour = colours[Math.min(i, colours.length - 1)]!;
      for (let k = 0; k < sides; k++) for (const [j, l] of [[i, k], [i, k + 1], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i + 1, k]] as const) {
        const [p, n] = at(j, l);
        this.point(p, n, colour);
      }
    }
    // rounded off at both ends
    for (const [i, sign] of [[0, -1], [rings.length - 1, 1]] as const) {
      const [c, r] = rings[i]!;
      const d = axes[i]!;
      const tip: P = [c[0] + d[0] * r * 0.6 * sign, c[1] + d[1] * r * 0.6 * sign, c[2] + d[2] * r * 0.6 * sign];
      const colour = colours[i ? colours.length - 1 : 0]!;
      for (let k = 0; k < sides; k++) for (const l of sign > 0 ? [k, k + 1, -1] : [k + 1, k, -1]) {
        if (l < 0) this.point(tip, [d[0] * sign, d[1] * sign, d[2] * sign], colour);
        else this.point(...at(i, l), colour);
      }
    }
  }

  private point(p: P, n: P, c: Rgb, u?: number, v?: number, glow = 0): void {
    const i = this.n++ * 3;
    if (i + 3 > this.p.length) return void this.n--;
    this.glow[i / 3] = glow * 65535;
    this.uv[(i / 3) * 2] = u === undefined ? this.plain[0] : u * 65535;
    this.uv[(i / 3) * 2 + 1] = v === undefined ? this.plain[1] : v * 65535;
    this.v.set(p[0], p[1], p[2]).applyMatrix4(this.m);
    this.w.set(n[0], n[1], n[2]).transformDirection(this.m);
    [this.p[i], this.p[i + 1], this.p[i + 2]] = [this.v.x, this.v.y, this.v.z];
    [this.nn[i], this.nn[i + 1], this.nn[i + 2]] = [this.w.x * 127, this.w.y * 127, this.w.z * 127];
    [this.c[i], this.c[i + 1], this.c[i + 2]] = [c[0] * 65535, c[1] * 65535, c[2] * 65535];
  }
}

/** Points one skier has at most. */
const PER = 11000;
