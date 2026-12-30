// The avenue with its moat (switch `boulevard`): shop fronts on both sides, the department store at its north end with
// its windows and their Christmas, the house on the square, and the Triton fountain. All of it is laid over the world as
// it was baked; what is in the way there is not drawn (covers.ts). The worker builds (make.ts), here it is hung up.
// Fronts are there as long as their tile; what lies in the windows and stands on the pavement only near by.
import * as THREE from 'three';
import { insideRing } from '../lines';
import { LAYER_DETAIL } from '../look';
import { marketsOpen } from '../market/plan';
import type { FigureLibrary } from '../../people/library';
import type { Physics } from '../../player/physics';
import type { World } from '../world';
import { ORIGIN } from './cut';
import { clock, looks, type Looks } from './look';
import { allWords, type Job, type Made } from './make';
import { People } from './people';
import { APRON, FRONTS, left, solid, stands, STORE_FRONTS, things, type Frame, type Taken } from './plan';

/** Metres at which goods come and go. */
const NEAR = 120;
const GONE = 150;
/** Bins, bicycles and other chance furniture stay away from shop windows and doors. */
export function keepFree(): { ax: number; az: number; bx: number; bz: number; r: number }[] {
  return [...FRONTS, ...STORE_FRONTS].map(({ frame: f }) => {
    const [a, b] = [f.at(0, APRON / 2), f.at(f.long, APRON / 2)];
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z, r: APRON / 2 };
  });
}

type Order = (job: Job, done: (made: THREE.Mesh[]) => void) => void;

/** A form that is there, on order, or not wanted. `turn` tells an answer that comes too late from one that counts. */
class Hung {
  meshes: THREE.Mesh[] = [];
  private asked = false;
  private turn = 0;
  constructor(private group: THREE.Group, private order: Order, private job: () => Job) {}
  get idle(): boolean {
    return !this.asked;
  }
  /** Old meshes stay until the new ones are there. */
  ask(): void {
    this.asked = true;
    const mine = ++this.turn;
    this.order(this.job(), (made) => {
      if (mine !== this.turn) return made.forEach((o) => o.geometry.dispose());
      this.clear();
      this.meshes = made;
      for (const o of made) this.group.add(o);
    });
  }
  drop(): void {
    this.turn++;
    this.asked = false;
    this.clear();
  }
  private clear(): void {
    for (const o of this.meshes) this.group.remove(o), o.geometry.dispose();
    this.meshes = [];
  }
}

/** Something that has a far form, kept with its tile, and a near one. */
class Part {
  readonly group = new THREE.Group();
  readonly far: Hung;
  readonly near: Hung;

  constructor(readonly id: string, readonly x: number, readonly z: number, readonly reach: number, order: Order, far: () => Job, near: () => Job, readonly wanted: () => boolean = () => true) {
    this.group.name = `boulevard ${id}`;
    this.far = new Hung(this.group, order, far);
    this.near = new Hung(this.group, order, near);
  }
  away(eye: { x: number; z: number }): number {
    return Math.hypot(eye.x - this.x, eye.z - this.z) - this.reach;
  }
  update(eye: THREE.Vector3, there: boolean): void {
    if (!there) {
      if (!this.far.idle) this.far.drop(), this.near.drop();
      return;
    }
    if (this.far.idle) this.far.ask();
    const away = this.away(eye);
    if (this.near.idle && away < NEAR) this.near.ask();
    else if (!this.near.idle && away > GONE) this.near.drop();
  }
  /** Another season. */
  renew(): void {
    if (!this.far.idle) this.far.ask();
    if (!this.near.idle) this.near.ask();
  }
}

export class Boulevard {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private waiting = new Map<number, (made: Made[]) => void>();
  private asked = 0;
  private readonly shops: Part[];
  private readonly stores: Part[];
  private readonly parts: Part[];
  private readonly street: Hung;
  private readonly streetGroup = new THREE.Group();
  private readonly people: People;
  private readonly paint: Looks;
  private christmas = marketsOpen();
  private taken: Taken | null = null;
  private readonly all = things();

  constructor(scene: THREE.Scene, private world: World, private physics: Physics, figures: FigureLibrary, private now: () => { month: number; hour: number; rain: boolean }) {
    allWords();
    this.paint = looks(world.night);
    const ground = (x: number, z: number): number => world.standAt(x, z, 40) ?? 36;
    this.people = new People(figures, scene, ground);
    this.worker.onmessage = ({ data }: MessageEvent<{ n: number; made: Made[] }>) => {
      this.waiting.get(data.n)?.(data.made);
      this.waiting.delete(data.n);
    };
    this.worker.onerror = (e) => console.error('boulevard: the worker failed,', e.message);

    const part = (id: string, f: Frame, far: Job['what'], near: Job['what'], more: () => Partial<Job> = () => ({}), wanted?: () => boolean): Part => {
      const p = f.at(f.long / 2);
      const job = (what: Job['what']) => (): Job => ({ what, id, christmas: this.christmas, ...more() });
      return new Part(id, p.x, p.z, f.long / 2, this.order, job(far), job(near), wanted);
    };
    this.shops = FRONTS.map((f) => part(f.id, f.frame, 'front', 'goods', undefined, () => stands(f)));
    this.stores = STORE_FRONTS.map((f) => part(f.id, f.frame, 'store', 'windows', () => ({ ground: f.bays.map((b) => {
      const p = f.frame.at((b.from + b.to) / 2, 1.5);
      return ground(p.x, p.z);
    }) })));
    const well = (what: Job['what']) => (): Job => ({ what, id: 'fountain', christmas: false });
    this.parts = [...this.shops, ...this.stores, new Part('fountain', ORIGIN[0], ORIGIN[2], 6, this.order, well('fountain'), well('water'))];
    this.street = new Hung(this.streetGroup, this.order, () => ({ what: 'things', id: '', christmas: this.christmas, things: left(this.all, this.taken) }));
    this.streetGroup.name = 'boulevard street';
    for (const p of this.parts) scene.add(p.group);
    scene.add(this.streetGroup, this.samples());
  }

  /** One point of each material, so that its shader is there from the start. */
  private samples(): THREE.Group {
    const group = new THREE.Group();
    const none = (n: number): Float32Array => new Float32Array(n);
    for (const paint of ['still', 'moving', 'glass', 'water'] as const) {
      const o = this.hang({ name: 'shader', paint, shadow: 'none', detail: false, at: [0, -60, 0], ball: [0, 0, 0, 1], triangles: 1, position: Float32Array.of(0, 0, 0, 0.01, 0, 0, 0, 0, 0.01), normal: Int8Array.of(0, 127, 0, 0, 127, 0, 0, 127, 0), aAt: none(9), color: none(9), aGlow: none(3), moves: paint === 'moving' ? none(36) : null });
      o.frustumCulled = false;
      group.add(o);
    }
    return group;
  }

  private readonly order: Order = (job, done) => {
    const n = this.asked++;
    this.waiting.set(n, (made) => done(made.map((m) => this.hang(m))));
    this.worker.postMessage({ n, job });
  };

  private hang(m: Made): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3, true));
    g.setAttribute('aAt', new THREE.BufferAttribute(m.aAt, 3));
    g.setAttribute('color', new THREE.BufferAttribute(m.color, 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(m.aGlow, 1));
    if (m.moves) {
      const all = new THREE.InterleavedBuffer(m.moves, 12);
      for (const [i, name] of ['aPivot', 'aSwing', 'aRound'].entries()) g.setAttribute(name, new THREE.InterleavedBufferAttribute(all, 4, i * 4));
    }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(m.ball[0], m.ball[1], m.ball[2]), m.ball[3]);
    const mesh = new THREE.Mesh(g, this.paint[m.paint]);
    mesh.name = `boulevard ${m.name}`;
    mesh.userData.shadow = m.shadow;
    mesh.position.set(...m.at);
    if (m.detail) mesh.layers.set(LAYER_DETAIL);
    if (m.paint === 'glass' || m.paint === 'water') mesh.renderOrder = m.paint === 'glass' ? 2 : 3;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  /** Once per picture. */
  update(dt: number, camera: THREE.PerspectiveCamera): void {
    clock.value += dt;
    const eye = camera.position;
    const open = marketsOpen();
    if (open !== this.christmas) {
      this.christmas = open;
      for (const s of this.stores) s.renew();
    }
    for (const p of this.parts) p.update(eye, p.wanted() && this.world.isLoaded(p.x, p.z));
    const here = this.shops.some((s) => !s.near.idle);
    if (here && this.street.idle) this.furnish();
    else if (!here && !this.street.idle) this.street.drop(), this.physics.addObstacles('boulevard', []);
    this.people.update(dt, open && this.stores.some((s) => !s.near.idle), this.now(), camera);
  }

  /** What stands on the pavement, and its solids. */
  private furnish(): void {
    this.physics.addObstacles('boulevard', left(this.all, this.taken).map(solid));
    this.street.ask();
  }

  private apart = new Map<string, { rings: readonly number[][]; things: boolean }>();
  /** As the riverside's: an event has these places (outlines x, z, x, z …) for people of its own; with `things` also tables, chairs,
   * tubs and boards go, and their solids. Fronts, windows and the fountain stay. */
  keepOff(who: string, rings: readonly number[][] | null, { things: also = false }: { things?: boolean } = {}): void {
    if (rings) this.apart.set(who, { rings, things: also });
    else if (!this.apart.delete(who)) return;
    const inside = (of: readonly { rings: readonly number[][] }[]): Taken | null => {
      const all = of.flatMap((o) => o.rings);
      return all.length ? (x, z) => all.some((r) => insideRing(x, z, r)) : null;
    };
    const all = [...this.apart.values()];
    this.people.keepOff(inside(all));
    this.taken = inside(all.filter((o) => o.things));
    if (!this.street.idle) this.furnish();
  }

  /** `orders` = what the worker still has to build. */
  state(): { christmas: boolean; people: number; orders: number; things: number; triangles: number; parts: { id: string; far: number; near: number }[] } {
    const size = (f: Hung): number => f.meshes.reduce((n, o) => n + o.geometry.getAttribute('position').count / 3, 0);
    const parts = this.parts.filter((p) => !p.far.idle).map((p) => ({ id: p.id, far: size(p.far), near: size(p.near) }));
    return { christmas: this.christmas, people: this.people.count, orders: this.waiting.size, things: left(this.all, this.taken).length, triangles: parts.reduce((n, p) => n + p.far + p.near, size(this.street)), parts };
  }
}
