// The parachute one sees, from ruhrside.com: the pack on his back, the small chute that pulls the wing out, the slider that
// comes down the lines, the wing with its lines and risers, and the cloth lying on the ground after the landing.
import * as THREE from 'three';
import { warmUp } from '../../../world/night/dark';
import { between, clamp, ease, mix, soft } from '../sums';
import type { Flight } from './flight';
import type { Diver } from './pose';
import { HARNESS } from './pose';
import { Cloth, LINE, POINTS, SEAMS, TAIL, shapeWing, wingFaces, type Floor } from './wing';

/** Seconds after the pull at which each of these comes, from – to. */
const [SMALL, OUT, FILLS] = [[0.38, 0.58], [0.46, 0.72], [0.58, 1.45]] as const;
const RISER = 0.52;
const SLIDER = [0.24, 0.07] as const;
/** On the ground: he drops the harness after so many seconds, or so many metres away; how long it lies. */
const DROPS = { after: 1.1, far: 14 } as const;
const LIES = { seconds: 40, far: 130 } as const;
const SEGMENTS = SEAMS.length * 6 + 14 + 4 + 1;
const CREAM = '#f2efe7';
const DARK = 0x1d1f22;

const when = (t: number, [a, b]: readonly [number, number]): number => between(a, b, t);
const UP = new THREE.Vector3(0, 1, 0);
const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const inverse = new THREE.Matrix4();
const q = new THREE.Quaternion();

/** The cloth: nine strips with chevrons, darker seams. */
function picture(colour: string): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const canvas = document.createElement('canvas');
  const wide = (canvas.width = 1024);
  canvas.height = 512;
  const g = canvas.getContext('2d')!;
  const dark = `#${new THREE.Color(colour).multiplyScalar(0.42).getHexString()}`;
  const w = wide / 9;
  for (const top of [0, 274]) {
    const high = 238;
    for (let i = 0; i < 9; i++) {
      const x = i * w;
      g.fillStyle = i === 4 ? dark : colour;
      g.fillRect(x, top, w + 1, high);
      for (const [paint, from, to] of [[CREAM, 0.06, 0.34], [dark, 0.34, 0.42]] as const) {
        const y = (at: number, part: number): number => top + high * (at + 0.12 * Math.abs(i + part - 4.5));
        g.fillStyle = paint;
        g.beginPath();
        g.moveTo(x, y(from, 0));
        g.lineTo(x + w / 2, y(from, 0.5));
        g.lineTo(x + w + 1, y(from, 1));
        g.lineTo(x + w + 1, y(to, 1));
        g.lineTo(x + w / 2, y(to, 0.5));
        g.lineTo(x, y(to, 0));
        g.fill();
      }
      const shade = g.createLinearGradient(x, 0, x + w, 0);
      for (const [at, tone] of [[0, 'rgba(0,0,0,.26)'], [0.13, 'rgba(0,0,0,.05)'], [0.5, 'rgba(255,255,255,.07)'], [0.87, 'rgba(0,0,0,.05)'], [1, 'rgba(0,0,0,.26)']] as const) shade.addColorStop(at, tone);
      g.fillStyle = shade;
      g.fillRect(x, top, w + 1, high);
    }
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.fillRect(0, top + high - 4, wide, 4);
  }
  g.fillStyle = '#0d0e10';
  g.fillRect(0, 238, wide, 36);
  g.fillStyle = dark;
  for (let i = 0; i <= 9; i++) g.fillRect(i * w - 3, 238, 6, 36);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Thin cloth: the sun behind it shines through. */
function clothMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.62, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, envMapIntensity: 0.7 });
  m.name = 'parachute cloth';
  m.customProgramCacheKey = () => 'parachute';
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
  reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * 0.13 * max(-dot(normal, directionalLights[0].direction), 0.0);
#endif`);
  };
  return m;
}

const tinted = (g: THREE.BufferGeometry, colour: THREE.ColorRepresentation): THREE.BufferGeometry => {
  const k = new THREE.Color(colour);
  const n = g.getAttribute('position').count;
  return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat(), 3));
};

/** The pack: rings one above the other, a stripe in the colour of the wing down its middle. */
function packShape(colour: string): THREE.BufferGeometry {
  const rings: [y: number, half: number, deep: number][] = [
    [0.985, 0.1, 0.05], [0.995, 0.13, 0.12], [1.02, 0.142, 0.155], [1.09, 0.146, 0.17], [1.17, 0.146, 0.165], [1.205, 0.145, 0.14], [1.215, 0.145, 0.128],
    [1.225, 0.145, 0.14], [1.26, 0.145, 0.165], [1.34, 0.143, 0.16], [1.41, 0.138, 0.13], [1.46, 0.128, 0.075], [1.475, 0.11, 0.03],
  ];
  const round = 20;
  const o = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.55;
  const point = ([y, half, deep]: [number, number, number], i: number): [number, number, number] => {
    const t = (i / round) * Math.PI * 2;
    return [o(Math.cos(t)) * half, y, -0.115 - (0.5 + 0.5 * o(Math.sin(t))) * deep];
  };
  const at: number[] = [];
  const paint: number[] = [];
  const [dark, black, bright] = [DARK, 0x0f1011, colour].map((v) => new THREE.Color(v)) as [THREE.Color, THREE.Color, THREE.Color];
  const face = (points: [number, number, number][], k: THREE.Color): void => {
    for (const p of points) {
      at.push(...p);
      paint.push(k.r, k.g, k.b);
    }
  };
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < round; i++) {
    const [p, n, p2, n2] = [point(rings[r]!, i), point(rings[r]!, i + 1), point(rings[r + 1]!, i), point(rings[r + 1]!, i + 1)];
    const [x, y] = [(p[0] + n[0]) / 2, (p[1] + p2[1]) / 2];
    const k = y > 1.2 && y < 1.23 ? black : Math.abs(x) < 0.062 && y > 1.03 && y < 1.43 ? bright : Math.abs(x) < 0.074 ? black : dark;
    face([p, p2, n, n, p2, n2], k);
  }
  for (const [ring, over] of [[rings[0]!, false], [rings.at(-1)!, true]] as const) for (let i = 0; i < round; i++) {
    const middle: [number, number, number] = [0, ring[0], -0.155];
    face(over ? [point(ring, i), middle, point(ring, i + 1)] : [point(ring, i), point(ring, i + 1), middle], dark);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  g.computeVertexNormals();
  return g;
}

export interface Hands { left: THREE.Vector3; right: THREE.Vector3 }

export class Canopy {
  readonly group = new THREE.Group();
  readonly wing: THREE.Mesh;
  state: 'off' | 'shut' | 'flies' | 'lies' = 'off';
  /** The pack in the world: its frame is that of somebody who stands and looks along +z, soles at 0. */
  readonly back = new THREE.Matrix4();
  private small = new THREE.Group();
  private pack: THREE.Mesh;
  private slider: THREE.Mesh;
  private pilot: THREE.Mesh;
  private lines: THREE.LineSegments;
  private webs: THREE.Mesh[];
  private P = new Float32Array(POINTS * 3);
  private L = new Float32Array(SEGMENTS * 6);
  private ends = Array.from({ length: 4 }, () => ({ from: new THREE.Vector3(), top: new THREE.Vector3(), ring: new THREE.Vector3() }));
  private gust = 1;
  private flat = 0;
  private t = 0;
  private fill = 0;
  private cloth: Cloth | null = null;
  private at = new THREE.Vector3();
  /** The dropped pack on its way to the ground. */
  private fell: { p: THREE.Vector3; q: THREE.Quaternion; v: number; x: number; y: number; z: number; to: THREE.Quaternion; down: boolean } | null = null;

  constructor(scene: THREE.Object3D, colour = '#d8452e') {
    const cloth = clothMaterial(picture(colour));
    const solid = new THREE.MeshStandardMaterial({ name: 'parachute harness', vertexColors: true, roughness: 0.75 });
    // The shader of a shadow: three.js picks it by the number of lights too, which is still 0 in the first picture, so the
    // material all others share would be built once more when the canopy opens. Two of their own are built once, here.
    const depth = new Map<THREE.Material, THREE.Material>([[cloth, new THREE.MeshDepthMaterial()], [solid, new THREE.MeshDepthMaterial()]]);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
      const o = new THREE.Mesh(g, m);
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
      o.customDepthMaterial = depth.get(m)!;
      return o;
    };
    /** One place of the cloth's picture for all of it. */
    const plain = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.17, 0.02);
      return g;
    };
    const { index, uv } = wingFaces();
    const g = new THREE.BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.wing = mesh(g, cloth);
    this.wing.name = 'parachute';
    const sheet = plain(new THREE.PlaneGeometry(1, 1, 6, 4).rotateX(-Math.PI / 2));
    const s = sheet.getAttribute('position');
    for (let i = 0; i < s.count; i++) s.setY(i, 0.12 * (1 - (2 * s.getX(i)) ** 2) * (1 - (2 * s.getZ(i)) ** 2));
    sheet.computeVertexNormals();
    this.slider = mesh(sheet, cloth);
    this.pilot = mesh(plain(new THREE.SphereGeometry(0.4, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.46)), cloth);
    const strings = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.L, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(strings, new THREE.LineBasicMaterial({ name: 'parachute lines', color: 0x55595a }));
    this.lines.frustumCulled = false;
    const bar = (k: number): THREE.BufferGeometry => tinted(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), k);
    const [riser, handle] = [bar(0x25272a), bar(0xe0b21c)];
    this.webs = [riser, riser, riser, riser, handle, handle].map((k) => mesh(k, solid));
    this.pack = mesh(packShape(colour), solid);
    this.pack.matrixAutoUpdate = false;
    this.pack.name = 'parachute pack';
    this.small.add(this.slider, this.pilot, this.lines, ...this.webs);
    this.group.add(this.wing, this.small);
    this.group.name = 'parachute and lines';
    this.group.visible = this.pack.visible = false;
    scene.add(this.group, this.pack);

    // each kind of shader is drawn once while the game loads
    shapeWing(this.P, { fill: 1, left: 0, right: 0, t: 0, gust: 0 });
    for (const [shape, m] of [[sheet, cloth], [riser, solid]] as const) {
      const first = warmUp(mesh(shape, m));
      first.position.y = -500;
      let [drawn, left] = [false, 600]; // pictures it waits for its shadow; there may be none
      first.onAfterShadow = () => void (drawn = true);
      first.onAfterRender = () => void ((drawn || --left < 0) && (first.visible = false));
      scene.add(first);
    }
    const line = warmUp(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), UP]), this.lines.material));
    line.position.y = -500;
    scene.add(line);
  }

  get shown(): boolean {
    return this.group.visible;
  }

  /** On his back, shut. */
  wear(): void {
    this.hide();
    this.state = 'shut';
    this.gust = 1;
    this.flat = this.t = this.fill = 0;
    this.pack.visible = true;
  }

  hide(): void {
    this.state = 'off';
    this.cloth = this.fell = null;
    this.group.visible = this.pack.visible = false;
  }

  /** Once per picture in the air. The harness is at (x, y + HARNESS, z). */
  fly(dt: number, j: Flight, x: number, y: number, z: number, diver: Diver): void {
    const t = (this.t = j.since);
    const seen = t > SMALL[0];
    this.group.visible = seen;
    if (!seen) return;
    this.state = 'flies';
    this.pilot.visible = true;
    this.flat += (when(t, OUT) - this.flat) * ease(12, dt);
    const fill = (this.fill = when(t, FILLS));
    // first the wing lies in the wind, then he hangs under it
    const pace = Math.max(1, j.speed());
    q.setFromUnitVectors(UP, a.set(-j.v.x / pace, Math.max(0.2, -j.v.y / pace), -j.v.z / pace).normalize());
    this.group.quaternion.copy(q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, j.course))).slerp(diver.tilt, soft(fill * 1.3));
    this.group.position.set(x, y + HARNESS, z);
    this.group.updateMatrixWorld(true);
    this.gust += ((fill < 1 ? 1 : 0.12 + 0.5 * clamp((j.speed() - 10) / 8, 0, 1)) - this.gust) * ease(1.6, dt);
    const out = when(t, OUT);
    this.wing.visible = out > 0.2;
    for (const w of this.webs) w.visible = out > 0.2;
    shapeWing(this.P, { fill, left: Math.max(diver.left, diver.flare), right: Math.max(diver.right, diver.flare), t, gust: this.gust });
    if (out < 1) for (let i = 0; i < this.P.length; i += 3) {
      this.P[i]! *= out;
      this.P[i + 1] = mix(0.2, this.P[i + 1]!, out);
      this.P[i + 2]! *= out;
    }
    this.shaped();
  }

  /** The pack, the risers and all lines, once the joints of the figure are where they stay. */
  string(hands: Hands): void {
    if (this.pack.visible && this.state !== 'lies') this.pack.matrix.copy(this.back).multiply(inverse.makeScale(1, 1, 1 - 0.45 * this.flat).setPosition(0, 0, -0.06 * this.flat));
    if (this.pack.visible) this.pack.matrixWorldNeedsUpdate = true;
    if (this.state !== 'flies' || !this.group.visible) return;
    const { t, fill, ends } = this;
    const out = when(t, OUT);
    const into = inverse.copy(this.group.matrixWorld).invert();
    const ring = mix(LINE * 0.9 * out, 0.68, when(t, [FILLS[0] + 0.25, FILLS[1] + 0.25]));
    const wide = mix(0.12, 1, fill);
    ends.forEach((e, i) => {
      const side = i < 2 ? -1 : 1;
      const fore = i % 2 ? -1 : 1;
      e.from.set(side * 0.115, 1.475, 0.005 + fore * 0.016).applyMatrix4(this.back).applyMatrix4(into);
      e.ring.set(side * SLIDER[0] * (0.6 + 0.4 * wide), ring, fore * SLIDER[1] - 0.02);
      e.top.subVectors(e.ring, e.from);
      e.top.multiplyScalar(Math.min(1, RISER / Math.max(e.top.length(), 0.001))).add(e.from);
      this.web(i, e.from, e.top, 0.034, 0.006);
    });
    // the brake handles: at the risers first, then in his hands
    const taken = soft((fill - 0.5) * 2.5);
    const grips = [hands.right, hands.left].map((h, i) => h.clone().applyMatrix4(into).lerp(ends[i * 2 + 1]!.top, 1 - taken)) as [THREE.Vector3, THREE.Vector3];
    grips.forEach((grip, i) => {
      b.copy(ends[i * 2 + 1]!.top).sub(grip).addScaledVector(UP, 0.3 * (1 - taken)).normalize().multiplyScalar(0.15).add(grip);
      this.web(4 + i, grip, b, 0.018, 0.005);
    });
    let n = 0;
    const line = (from: THREE.Vector3, to: THREE.Vector3): void => {
      from.toArray(this.L, n);
      to.toArray(this.L, n + 3);
      n += 6;
    };
    for (const e of ends) line(e.top, e.ring);
    this.seams(line, (seam, row) => ends[(seam < 5 ? 0 : 2) + row]!.ring, (side) => grips[side]!);
    const tail = new THREE.Vector3().fromArray(this.P, TAIL * 3);
    const small = when(t, SMALL);
    const at = this.pilot.position.set(0, LINE + 1.6, -0.2).lerp(a.copy(tail).add(b.set(0.1 * Math.sin(t * 3), 0.25, -1.6)), when(t, FILLS));
    if (small < 1) at.lerp(b.copy(hands.right).applyMatrix4(into), 1 - small);
    this.pilot.scale.set(1, 1, 1).lerp(a.set(0.4, 1, 0.4), fill).multiplyScalar(0.25 + 0.75 * small);
    this.pilot.quaternion.setFromAxisAngle(a.set(1, 0, 0), -1.1 * fill);
    line(out > 0.2 ? tail : ends[0]!.from, at);
    this.L.fill(0, n);
    this.lines.geometry.getAttribute('position').needsUpdate = true;
    this.slider.position.set(0, ring, -0.02);
    this.slider.scale.set(SLIDER[0] * 2 * (0.6 + 0.4 * wide), 1 + 0.25 * Math.sin(t * 19), SLIDER[1] * 2);
    this.slider.visible = out > 0.6;
  }

  private web(i: number, from: THREE.Vector3, to: THREE.Vector3, wide: number, thick: number): void {
    const w = this.webs[i]!;
    c.subVectors(to, from);
    const long = Math.max(0.001, c.length());
    w.position.copy(from);
    w.quaternion.setFromUnitVectors(UP, c.divideScalar(long));
    w.scale.set(wide, long, thick);
  }

  /** From the rings to the seams, and the brake lines to the tail. */
  private seams(line: (from: THREE.Vector3, to: THREE.Vector3) => void, ring: (seam: number, row: number) => THREE.Vector3, grip: (side: number) => THREE.Vector3, sags?: (fork: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3) => void): void {
    const point = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(this.P, i * 3);
    SEAMS.forEach((seam, s) => {
      for (let row = 0; row < 2; row++) {
        const [l, r] = [point(seam[row * 2]!), point(seam[row * 2 + 1]!)];
        const from = ring(s, row);
        const fork = l.clone().add(r).multiplyScalar(0.5).lerp(from, 0.3);
        sags?.(fork, from, l);
        line(from, fork);
        line(fork, l);
        line(fork, r);
      }
    });
    for (let side = 0; side < 2; side++) {
      const of = side ? [5, 6, 7, 8, 9] : [0, 1, 2, 3, 4];
      const from = ring(of[0]!, 1);
      const tail = point(SEAMS[of[2]!]![4]!);
      const fork = tail.clone().lerp(from, 0.78);
      sags?.(fork, from, tail);
      line(grip(side), from);
      line(from, fork);
      for (const s of of) line(fork, point(SEAMS[s]![4]!));
    }
  }

  private shaped(): void {
    const g = this.wing.geometry;
    g.getAttribute('position').needsUpdate = true;
    g.computeVertexNormals();
  }

  /** Down: the wing falls over ahead of him as cloth. */
  land(j: Flight, x: number, y: number, z: number, floor: Floor): void {
    if (this.state !== 'flies' || this.t < FILLS[0]) return this.hide();
    for (let i = 0; i < this.P.length; i += 3) a.fromArray(this.P, i).applyMatrix4(this.group.matrixWorld).toArray(this.P, i);
    const pace = Math.max(2.4, Math.hypot(j.v.x, j.v.z));
    const way = j.course - 0.5;
    this.cloth = new Cloth(this.P, [Math.sin(way) * pace, -1.2, Math.cos(way) * pace], floor);
    this.state = 'lies';
    this.t = 0;
    this.fell = null;
    this.at.set(x, y, z);
    this.group.quaternion.identity();
    this.group.position.copy(this.at);
    this.group.updateMatrixWorld(true);
    this.slider.visible = this.pilot.visible = false;
    for (const w of this.webs) w.visible = false;
    this.cloth.lay(this.P, x, y, z);
    this.shaped();
    this.laid();
  }

  /** Once per picture after the landing. `me`: his feet; `away`: he sits in something or is somewhere else. */
  update(dt: number, me: { x: number; y: number; z: number }, away: boolean): void {
    const { cloth } = this;
    if (this.state !== 'lies' || !cloth || !dt) return;
    this.t += dt;
    const far = Math.hypot(me.x - this.at.x, me.z - this.at.z);
    if (!this.fell && (this.t > DROPS.after || far > DROPS.far || away)) this.drop(cloth);
    a.copy(this.ends[0]!.from).add(this.ends[2]!.from).multiplyScalar(0.5).add(this.group.position);
    const moved = cloth.update(dt, !this.fell || this.t < 1.8 ? a.clone() : null, this.t < 5 && !away ? me : null);
    const falls = this.fell && !this.fell.down;
    if (falls) this.fall(dt);
    if (moved) {
      cloth.lay(this.P, this.at.x, this.at.y, this.at.z);
      this.shaped();
    }
    if (moved || falls || !this.fell) {
      if (!this.fell) this.pack.matrix.copy(this.back);
      this.pack.matrixWorldNeedsUpdate = true;
      this.laid();
    }
    if (this.t > LIES.seconds || far > LIES.far) this.hide();
  }

  private drop(cloth: Cloth): void {
    const turn = new THREE.Quaternion().setFromRotationMatrix(this.back);
    const p = new THREE.Vector3(0, 1.2, -0.13).applyMatrix4(this.back);
    const back = a.set(0, 0, 1).applyQuaternion(turn);
    const heading = Math.atan2(back.x, back.z);
    const [x, z] = [p.x - Math.sin(heading) * 0.3, p.z - Math.cos(heading) * 0.3];
    this.fell = { p, q: turn, v: 0, x, z, y: cloth.floor(x, z, p.y) + 0.09, to: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, heading + 0.6, 0, 'YXZ')), down: false };
  }

  private fall(dt: number): void {
    const f = this.fell!;
    f.v += 9.81 * dt;
    f.p.y = Math.max(f.y, f.p.y - f.v * dt);
    f.down = f.p.y <= f.y;
    const k = f.down ? 1 : ease(7, dt);
    f.q.slerp(f.to, k);
    f.p.x += (f.x - f.p.x) * k;
    f.p.z += (f.z - f.p.z) * k;
    this.pack.matrix.compose(b.set(0, -1.2, 0.13).applyQuaternion(f.q).add(f.p), f.q, a.set(1, 1, 1));
  }

  /** The slack lines between the pack and the cloth. */
  private laid(): void {
    const at = this.group.position;
    this.ends.forEach((e, i) => e.from.set((i < 2 ? -1 : 1) * 0.115, 1.46, 0.005).applyMatrix4(this.fell ? this.pack.matrix : this.back).sub(at));
    let n = 0;
    const line = (from: THREE.Vector3, to: THREE.Vector3): void => {
      from.toArray(this.L, n);
      to.toArray(this.L, n + 3);
      n += 6;
    };
    this.seams(line, (seam, row) => this.ends[(seam < 5 ? 0 : 2) + row]!.from, (side) => this.ends[side * 2 + 1]!.from, (fork, from, to) => {
      const slack = Math.max(0, LINE - from.distanceTo(to));
      fork.y = Math.max(this.cloth!.floor(fork.x + at.x, fork.z + at.z, fork.y + at.y) - at.y + 0.04, fork.y - slack * 0.75);
    });
    this.L.fill(0, n);
    this.lines.geometry.getAttribute('position').needsUpdate = true;
  }
}
