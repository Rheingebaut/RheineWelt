// The big fair on the Oberkassel meadows (switch `funfair`, event part `funfair`): booths and rides along a lane, the big wheel one
// sees from the bridges and the old town, people, and what one can do there: throw at cans, eat, go round in the wheel.
// What stands where and what it costs: content/funfair/fair.json of the region. Places: plan.ts, shapes: booths.ts and rides.ts.
import * as THREE from 'three';
import def from '@region/content/funfair/fair.json';
import { formatEuro, toCents } from '../../../core/money';
import { plain } from '../../../world/riverside/build';
import { bankMaterial, groundMaterial } from '../../../world/riverside/look';
import { Shape, type V } from '../../../world/riverside/shape';
import { Strollers } from '../../../world/riverside/strollers';
import { lampHeads } from '../../../world/night/glow';
import { warmUp } from '../../../world/night/dark';
import type { EventPart, EventRun } from '../../calendar';
import type { Crowds, Lot } from '../shared/crowd';
import { marketCrowd } from '../fishmarket/crowd';
import { KINDS } from '../fishmarket/people';
import { WayIn } from '../way-in';
import type { Action, EventContext } from '..';
import { goods, shell } from './booths';
import { CansScene } from './cans-scene';
import { STEPS, visitors } from './people';
import { ALONG, ARCH, at, away, chainPace, CHAINS, fromWorld, gondola as gondolaAt, GROUND, isBooth, LANE, liftAt, onLane, SHIP, solids, STANDS, standOf, swingAt, TOWER, wheelTurn, WHEEL, type Stand } from './plan';
import { arch, chainsCrown, chainSeat, chainsStand, garlands, gondola, GONDOLAS, lift, scooter, SEATS, ship, shipStand, tables, tent, towerStand, wheelRim, wheelStand } from './rides';
import { WheelRide } from './wheel-ride';

/** Metres from the fair within which it is put up, and beyond which it is taken down: the wheel is seen across the river. */
const BUILD = 1150;
const LEAVE = 1350;
/** Goods, tables and floor are drawn from here on; people come from PEOPLE on. */
const NEAR = 170;
const PEOPLE = 260;
/** Milliseconds of building in one picture. */
const SLICE = 3;
/** Metres of the floor over the ground: soles go in by as much. */
const FLOOR = 0.04;
/** Stands in one drawing. */
const TOGETHER = 4;
/** Metres round a counter in which E does something. */
const REACH = 2.4;
/** Radians a second of the chain carousel, and how far its seats fly out. */
const SPIN = 1.15;
const FLY = 0.78;

interface Built {
  root: THREE.Group;
  near: THREE.Mesh[];
  rim: THREE.Object3D;
  cars: THREE.InstancedMesh[];
  crown: THREE.Object3D;
  seats: THREE.InstancedMesh[];
  ship: THREE.Object3D;
  lift: THREE.Object3D;
}

const STANDING: Partial<Record<Stand['kind'], (m: Shape, q: Stand) => void>> = { wheel: wheelStand, chains: chainsStand, ship: shipStand, tower: towerStand, scooter, tent };

export class FunFair implements EventPart {
  private readonly way: WayIn;
  private readonly cans: CansScene;
  private readonly ride: WheelRide;
  private readonly start = onLane(0, 0);
  private running: EventRun | null = null;
  private crowds: Crowds | null = null;
  private built: Built | null = null;
  private work: Generator<void, Built> | null = null;
  /** Counts up when what is being put up is no longer wanted. */
  private turn = 0;
  private floor: THREE.Mesh | null = null;
  private heights = new Map<number, number>();
  private people: { lot: Lot; strollers: Strollers } | null = null;
  private solid = false;
  /** Seconds the rides have run, radians the carousel has turned. */
  private time = 20;
  private spun = 0;
  private flown = -1;
  private pending = 0;
  private won: string | null;

  constructor(private c: EventContext) {
    this.way = new WayIn(c, def.event, def.text.offer, this.start);
    this.won = (c.save.get('funfair') as { won?: string } | null)?.won ?? null;
    this.cans = new CansScene(c, standOf(def.cans.stand), def.cans, () => this.won !== null && this.won === this.today, () => {
      this.won = this.today;
      c.save.set('funfair', { won: this.won ?? undefined });
    });
    this.ride = new WheelRide(c, standOf(def.ride.stand), toCents(def.ride.price));
    c.actions.push((key) => this.action(key));
    c.marks.push(() => this.marks());
    c.events.on('input.decline', () => this.stop());
    void marketCrowd(c.scene, c.models.figures).then((crowds) => (this.crowds = crowds));
    // one of many at once is a shader of its own: drawn once while the game loads
    const m = new Shape();
    m.box(0, 0, 0, 0.01, 0.01, 0.01, plain('#ffffff'));
    const one = new THREE.InstancedMesh(m.geometry(), bankMaterial(c.world.night), 1);
    one.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -900, 0));
    one.userData.shadow = 'none';
    c.scene.add(warmUp(one));
  }

  /** The day of the fair, also after midnight. */
  private get today(): string | null {
    return this.running?.day ?? null;
  }

  // ---------------------------------------------------------------- by the calendar

  begin(run: EventRun): void {
    this.running = run;
  }

  update(dt: number, run: EventRun): void {
    this.running = run;
    this.pending += dt;
    const p = this.c.player.getPosition();
    const far = away(p.x, p.z);
    if (!this.built && !this.work && far < BUILD) this.putUp();
    else if (far > LEAVE && (this.built || this.work)) this.takeDown();
    this.build();
    if (!this.playing) this.way.update(dt, run, !!this.built, '');
    if (run.phase !== 'on') this.stop();
    this.time += dt;
    this.spun += dt * SPIN * chainPace(this.time);
    this.turnRides();
    this.cans.update(dt);
    this.ride.update(this.time);
    if (this.built) this.nearBy(far, p, run);
  }

  draw(): void {
    if (this.people && this.crowds) {
      this.people.strollers.update(this.pending, this.running?.phase === 'on' ? 0.95 : 0, this.c.camera.position);
      this.crowds.update(this.pending, this.c.camera);
    }
    this.pending = 0;
  }

  /** The next day may begin in the same picture: then all of it stays. */
  end(): void {
    this.stop();
    this.way.end();
    this.running = null;
    queueMicrotask(() => void (this.running ?? this.takeDown()));
  }

  private get playing(): boolean {
    return this.cans.playing || this.ride.playing;
  }
  private stop(): void {
    this.cans.stop();
    this.ride.stop();
  }

  // ---------------------------------------------------------------- setting up

  private putUp(): void {
    this.work = this.pieces();
  }

  /** A little of it in each picture; then over to the graphics card, then it is shown. */
  private build(): void {
    const { work } = this;
    if (!work) return;
    const t0 = performance.now();
    do {
      const step = work.next();
      if (!step.done) continue;
      this.work = null;
      this.built = step.value;
      return this.show(step.value.root);
    } while (performance.now() - t0 < SLICE);
  }

  private show(root: THREE.Object3D): void {
    const turn = this.turn;
    root.visible = false;
    this.c.scene.add(root);
    const sent = this.c.world.stream?.uploads?.send([root]);
    if (sent) void sent.then(() => void (turn === this.turn && (root.visible = true)));
    else root.visible = true;
  }

  private *pieces(): Generator<void, Built> {
    const { c } = this;
    const material = bankMaterial(c.world.night);
    const root = new THREE.Group();
    root.name = 'fair';
    const near: THREE.Mesh[] = [];
    const mesh = (m: Shape, name: string, shadow: string, parent: THREE.Object3D = root): THREE.Mesh => {
      const o = new THREE.Mesh(m.geometry(), material);
      o.name = `fair ${name}`;
      o.userData.shadow = shadow;
      parent.add(o);
      return o;
    };
    const frame = (q: { x: number; z: number; heading: number }): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(q.x, GROUND, q.z);
      g.rotation.y = q.heading + Math.PI;
      root.add(g);
      return g;
    };
    /** Shapes of a few neighbours in one drawing, in metres from the first of them. */
    const origin = onLane(LANE.long / 2, 0);
    const into = (m: Shape, q: { x: number; z: number; heading: number }): void => {
      const [k, s] = [Math.cos(q.heading), Math.sin(q.heading)];
      m.warp = ([u, y, w]) => [q.x - u * k - w * s - origin.x, y, q.z + u * s - w * k - origin.z];
    };
    const home = (o: THREE.Mesh): THREE.Mesh => (o.position.set(origin.x, GROUND, origin.z), o);

    for (const side of [-1, 1]) {
      const row = STANDS.filter((q) => q.t * side > 0);
      for (let i = 0; i < row.length; i += TOGETHER) {
        const [far, close] = [new Shape(), new Shape()];
        for (const q of row.slice(i, i + TOGETHER)) {
          const n = STANDS.indexOf(q);
          into(far, q);
          into(close, q);
          if (isBooth(q.kind)) {
            shell(far, q, n);
            yield;
            goods(close, q.kind, n);
          } else {
            STANDING[q.kind]!(far, q);
            yield;
            if (q.kind === 'tent') tables(close);
          }
          yield;
        }
        home(mesh(far, `row ${side * (i + 1)}`, 'both'));
        yield;
        if (close.triangles) near.push(home(mesh(close, `goods ${side * (i + 1)}`, 'receive')));
        yield;
      }
    }
    const lights = new Shape();
    into(lights, { ...onLane(ARCH.s, 0), heading: ALONG + Math.PI });
    arch(lights);
    yield;
    const mast = (s: number, t: number): V => {
      const p = onLane(s, t);
      const [x, z] = [p.x - origin.x, p.z - origin.z];
      lights.rod([x, 3, z], [x, 5.6, z], 0.035, plain('#d9dcd6'), 5);
      return [x, 5.55, z];
    };
    lights.warp = (v) => v;
    garlands(lights, mast, 9, LANE.long - 14);
    home(mesh(lights, 'lights', 'none'));
    yield;

    const wheel = frame(standOf(def.ride.stand));
    const hub = new THREE.Group();
    hub.position.set(0, WHEEL.axle, -WHEEL.back);
    wheel.add(hub);
    const rim = new THREE.Group();
    hub.add(rim);
    const ring = new Shape();
    wheelRim(ring);
    yield;
    mesh(ring, 'wheel', 'cast', rim);
    rim.add(this.halos(Array.from({ length: WHEEL.cars * 2 }, (_, i) => [Math.sin((i / WHEEL.cars) * Math.PI) * WHEEL.r, Math.cos((i / WHEEL.cars) * Math.PI) * WHEEL.r, i % 2 ? 1.5 : -1.5])));
    yield;
    const cars = GONDOLAS.map((colour) => {
      const m = new Shape();
      gondola(m, colour);
      const o = new THREE.InstancedMesh(m.geometry(), material, WHEEL.cars / GONDOLAS.length);
      o.name = 'fair gondolas';
      o.userData.shadow = 'none';
      hub.add(o);
      return o;
    });
    yield;

    const chains = frame(STANDS.find((q) => q.kind === 'chains')!);
    const crown = new THREE.Group();
    crown.position.z = -CHAINS.back;
    chains.add(crown);
    const top = new Shape();
    chainsCrown(top);
    mesh(top, 'carousel', 'cast', crown);
    yield;
    const seats = [0, 1, 2, 3].map((k) => {
      const m = new Shape();
      chainSeat(m, k);
      const o = new THREE.InstancedMesh(m.geometry(), material, SEATS.many / 4);
      o.name = 'fair seats';
      o.userData.shadow = 'none';
      crown.add(o);
      return o;
    });
    yield;

    const hull = new Shape();
    ship(hull);
    const swing = mesh(hull, 'ship', 'cast', frame(STANDS.find((q) => q.kind === 'ship')!));
    swing.position.set(0, SHIP.axle, -SHIP.back);
    yield;
    const ringOfSeats = new Shape();
    lift(ringOfSeats);
    const falls = mesh(ringOfSeats, 'lift', 'none', frame(STANDS.find((q) => q.kind === 'tower')!));
    falls.position.z = -TOWER.back;

    // points of light over every board, so that the rows glow from across the river
    const glow = STANDS.flatMap((q) => [-2.8, -1.4, 0, 1.4, 2.8].map((u) => {
      const p = at(q, u, 0.6);
      return [p.x, GROUND + (isBooth(q.kind) ? 4.4 : 5.6), p.z];
    }));
    root.add(this.halos(glow));
    for (const o of near) o.visible = false;
    this.flown = -1;
    return { root, near, rim, cars, crown, seats, ship: swing, lift: falls };
  }

  private halos(points: number[][]): THREE.Points {
    return lampHeads(points.flat(), points.map(() => true), points.map((_, i) => 0.05 + 0.1 * ((i * 0.37) % 1)));
  }

  private turnRides(): void {
    const b = this.built;
    if (!b?.root.visible) return;
    b.rim.rotation.z = -wheelTurn(this.time);
    const m = new THREE.Matrix4();
    b.cars.forEach((o, k) => {
      for (let i = 0; i < o.count; i++) {
        const t = gondolaAt(i * GONDOLAS.length + k, this.time);
        o.setMatrixAt(i, m.makeTranslation(Math.sin(t) * WHEEL.r, Math.cos(t) * WHEEL.r, 0));
      }
      o.instanceMatrix.needsUpdate = true;
      if (!o.boundingSphere) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), WHEEL.r + 4);
    });
    b.crown.rotation.y = this.spun;
    const pace = chainPace(this.time);
    if (pace !== this.flown) {
      this.flown = pace;
      const [turn, lean] = [new THREE.Matrix4(), new THREE.Matrix4()];
      b.seats.forEach((o, k) => {
        for (let i = 0; i < o.count; i++) {
          const a = ((i * 4 + k) / SEATS.many) * 2 * Math.PI;
          m.makeTranslation(Math.sin(a) * SEATS.r, SEATS.y, Math.cos(a) * SEATS.r).multiply(turn.makeRotationY(a)).multiply(lean.makeRotationX(-FLY * pace * pace)).multiply(turn.makeRotationY(Math.PI / 2));
          o.setMatrixAt(i, m);
        }
        o.instanceMatrix.needsUpdate = true;
        if (!o.boundingSphere) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 14);
      });
    }
    b.ship.rotation.z = swingAt(this.time);
    b.lift.position.y = 0.9 + liftAt(this.time) * (TOWER.high - 4.5);
  }

  /** Whole metres, asked once each. */
  private readonly ground = (x: number, z: number): number => {
    const k = Math.round(x) * 65536 + Math.round(z);
    let y = this.heights.get(k);
    if (y === undefined) {
      const at = this.c.world.builtAt(Math.round(x), Math.round(z));
      y = at === null || Math.abs(at - GROUND) > 1.5 ? GROUND : at;
      this.heights.set(k, y);
    }
    return y;
  };

  /** What is only there for those who are there: goods, floor, people, walls one runs into. */
  private nearBy(far: number, p: { x: number; y: number; z: number }, run: EventRun): void {
    const { c } = this;
    const b = this.built!;
    for (const o of b.near) o.visible = far < NEAR;
    const here = far < PEOPLE && b.root.visible && c.world.isLoaded(onLane(0, 0).x, onLane(0, 0).z) && c.world.isLoaded(onLane(LANE.long, 0).x, onLane(LANE.long, 0).z);
    if (here && !this.solid) {
      this.solid = true;
      c.player.addObstacles('fair', solids());
      b.root.add(this.cans.root);
    } else if (here && !this.floor) this.layFloor();
    else if (here && !this.people && this.crowds && run.phase === 'on') this.peopleCome(this.crowds);
    if (this.people && (run.phase !== 'on' || far > PEOPLE + 60)) this.peopleGo();
    if (this.people) this.crowds!.aside(c.player.mode === 'foot' ? p : null, this.cans.playing ? 1 : 0.7);
  }

  /** Gravel between the rows, in the light of the booths. */
  private layFloor(): void {
    const m = new Shape();
    const y = (q: { x: number; z: number }): number => this.ground(q.x, q.z) + FLOOR - GROUND;
    const o = onLane(LANE.long / 2, 0);
    const v = (s: number, t: number): V => {
      const q = onLane(s, t);
      return [q.x - o.x, y(q), q.z - o.z];
    };
    const light = (s: number, t: number): number => {
      const one = STANDS.reduce((best, q) => Math.max(best, 1 - Math.hypot(Math.max(0, Math.abs(s - q.s) - (isBooth(q.kind) ? 3 : 9)), t - q.t) / 7), 0);
      return 0.1 + 0.5 * one * one;
    };
    const across = [-7.6, -5.2, -2.6, 0, 2.6, 5.2, 7.6];
    const stone = plain('#a89f8f');
    for (let s = -2; s < LANE.long; s += 2) for (let i = 0; i + 1 < across.length; i++) {
      const [a, b, t, u] = [s, Math.min(s + 2, LANE.long), across[i]!, across[i + 1]!];
      m.quad(v(a, t), v(b, t), v(b, u), v(a, u), stone, [light(a, t), light(b, t), light(b, u), light(a, u)]);
    }
    const mesh = new THREE.Mesh(m.geometry(), groundMaterial(this.c.world.night));
    mesh.name = 'fair floor';
    mesh.userData.shadow = 'receive';
    mesh.position.set(o.x, GROUND, o.z);
    this.built!.root.add(mesh);
    this.built!.near.push(mesh);
    this.floor = mesh;
  }

  private peopleCome(crowds: Crowds): void {
    const line = (s: number, t: number): readonly [number, number] => {
      const p = onLane(s, t);
      return [p.x, p.z];
    };
    const lot = crowds.lot('fair', visitors(this.ground, def.cans.stand));
    const strollers = new Strollers(crowds, [{ line: [line(7, 0), line(LANE.long - 6, 0)], half: 2.1, people: 46 }], KINDS.slice(0, 8), this.ground, ['own', 'summer', 'own', 'shopping', 'summer']);
    this.people = { lot, strollers };
    this.c.scene.add(lot.root, strollers.root);
  }
  private peopleGo(): void {
    this.people?.lot.drop();
    this.people?.strollers.drop();
    this.people = null;
    this.crowds?.aside(null);
  }

  private takeDown(): void {
    this.turn++;
    this.work = null;
    this.peopleGo();
    this.heights.clear();
    const b = this.built;
    this.built = null;
    this.floor = null;
    if (this.solid) this.c.player.addObstacles('fair', []);
    this.solid = false;
    if (!b) return;
    b.root.remove(this.cans.root);
    this.c.scene.remove(b.root);
    b.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.geometry) return;
      this.c.world.stream?.uploads?.forget(m);
      m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
    });
  }

  // ---------------------------------------------------------------- what one can do

  private get food(): [Stand, (typeof def.food)[keyof typeof def.food]][] {
    return Object.entries(def.food).map(([id, f]) => [standOf(id), f]);
  }

  private marks(): ReturnType<EventContext['marks'][number]> {
    if (this.running?.phase !== 'on') return [];
    return [...Object.keys(def.food), def.cans.stand, def.ride.stand].map((id) => {
      const q = standOf(id);
      return { id: `fair-${id}`, kind: 'event' as const, name: q.name, x: q.x, z: q.z };
    });
  }

  private action(key: string): Action | null {
    if (this.playing || this.c.player.mode !== 'foot') return null;
    const p = this.c.player.getPosition();
    if (away(p.x, p.z) > 12) return null;
    const { running } = this;
    if (!running) return Math.hypot(p.x - this.start.x, p.z - this.start.z) < 4 ? this.way.offer(key) : null;
    if (running.phase !== 'on' || !this.solid) return null;
    const close = (q: Stand, u = 0, w = 1.2): boolean => {
      const to = at(q, u, w);
      return Math.hypot(p.x - to.x, p.z - to.z) < REACH;
    };
    const cans = standOf(def.cans.stand);
    if (close(cans)) return { hint: `${key} – Dosen werfen (${formatEuro(this.cans.price)})`, run: () => this.way.begin(() => this.cans.begin()) };
    const wheel = standOf(def.ride.stand);
    if (close(wheel, STEPS.u, STEPS.w) || close(wheel, 0, 0.5)) return { hint: `${key} – Riesenrad fahren (${formatEuro(toCents(def.ride.price))})`, run: () => this.way.begin(() => this.ride.begin(this.time)) };
    for (const [q, f] of this.food) if (close(q)) return { hint: `${key} – ${f.hint}`, run: () => void this.c.openList({ id: `fair-${q.id}`, title: q.name, note: f.note, verb: 'kaufen', rows: () => this.c.goods(f.sells, q.name) }) };
    return null;
  }

  // ---------------------------------------------------------------- for tests and pictures

  state(): Record<string, unknown> {
    const b = this.built;
    let triangles = 0;
    b?.root.traverse((o) => void ((o as THREE.Mesh).isMesh && (triangles += ((o as THREE.Mesh).geometry.getAttribute('position').count / 3) * ((o as THREE.InstancedMesh).count ?? 1))));
    return {
      built: !!b, shown: !!b?.root.visible, building: !!this.work, solid: this.solid, floor: !!this.floor, people: this.people ? this.people.lot.list.length + this.people.strollers.count : 0,
      phase: this.running?.phase ?? null, time: this.time, triangles: Math.round(triangles), won: this.won, cans: this.cans.state(), ride: this.ride.state(),
      spots: Object.fromEntries(STANDS.map((q) => [q.id, { ...at(q, 0, 1.2), heading: q.heading + Math.PI }])), where: fromWorld(this.c.player.getPosition().x, this.c.player.getPosition().z),
    };
  }
}
