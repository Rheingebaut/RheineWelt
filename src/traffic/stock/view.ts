// The picture of trams, trains and buses: every kind of body is drawn all at once (instances).
import * as THREE from 'three';
import { isOn } from '../../core/switches';
import { operatorName } from '../../core/names';
import { CarGlass, CarMetal, carPaint, forTraffic, whitePoints } from '../../vehicles/paint';
import { RoadBeams } from '../../world/night/beams';
import { lampOn, seedOf, warmUp } from '../../world/night/dark';
import { busShapes, busWork, FAR_FROM, farBuses, litWindows } from './buses';
import type { Shape, Surface } from './maker';
import { LENGTH, type Part, type PartId, type Stock } from './parts';
import { sbahnShapes } from './sbahn';
import { foldShape, folds, loadTrams, tramFile, tramLevel, tramShape, type TramLevel, type TramSurface } from './tram-models';
import { tramShapes } from './trams';

export const SHAPES: Readonly<Record<PartId, () => Shape>> = { ...tramShapes, ...sbahnShapes, ...busShapes };

/** Numbers of the vehicles as the photographs show them, plain digits. */
const NUMBERS: Partial<Record<PartId, string>> = { low_head: '2016', low_tail: '2016', new_head: '3303', old_front: '2673', old_rear: '2673', loco: '111 160-8', bus: '6870', bus_front: '6870' };

/** Bodies of one kind in view at once. */
const MOST = 20;
/** Milliseconds per picture for building the bodies of buses. */
const BUILD_MS = 3;
const WHITE = new THREE.Color(1, 1, 1);
const BRIGHT = new THREE.Color(2, 1.9, 1.65);
const RED = new THREE.Color(1.5, 0.05, 0.03);
const DAY = new THREE.Color(0.6, 0.6, 0.58);
const DIM = new THREE.Color(0.35, 0.35, 0.35);

/** A text on a picture 64 px high, over nothing or a ground of its own; null where there is no page. */
function print(text: string, width: number, most: number, ink: string, font: string, ground?: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = 64;
  const g = c.getContext('2d')!;
  if (ground) {
    g.fillStyle = ground;
    g.fillRect(0, 0, width, 64);
  }
  g.fillStyle = ink;
  g.font = `bold ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, width / 2, 34, most);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Line and destination: yellow dots on black, or black print on pale cloth in the old trams. */
export const sign = (text: string, cloth: boolean): THREE.Texture | null => (cloth ? print(text, 384, 368, '#26282a', '42px sans-serif', '#c9ccc8') : print(text, 384, 368, '#d9e02a', '46px sans-serif', '#0b0c0a'));

/** A board that is lit and says nothing: a dim yellow glow, or pale cloth. The finer trams carry no line and no destination. */
function blank(cloth: boolean): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  [c.width, c.height] = [256, 32];
  const g = c.getContext('2d')!;
  g.fillStyle = cloth ? '#c9ccc8' : '#0b0c0a';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#4a400e';
  if (!cloth) g.fillRect(6, 4, 244, 24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** White letters, on nothing or on a ground of their own; the piece they are on gives the colour. */
function letters(text: string, aspect: number, ground?: string): THREE.Texture | null {
  const width = Math.round(64 * aspect);
  const t = print(text, width, width - 4, '#ffffff', '60px Arial, Helvetica, sans-serif', ground);
  if (t) t.anisotropy = 4;
  return t;
}
const lettering = (text: string, aspect: number): THREE.Material => new THREE.MeshStandardMaterial({ map: letters(text, aspect), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.6 });
/** Length of a tram driver's place, metres. */
const CAB = 1.7;
/** On a bus: matt black foil under the name, or the sky in the shiny side washes it out. */
const nameOnFoil = (): THREE.Material => new THREE.MeshStandardMaterial({ map: letters(operatorName(), 4.9, '#0c0d0e'), vertexColors: true, roughness: 0.95 });

const MODELS = isOn('tramModels');
/** Folds of bellows in view at once. */
const MOST_FOLDS = 240;
const UNLIT = new THREE.Color(0.22, 0.23, 0.24);
const DULL = new THREE.Color(0.16, 0.16, 0.16);
/** Bodies of trams with a driver in front. */
const DRIVEN = /^(low_head|new_head|old_front)$/;
const TRAMS = isOn('tramLook') ? /^(bus|low_|new_|old_)/ : /^bus/;
/** Paint, windows and evening light like the cars; the others are plain. */
const shiny = (id: string): boolean => TRAMS.test(id);

export class StockView {
  readonly group = new THREE.Group();
  readonly stats = { bodies: 0, meshes: 0 };
  /** Made when the first body of a kind comes into view. */
  private meshes = new Map<string, THREE.InstancedMesh>();
  private shapes = new Map<string, Shape>();
  private paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
  private glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.35, emissive: '#ffd79a', emissiveIntensity: 0 });
  /** Buses, and trams with the switch `tramLook`, shine like the cars of the traffic and share their shader programs. */
  private busPaint = Object.assign(carPaint(0xffffff, false), { name: 'livery' });
  /** The finer low-floor trams are silver: the same paint with metal in it. */
  private silver = Object.assign(carPaint(0xffffff, true), { name: 'livery', metalness: 0.5 });
  private busGlass = new CarMetal({ roughness: 0.04, metalness: 0 });
  /** Windows one looks through, the same as in the cars of the traffic. */
  private clear = MODELS ? new CarGlass({ roughness: 0.03, metalness: 0, color: '#1b2423', opacity: 0.42, depthWrite: false }) : null;
  private boards = new Map<boolean, THREE.Material>();
  /** Their windows at night, by shape. */
  private lit = new Map<string, THREE.BufferGeometry>();
  private lamp = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private tail = this.lamp;
  private frustum = new THREE.Frustum();
  private sphere = new THREE.Sphere();
  private m = new THREE.Matrix4();
  private w = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private p = new THREE.Vector3();
  private eye = new THREE.Vector3();
  /** What the first body throws on the road. */
  private beams = new RoadBeams(MOST);
  private one = new THREE.Vector3(1, 1, 1);
  private tails = new THREE.Color();
  private heads = new THREE.Color();
  private windows = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    private liftAt: (x: number, z: number) => number = () => 0,
  ) {
    this.group.name = 'trams, trains, buses';
    forTraffic(this.busPaint);
    forTraffic(this.silver);
    this.group.add(this.beams.mesh);
    this.warm();
    if (MODELS && typeof document !== 'undefined') void loadTrams();
    scene.add(this.group);
  }

  /** Draws one unseen triangle in each of the materials while the game loads: or the first tram, train or bus that comes by holds up the picture. */
  private warm(): void {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(3 * size), size));
    const white = g.clone();
    whitePoints(white);
    const twin = (geometry: THREE.BufferGeometry, material: THREE.Material, shadow: 'both' | 'receive' | 'none', tinted = false): void => {
      const mesh = new THREE.InstancedMesh(geometry, material, 1);
      mesh.setMatrixAt(0, this.m.makeTranslation(0, -500, 0));
      if (tinted) mesh.setColorAt(0, WHITE);
      mesh.name = 'once while loading';
      mesh.userData.shadow = shadow;
      this.group.add(warmUp(mesh));
    };
    twin(g, this.paint, 'both');
    twin(g, this.glass, 'receive');
    twin(white, this.busPaint, 'both', true);
    twin(white, this.busGlass, 'receive');
    if (this.clear) twin(white, this.clear, 'receive');
    twin(g, this.lamp, 'none', true);
    twin(g, lettering('0', 1), 'none');
    twin(g, nameOnFoil(), 'none');
    twin(g, new THREE.MeshBasicMaterial({ map: sign('0', false) }), 'none');
  }

  /** Bodies of buses being built: until one is done the simple shape stands for it. */
  private work = new Map<string, ReturnType<(typeof busWork)[string]>>();

  private build(): void {
    const t0 = performance.now();
    for (const [id, steps] of this.work) {
      while (performance.now() - t0 < BUILD_MS) {
        const step = steps.next();
        if (!step.done) continue;
        this.shapes.set(id, step.value);
        this.work.delete(id);
        break;
      }
    }
  }

  private mesh(key: string, geometry: THREE.BufferGeometry, material: () => THREE.Material, shadow: 'both' | 'receive' | 'none', most = MOST): THREE.InstancedMesh {
    let mesh = this.meshes.get(key);
    if (!mesh) {
      mesh = new THREE.InstancedMesh(geometry, material(), most);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (mesh.material === this.busPaint || mesh.material === this.silver) mesh.setColorAt(0, WHITE);
      mesh.count = 0;
      mesh.frustumCulled = false; // only bodies in view are put in
      mesh.userData.shadow = shadow;
      this.group.add(mesh);
      this.meshes.set(key, mesh);
    }
    return mesh;
  }

  private put(id: string, surface: Surface, geometry: THREE.BufferGeometry, display: string, lamp: THREE.Color, tail: THREE.Color): void {
    const mesh = surface === 'name'
      ? this.mesh(`${id} name`, geometry, () => (id.startsWith('bus') ? nameOnFoil() : lettering(operatorName(), 4.9)), 'none')
      : surface === 'number'
      ? this.mesh(`${id} number`, geometry, () => lettering(NUMBERS[id as PartId] ?? '', id === 'loco' ? 6.4 : 3.4), 'none')
      : surface === 'display' || surface === 'rollsign'
      ? this.mesh(`${id} ${surface} ${display}`, geometry, () => new THREE.MeshBasicMaterial({ map: sign(display, surface === 'rollsign') }), 'none')
      : this.mesh(`${id} ${surface}`, geometry, () => (shiny(id) && surface === 'paint' ? this.busPaint : shiny(id) && surface === 'glass' ? this.busGlass : this[surface as 'paint' | 'glass' | 'lamp' | 'tail']), surface === 'paint' ? 'both' : surface === 'glass' ? 'receive' : 'none');
    if (mesh.count >= MOST) return;
    const i = mesh.count++;
    mesh.setMatrixAt(i, this.m);
    if (surface === 'lamp') mesh.setColorAt(i, lamp);
    if (surface === 'tail') mesh.setColorAt(i, tail);
  }

  /** A body of the finer trams. `night` 0 … 1 = how far its lights are on; `i` = its place in the tram. */
  private fine(part: Part, level: TramLevel, i: number, night: number, braking: boolean): void {
    const file = tramFile(part);
    const shape = tramShape(file, level);
    const add = (surface: string, g: THREE.BufferGeometry, material: () => THREE.Material, shadow: 'both' | 'receive' | 'none', colour?: THREE.Color): void => {
      const mesh = this.mesh(`${file} ${level} ${surface}`, g, material, shadow);
      if (mesh.count >= MOST) return;
      mesh.setMatrixAt(mesh.count, this.m);
      if (colour) mesh.setColorAt(mesh.count, colour);
      mesh.count++;
    };
    for (const [surface, g] of Object.entries(shape) as [TramSurface, THREE.BufferGeometry][]) {
      if (surface === 'paint') add(surface, g, () => (part.id.startsWith('old') ? this.busPaint : this.silver), 'both');
      else if (surface === 'glass') add(surface, g, () => (level === 'far' ? this.busGlass : this.clear!), 'receive');
      else if (surface === 'lamp') add(surface, g, () => this.lamp, 'none', i ? UNLIT : BRIGHT);
      else if (surface === 'tail') add(surface, g, () => this.tail, 'none', i ? (braking ? BRIGHT : this.tails.setScalar(0.8 + 0.4 * night)) : DULL);
      // inside: by day in the light that falls in, in the evening as bright as its own lamps make it
      else if (surface === 'room' && night > 0) add('room lit', g, () => this.lamp, 'none', this.windows.setRGB(1, 0.86, 0.66).multiplyScalar(0.35 + 1.15 * night));
      else if (surface === 'room') add(surface, g, () => this.paint, 'receive');
      else if (surface === 'display') add(surface, g, () => this.board(part.id.startsWith('old')), 'none');
    }
    if (level === 'far' && night > 0 && shape.glass) {
      const key = `${file} far`;
      let lit = this.lit.get(key);
      if (!lit) this.lit.set(key, (lit = litWindows(shape.glass, DRIVEN.test(part.id) ? CAB : 0)));
      add('lit', lit, () => this.lamp, 'none', this.windows.setScalar(night));
    }
  }

  private board(cloth: boolean): THREE.Material {
    let m = this.boards.get(cloth);
    if (!m) this.boards.set(cloth, (m = new THREE.MeshBasicMaterial({ map: blank(cloth) })));
    return m;
  }

  update(stock: readonly Stock[], camera: THREE.PerspectiveCamera): void {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.glass.emissiveIntensity = 0.5 * lampOn(0.4);
    for (const mesh of this.meshes.values()) mesh.count = 0;
    this.stats.bodies = this.stats.meshes = 0;
    this.beams.begin();
    for (const [n, v] of stock.entries()) {
      const night = lampOn(0.2 + 0.5 * seedOf(n));
      v.parts.forEach((part, i) => {
        if (!part.shown) return;
        const road = part.id.startsWith('bus');
        const y = part.y + (road ? this.liftAt(part.x, part.z) : 0);
        // a little more than is seen: the shadow of what stands just outside may fall into the picture
        this.sphere.center.set(part.x, y + 2, part.z);
        this.sphere.radius = LENGTH[part.id] / 2 + 8;
        if (!this.frustum.intersectsSphere(this.sphere)) return;
        this.stats.bodies++;
        this.e.set(part.back ? -part.pitch : part.pitch, part.heading + (part.back ? Math.PI : 0), 0);
        this.m.compose(this.p.set(part.x, y, part.z), this.q.setFromEuler(this.e), this.one);
        const far = this.eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(this.p) > FAR_FROM;
        const level = MODELS ? tramLevel(part, this.eye) : null;
        if (level) {
          if (night > 0 && i === 0) this.beams.add(part.back ? this.w.makeRotationY(Math.PI).premultiply(this.m) : this.m, -LENGTH[part.id] / 2, night);
          this.fine(part, level, i, night, v.braking);
          const next = v.parts[i + 1];
          if (next?.shown && tramLevel(next, this.eye)) folds(part, next, level, (m) => {
            const mesh = this.mesh(`folds ${part.id.slice(0, 3)} ${level}`, foldShape(part.id, level).paint!, () => this.busPaint, 'both', MOST_FOLDS);
            if (mesh.count < MOST_FOLDS) mesh.setMatrixAt(mesh.count++, m);
          });
          return;
        }
        // the first bus far off already has the near one built
        if (busWork[part.id] && !this.shapes.has(part.id) && !this.work.has(part.id)) this.work.set(part.id, busWork[part.id]!());
        const simple = far || this.work.has(part.id) ? farBuses[part.id] : undefined;
        const id = simple ? `${part.id} far` : part.id;
        let shape = this.shapes.get(id);
        if (!shape) {
          this.shapes.set(id, (shape = (simple ?? SHAPES[part.id])()));
          if (shiny(id)) for (const s of ['paint', 'glass'] as const) if (shape[s]) whitePoints(shape[s]); // as their materials want them
        }
        if (night > 0 && i === 0) this.beams.add(part.back ? this.w.makeRotationY(Math.PI).premultiply(this.m) : this.m, -LENGTH[part.id] / 2, night);
        const tail = v.braking ? BRIGHT : this.tails.copy(DIM).lerp(DAY, night);
        const lamp = i > 0 ? RED : road ? this.heads.copy(DAY).lerp(BRIGHT, night) : BRIGHT;
        for (const [surface, g] of Object.entries(shape) as [Surface, THREE.BufferGeometry][]) this.put(id, surface, g, v.display, lamp, tail);
        if (night > 0 && shiny(id) && shape.glass) {
          let lit = this.lit.get(id);
          if (!lit) this.lit.set(id, (lit = litWindows(shape.glass, DRIVEN.test(id) ? CAB : 0)));
          const mesh = this.mesh(`${id} lit`, lit, () => this.lamp, 'none');
          if (mesh.count < MOST) {
            mesh.setMatrixAt(mesh.count, this.m);
            mesh.setColorAt(mesh.count++, this.windows.setScalar(night));
          }
        }
      });
    }
    this.build();
    this.beams.end();
    for (const mesh of this.meshes.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      this.stats.meshes++;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
