// Mirrors that work, in the view from the driver's seat (switch `mirrors`): finds the glass of the inner and the outer mirrors on
// the model, lays a pane over each and draws what is behind into one small shared picture, one mirror at a time and only those
// he can see. The optics and the glass are src/vendor/ruhrside/mirrors/; the picture belongs to src/world/look.ts.
import * as THREE from 'three';
import { isOn } from '../../core/switches';
import { warmLater } from '../../core/warm';
import { grain } from '../../vehicles/cabin-look/grain';
import { dialGlow } from '../../vehicles/cabin-look/surface';
import { MAT, Sketch, type V3 } from '../../vehicles/sketch';
import type { VehicleView } from '../../vehicles/view';
import { mirrorGlass, setGlass } from '../../vendor/ruhrside/mirrors/glass';
import { MIRRORS, Optics, PACE, SLOW, TURNED, type Glass, type Slot } from '../../vendor/ruhrside/mirrors/optics';
import { lampOn } from '../../world/night/dark';
import type { Look } from '../../world/look';
import { MIRROR_FAR, forMirror, mirrorView, setMirrorView } from '../../world/mirror-view';
import { nowhere } from '../../world/weather/warm';
import { wx } from '../../world/weather/uniforms';
import type { Place } from './place';

const SLOTS: readonly Slot[] = ['inner', 'left', 'right'];
/** A glass that was not drawn for so many pictures is dark until it is. */
const OLD = 60;
/** Metres the pane lies before the model's own glass. */
const BEFORE = 0.0015;
/** The inner picture begins so far behind his eyes: his own headrest would fill a third of it. */
const HEADREST = 0.5;
/** Way the middle of an outer glass looks: outwards and down for each metre back; he sits nearer to the left one. */
const LOOKS = { near: 0.14, far: 0.1, down: 0.01 };

export interface Pane {
  glass: Glass;
  /** Its shape in the car's frame; `uv` = metres from its middle, in the plane the optics use. */
  shape: THREE.BufferGeometry;
}

const isGlass = (m: THREE.Mesh): boolean => !Array.isArray(m.material) && !m.userData['cockpit'] && m.parent?.name !== 'plain' && (m.material === MAT.darkGlass || m.material.name === 'mirror glass');

interface Tri { p: [THREE.Vector3, THREE.Vector3, THREE.Vector3]; n: THREE.Vector3; mid: THREE.Vector3; area: number }

/** The mirrors of a model: the flat dark glass round the driver that looks back. */
export function findMirrors(body: THREE.Object3D, eye: THREE.Vector3): Pane[] {
  body.updateWorldMatrix(true, true);
  const back = body.matrixWorld.clone().invert();
  const into = new THREE.Matrix4();
  const found: Record<Slot, Tri[]> = { inner: [], left: [], right: [] };
  body.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !isGlass(mesh)) return;
    into.multiplyMatrices(back, mesh.matrixWorld);
    const at = mesh.geometry.getAttribute('position');
    const { index } = mesh.geometry;
    const count = index?.count ?? at.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const p = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(into)) as Tri['p'];
      const mid = p[0].clone().add(p[1]).add(p[2]).divideScalar(3);
      if (!(mid.z < eye.z - 0.1 && mid.z > eye.z - 2.2) || Math.abs(mid.y - eye.y) > 0.75) continue;
      const n = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0]));
      const area = n.length() / 2;
      if (!(area > 1e-9) || n.normalize().z < 0.55) continue;
      const inner = Math.abs(mid.x) < 0.32 && mid.y > eye.y - 0.2;
      if (!inner && Math.abs(mid.x) < 0.5) continue;
      found[inner ? 'inner' : mid.x < 0 ? 'left' : 'right'].push({ p, n, mid, area });
    }
  });
  return SLOTS.flatMap((slot) => paneOf(slot, found[slot], eye) ?? []);
}

/** The largest flat piece of these triangles as a pane. */
function paneOf(slot: Slot, all: Tri[], eye: THREE.Vector3): Pane | null {
  if (!all.length) return null;
  const first = all.reduce((a, b) => (b.area > a.area ? b : a));
  const flat = all.filter((t) => t.n.dot(first.n) > 0.985 && Math.abs(t.mid.clone().sub(first.mid).dot(first.n)) < 0.008 && t.mid.distanceTo(first.mid) < 0.4);
  if (flat.reduce((s, t) => s + t.area, 0) < 0.002) return null;
  const n = first.n.clone();
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
  const right = up.clone().cross(n);
  // the middle of its outline
  const ends = [Infinity, -Infinity, Infinity, -Infinity];
  for (const t of flat) for (const p of t.p) {
    const [a, b] = [p.dot(right), p.dot(up)];
    [ends[0], ends[1], ends[2], ends[3]] = [Math.min(ends[0]!, a), Math.max(ends[1]!, a), Math.min(ends[2]!, b), Math.max(ends[3]!, b)];
  }
  const at = right.clone().multiplyScalar((ends[0]! + ends[1]!) / 2).addScaledVector(up, (ends[2]! + ends[3]!) / 2).addScaledVector(n, first.mid.dot(n) + BEFORE);

  // set for this driver: the models hold their glass straight, so the optics use a plane that is turned until its middle shows what lies behind
  const to = eye.clone().sub(at).normalize();
  const wish = new THREE.Vector3();
  if (slot === 'inner') wish.set(-at.x, -0.05, 2.6);
  else wish.set(Math.sign(at.x) * (Math.sign(at.x) === Math.sign(eye.x) ? LOOKS.near : LOOKS.far), -LOOKS.down, 1);
  const on = to.clone().add(wish.normalize()).normalize();
  const u = new THREE.Vector3(0, 1, 0).addScaledVector(on, -on.y).normalize();
  const r = u.clone().cross(on);
  // as wide on that plane as it looks on the model
  const looks = (axis: THREE.Vector3): number => Math.sqrt(Math.max(0.01, 1 - axis.dot(to) ** 2));
  const [kx, ky] = [looks(right) / looks(r), looks(up) / looks(u)];
  const half: [number, number] = [((ends[1]! - ends[0]!) / 2) * kx, ((ends[3]! - ends[2]!) / 2) * ky];
  if (![...half, ...at.toArray(), ...on.toArray()].every(Number.isFinite) || Math.min(...half) < 0.01) return null;

  const [position, uv]: [number[], number[]] = [[], []];
  for (const t of flat) for (const p of t.p) {
    const d = p.clone().sub(at);
    position.push(p.x + n.x * BEFORE, p.y + n.y * BEFORE, p.z + n.z * BEFORE);
    uv.push(d.dot(right) * kx, d.dot(up) * ky);
  }
  const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return { glass: { slot, at, n: on, r, u, half, ...(slot === 'inner' && { from: eye.z - at.z + HEADREST }) }, shape };
}

/** Mirrors for a model that has none in these places, housing and all, seen from the seat only: two of the older car files end at the
 *  door, and most have nothing under the roof. */
export function spareMirrors(place: Pick<Place, 'eye' | 'screen'>, missing: readonly Slot[], wide: number): THREE.Group {
  const s = new Sketch();
  const { eye, screen } = place;
  const left = eye.x < 0 ? 1 : -1;
  if (missing.includes('inner')) {
    const at = screen ? screen[2]!.clone().add(screen[3]!).multiplyScalar(0.5).add(V.set(0, -0.07, 0.07)) : new THREE.Vector3(0, eye.y + 0.05, eye.z - 0.5);
    const turn: V3 = [0.1, left * 0.22, 0];
    s.box(MAT.black, [0.235, 0.066, 0.026], [0, at.y, at.z], turn, 0.012, 3).box(MAT.darkGlass, [0.217, 0.05, 0.003], [Math.sin(turn[1]) * 0.0135, at.y - 0.0013, at.z + 0.0132], turn)
      .tube(MAT.black, [0, at.y + 0.02, at.z - 0.01], [0, at.y + 0.075, at.z - 0.05], 0.007, 8);
  }
  for (const side of [-1, 1]) {
    if (!missing.includes(side < 0 ? 'left' : 'right')) continue;
    const at: V3 = [side * (wide + 0.075), eye.y - 0.24, eye.z - 0.74];
    s.box(MAT.black, [0.185, 0.125, 0.075], at, undefined, 0.034, 4).box(MAT.darkGlass, [0.155, 0.096, 0.003], [at[0], at[1], at[2] + 0.0385])
      .tube(MAT.black, [at[0] - side * 0.06, at[1] - 0.045, at[2]], [side * (wide - 0.06), at[1] - 0.075, at[2] - 0.01], 0.016, 8);
  }
  return s.build('spare mirrors');
}

interface Live {
  optics: Optics;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Number of the picture it was drawn in. */
  last: number;
  /** How the car stood then, and the way from its picture back into the world. */
  then: THREE.Matrix4;
  turned: THREE.Quaternion;
  reversed: THREE.Matrix4;
}

export interface Seat {
  view: VehicleView;
  place: Place;
  /** Half the car's width and length. */
  wide: number;
  half: number;
  /** He sees nothing through the back of it: no mirror inside. */
  blind: boolean;
}

const AHEAD = new THREE.Vector3();
const [M, N, Q, V, BALL] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Sphere()];

export class Mirrors {
  /** What it costs: pictures drawn, drawing calls, triangles and milliseconds of script of the last one. */
  readonly stats = { drawn: 0, calls: 0, triangles: 0, ms: 0, seen: 0 };
  private made = new WeakMap<Place, Live[]>();
  private looks: Record<Slot, THREE.ShaderMaterial>;
  private camera = new THREE.PerspectiveCamera();
  private frustum = new THREE.Frustum();
  private eye = new THREE.Vector3();
  private n = 0;
  private pace = 0;
  private time = 0;

  private constructor(private look: Look, private renderer: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
    this.looks = { inner: mirrorGlass(grain()), left: mirrorGlass(grain()), right: mirrorGlass(grain()) };
    warmLater('mirrors', () => new THREE.Mesh(nowhere({ uv: 2 }), this.looks.inner));
  }

  static make(look: Look, renderer: THREE.WebGLRenderer, scene: THREE.Scene): Mirrors | null {
    return isOn('mirrors') && isOn('insideViews') ? new Mirrors(look, renderer, scene) : null;
  }

  private panes({ view, place, wide, blind }: Seat): Live[] {
    let all = this.made.get(place);
    if (!all) {
      const found = findMirrors(view.body, place.eye);
      const missing = SLOTS.filter((s) => !(blind && s === 'inner') && !found.some((p) => p.glass.slot === s));
      if (missing.length && view.body.children.length) {
        const spare = spareMirrors(place, missing, wide);
        found.push(...findMirrors(spare, place.eye));
        spare.traverse((o) => Object.assign(o.userData, { cockpit: true, shadow: 'receive' }));
        place.root.add(spare);
      }
      all = found.map(({ glass, shape }) => {
        const mesh = new THREE.Mesh(shape, this.looks[glass.slot]);
        mesh.name = `mirror ${glass.slot}`;
        mesh.userData = { cockpit: true, shadow: 'none' };
        place.root.add(mesh);
        return { optics: new Optics(glass), mesh, last: -Infinity, then: new THREE.Matrix4(), turned: new THREE.Quaternion(), reversed: new THREE.Matrix4() };
      });
      this.made.set(place, all);
    }
    return all;
  }

  /** After each picture. `aim`: turns the lamps that are kept in the camera's own axes. */
  update(dt: number, seat: Seat | null, camera: THREE.PerspectiveCamera, aim: (c: THREE.PerspectiveCamera) => void): void {
    this.stats.seen = 0;
    if (!seat) return setMirrorView(null);
    const all = this.panes(seat);
    // the lowest setting: the model's own dark glass
    const off = this.look.quality === 'low';
    for (const p of all) p.mesh.visible = !off;
    if (off || !all.length) return setMirrorView(null);
    const n = ++this.n;
    const { body } = seat.view;
    const world = body.matrixWorld;
    const e = world.elements;
    const flat = Math.hypot(e[8]!, e[10]!) || 1;
    setMirrorView({ x: e[12]!, z: e[14]!, dx: e[8]! / flat, dz: e[10]! / flat });
    this.time = (this.time + dt) % 4096;
    if (dt > 0) this.pace += (Math.min(dt, 0.1) - this.pace) * 0.1;
    this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(M.copy(world).invert());
    this.frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    body.getWorldQuaternion(Q);

    const [size, more] = PACE[this.look.quality];
    const waits = more + (this.pace > SLOW[0] ? SLOW[1] : 0);
    const seen = all.filter((p) => {
      const { at, n: out, half } = p.optics.glass;
      BALL.center.copy(at).applyMatrix4(world);
      BALL.radius = Math.hypot(...half);
      return V.subVectors(this.eye, at).dot(out) > 0.03 && this.frustum.intersectsSphere(BALL);
    });
    this.stats.seen = seen.length;
    // the one that is most overdue
    let [next, due]: [Live | null, number] = [null, 1];
    for (const p of seen) {
      const old = n - p.last;
      const d = old > OLD ? 50 + Math.min(old, 1e6) : old / (MIRRORS[p.optics.glass.slot].every + waits) + p.turned.angleTo(Q) / TURNED;
      if (d >= due) [next, due] = [p, d];
    }
    if (!seen.length) return setMirrorView(null);
    mirrorView.apart = V.set(0, 0, 1).applyQuaternion(Q).dot(camera.getWorldDirection(AHEAD)) < -0.1;
    if (next) this.draw(next, seat, size, aim, camera);

    const night = Math.min(1, lampOn(0.2));
    const sheet = this.look.mirrorSheet(size);
    for (const p of seen) {
      const { optics, mesh, last } = p;
      const { slot } = optics.glass;
      const u = mesh.material.uniforms;
      if (mesh.material.userData['of'] !== p) {
        mesh.material.userData['of'] = p;
        setGlass(mesh.material, optics, mesh.geometry);
      }
      const there = n - last <= OLD;
      u.uLook!.value.set(u.uLook!.value.x, 1 + (MIRRORS[slot].dims - 1) * night, there ? 1 : 0, night);
      u.uSky!.value.copy((this.scene.fog as THREE.FogExp2 | null)?.color ?? u.uSky!.value);
      u.uWet!.value.set(slot === 'inner' ? 0 : Math.min(1, wx.wxAir.value.x), this.time, 0);
      u.uShot!.value = sheet.target.texture;
      u.uDeep!.value = sheet.target.depthTexture;
      u.uTile!.value.fromArray(sheet.place(slot));
      if (!there || !optics.aim(this.eye, world, this.camera, MIRROR_FAR)) continue;
      M.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      u.uWorld!.value.multiplyMatrices(M, p.reversed);
      u.uOwn!.value.multiplyMatrices(M, N.multiplyMatrices(world, p.then)).multiply(p.reversed);
    }
  }

  private draw(p: Live, seat: Seat, size: number, aim: (c: THREE.PerspectiveCamera) => void, main: THREE.PerspectiveCamera): void {
    const { camera, renderer } = this;
    const world = seat.view.body.matrixWorld;
    if (!p.optics.aim(this.eye, world, camera, MIRROR_FAR)) return;
    const t0 = performance.now();
    const { calls, triangles } = renderer.info.render;
    const glow = dialGlow.value.clone();
    seat.place.root.visible = false; // the wheel, the hands, and the glass itself
    dialGlow.value.setScalar(0);
    aim(camera);
    forMirror(true);
    try {
      this.look.drawMirror(this.scene, camera, p.optics.glass.slot, size);
    } finally {
      forMirror(false);
      seat.place.root.visible = true;
      dialGlow.value.copy(glow);
      aim(main);
    }
    p.last = this.n;
    p.then.copy(world).invert();
    p.turned.copy(Q);
    p.reversed.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    const u = p.mesh.material.uniforms;
    if (p.mesh.material.userData['of'] !== p) {
      p.mesh.material.userData['of'] = p;
      setGlass(p.mesh.material, p.optics, p.mesh.geometry);
    }
    u.uDepths!.value.set(camera.near, camera.far);
    u.uMid!.value.w = camera.near + seat.half - p.optics.glass.at.z + 0.1;
    Object.assign(this.stats, { drawn: this.stats.drawn + 1, calls: renderer.info.render.calls - calls, triangles: renderer.info.render.triangles - triangles, ms: performance.now() - t0 });
  }
}
