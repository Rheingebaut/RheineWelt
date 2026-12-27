// The platforms of the railway stations (switch `stations`): raised, with edges, boards and furniture. One is built when the
// player comes near and thrown away when he leaves: far away it costs one distance per picture.
import * as THREE from 'three';
import type { Physics } from '../../player/physics';
import { lampLightMaterial } from '../dressing/materials';
import { minuteOfDay } from '../light-clock';
import { geometryOf } from '../meshes';
import { lampHeads } from '../night/glow';
import { setTrodden } from '../vegetation/trodden';
import type { Landmark } from '../landmarks';
import type { World } from '../world';
import { modelsNow, paneMaterial, type Models } from './benrath/load';
import { BUILDING, fitOf, seatsOf, wing, type Fit } from './benrath/plan';
import { guideFloor } from './benrath/guide';
import { ownClocks, ownWay, PARTS, SMALL, wayFloor, wayPools, waySolids } from './benrath/way';
import { buildPlatform, hands, handsOf, reach, type Built } from './build';
import { buildWay } from './build-ways';
import { belowMaterial, lightBelow, stationMaterials } from './look';
import { headingOf, paved, solids, STATIONS, topAt, worldOf, type Platform } from './plan';
import { bare, solidWay, WAYS, type Way } from './ways';

/** Metres from the end of a platform at which it comes, and at which it goes again. */
const COMES = 420;
const GOES = 480;
/** Metres from the middle of a canopy within which it has all its parts. */
const FINE = 130;
/** Within so many metres a seat has all its parts, within so many it is there at all. */
const SEAT_FINE = 20;
const SEAT = 95;
/** Metres above the floor of a tunnel from which on light lies on the upper floor, and its mesh. */
const UPPER = 1;
const LIGHT_ABOVE = 'light above';

interface Place {
  id: string;
  name: string;
  p: Platform;
  /** Middle, and how far it reaches from there. */
  x: number;
  z: number;
  r: number;
  here: { root: THREE.Group; hands: THREE.Mesh; minute: number; lights: THREE.Object3D[]; fit: { x: number; z: number; near: THREE.Mesh; far: THREE.Mesh; panes: THREE.Mesh; seats: { x: number; z: number; near: THREE.Mesh; far: THREE.Mesh }[] } | null } | null;
}

interface WayIn {
  id: string;
  way: Way;
  root: THREE.Group | null;
  /** The hands of the clocks on the building, if it has any, and the minute they show. */
  clock: { hands: THREE.Mesh; minute: number } | null;
}

export class Stations {
  readonly group = new THREE.Group();
  readonly places: Place[] = STATIONS.flatMap((s) => s.platforms.map((p, i): Place => ({ id: `platform ${s.name} ${p.id} ${i}`, name: s.name, p, ...worldOf(p, reach(p), 0), r: reach(p), here: null })));
  readonly ways: WayIn[] = WAYS.map((way) => ({ id: `way ${way.station} ${way.name}`, way, root: null, clock: null }));
  private light: THREE.Material;

  constructor(scene: THREE.Scene, private world: World, private physics: Physics, private anisotropy = 4) {
    this.group.name = 'stations';
    this.light = lampLightMaterial(world.night);
    scene.add(this.group);
  }

  update(eye: { x: number; y: number; z: number }): void {
    lightBelow(this.world.night.value);
    let built = false;
    // the ground is open there: before the platforms
    for (const w of this.ways) {
      const away = Math.hypot(eye.x - w.way.x, eye.z - w.way.z);
      if (w.root && away > GOES) this.fill(w);
      else if (!w.root && !built && away < COMES && this.world.groundAt(w.way.x, w.way.z) !== null) {
        if (ownWay(w.way) && !modelsNow()) continue;
        this.dig(w);
        built = true;
      }
      if (w.root && ownWay(w.way)) for (const it of w.root.children) {
        if (it.name === LIGHT_ABOVE) it.visible = eye.y > w.root.position.y + UPPER + 1.2;
        const reach = SMALL[it.name];
        if (!reach) continue;
        const c = (it as THREE.Mesh).geometry.boundingSphere!.center;
        const far = Math.hypot(eye.x - w.way.x - c.x, eye.z - w.way.z - c.z);
        it.visible = far >= reach[0] && far < reach[1];
      }
      if (w.clock && away < 120 && w.clock.minute !== minuteOfDay()) {
        w.clock.hands.geometry.dispose();
        w.clock.hands.geometry = handsOf(ownClocks(w.way), (w.clock.minute = minuteOfDay()));
      }
    }
    for (const o of this.places) {
      const away = Math.hypot(eye.x - o.x, eye.z - o.z) - o.r;
      if (!o.here) {
        // one per picture, and only where the world has ground
        if (!built && away < COMES && this.world.groundAt(o.x, o.z) !== null) {
          const fit = fitOf(o.p);
          // its models first, so that nothing is built twice
          if (fit && !modelsNow()) continue;
          this.raise(o, fit);
          built = true;
        }
        continue;
      }
      if (away > GOES) {
        this.strike(o);
        continue;
      }
      const dark = this.world.night.value > 0;
      for (const l of o.here.lights) l.visible = dark;
      const { fit } = o.here;
      if (fit) {
        fit.near.visible = Math.hypot(eye.x - fit.x, eye.z - fit.z) < FINE;
        fit.far.visible = !(fit.panes.visible = fit.near.visible);
        for (const s of fit.seats) {
          const to = Math.hypot(eye.x - s.x, eye.z - s.z);
          s.near.visible = to < SEAT_FINE;
          s.far.visible = to >= SEAT_FINE && to < SEAT;
        }
      }
      const minute = minuteOfDay();
      if (away < 60 && minute !== o.here.minute) {
        o.here.hands.geometry.dispose();
        o.here.hands.geometry = hands(o.p, minute);
        o.here.minute = minute;
      }
    }
  }

  private dig(w: WayIn): void {
    const { kit, ground } = stationMaterials(this.world.night, this.anisotropy);
    const own = ownWay(w.way) && modelsNow();
    const built = own ? null : buildWay(w.way);
    const root = new THREE.Group();
    root.name = w.id;
    root.position.set(w.way.x, w.way.parts[0]!.f[0]!, w.way.z);
    for (const [g, m] of [[built?.body, kit], [built?.ground, ground]] as const) {
      if (!g) continue;
      const it = new THREE.Mesh(g, m);
      it.userData.shadow = 'both';
      root.add(it);
    }
    if (own) this.model(w, root, own, kit);
    root.updateMatrixWorld(true);
    this.group.add(root);
    const s = solidWay(w.way);
    this.physics.openTile(w.id);
    this.physics.addMesh(w.id, { ...s.ground, kind: 'kerb' });
    this.physics.addMesh(w.id, { ...s.walls, kind: 'building' });
    if (own) for (const more of waySolids(w.way, own)) this.physics.addMesh(w.id, { ...more, kind: 'building' });
    this.physics.addObjects(w.id, [], s.boxes);
    // what lies above the ground carries him as a platform does; what lies below is in the world's openings
    this.world.raise(w.id, w.way.parts.some((p) => p.u) ? s.ground : null);
    setTrodden(w.id, bare(w.way));
    w.root = root;
  }

  /** The way below Benrath and the building over it, as models. */
  private model(w: WayIn, root: THREE.Group, models: Models, kit: THREE.Material): void {
    const mark = this.building();
    const wears = {
      kit, below: belowMaterial(this.world.night, this.anisotropy), pane: paneMaterial(),
      // brickwork and window glass are those of the houses
      clinker: mark?.wearing('clinker') ?? kit, glass: mark?.wearing('glass') ?? kit,
    };
    for (const [name, look] of PARTS) {
      const g = models.get(name);
      if (!g) continue;
      const it = new THREE.Mesh(g, wears[look]);
      it.name = name;
      it.userData.shadow = look === 'pane' ? 'none' : 'both';
      it.userData.model = true;
      root.add(it);
    }
    for (const it of this.world.streets?.platform(w.id, [...wayFloor(w.way), ...guideFloor(w.way, (x, z) => this.world.groundAt(x, z))]) ?? []) root.add(it);
    // two floors, two meshes: seen from the lower one edge-on, light on the upper one would come through its walls as a bright line
    const all = wayPools(w.way);
    for (const upper of [false, true]) {
      const light = new THREE.Mesh(this.pools(all.filter((q) => q[1] > UPPER === upper)), this.light);
      light.name = upper ? LIGHT_ABOVE : '';
      light.userData.shadow = 'none';
      root.add(light);
    }
    const minute = minuteOfDay();
    const clock = new THREE.Mesh(handsOf(ownClocks(w.way), minute), kit);
    clock.userData.shadow = 'none';
    root.add(clock);
    w.clock = { hands: clock, minute };
    if (mark) mark.replaced = true;
  }

  private building(): Landmark | undefined {
    return this.world.landmarks.find((l) => l.entry.name === BUILDING);
  }

  private fill(w: WayIn): void {
    const mark = ownWay(w.way) ? this.building() : undefined;
    if (mark) mark.group.visible = !(mark.replaced = false);
    this.group.remove(w.root!);
    w.root!.traverse((q) => {
      // the models stay for the next time
      if (!q.userData.model) (q as THREE.Mesh).geometry?.dispose();
    });
    setTrodden(w.id, []);
    this.world.raise(w.id, null);
    this.physics.discard(this.physics.detachTile(w.id));
    w.root = w.clock = null;
  }

  private raise(o: Place, fit: Fit | null): void {
    const { kit, ground } = stationMaterials(this.world.night, this.anisotropy);
    const built = buildPlatform(o.p, o.name);
    const root = new THREE.Group();
    root.name = o.id;
    root.position.set(o.p.x, o.p.y[0]!, o.p.z);
    root.rotation.y = headingOf(o.p);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, shadow: string): THREE.Mesh => {
      const it = new THREE.Mesh(g, m);
      it.userData.shadow = shadow;
      root.add(it);
      return it;
    };
    mesh(built.body, kit, 'both');
    if (built.ground) mesh(built.ground, ground, 'receive');
    for (const it of built.floor ? this.world.streets?.platform(o.id, built.floor) ?? [] : []) {
      it.userData.shadow = 'receive';
      root.add(it);
    }
    const minute = minuteOfDay();
    const clock = mesh(hands(o.p, minute), kit, 'none');
    const models = fit && modelsNow();
    const [near, far, panes] = ['near', 'far', 'pane'].map((part) => models?.get(`${part}${fit?.name}`));
    let own: NonNullable<Place['here']>['fit'] = null;
    if (fit && near && far && panes) {
      const t = (fit.canopy[0] + fit.canopy[3]) / 2;
      const seats = seatsOf(o.p, fit).flatMap(({ model, t, u, turn }) => {
        const [fine, plain] = [models!.get(model), models!.get(`${model}far`)];
        if (!fine || !plain) return [];
        const place = (g: THREE.BufferGeometry): THREE.Mesh => {
          const it = mesh(g, kit, 'both');
          it.position.set(u, topAt(o.p, t) - o.p.y[0]!, -t);
          it.rotation.y = turn;
          it.visible = false;
          return it;
        };
        return [{ ...worldOf(o.p, t, u), near: place(fine), far: place(plain) }];
      });
      own = { seats, ...worldOf(o.p, t, wing(fit, t).mid), near: mesh(near, kit, 'both'), far: mesh(far, kit, 'both'), panes: mesh(panes, paneMaterial(), 'none') };
      own.far.visible = false;
    }
    const lamps = built.halos.length / 3;
    const lights: THREE.Object3D[] = [];
    if (lamps) {
      const heads = lampHeads(built.halos, Array.from({ length: lamps }, () => true), Array.from({ length: lamps }, (_, i) => (i * 0.37) % 1));
      root.add(heads);
      lights.push(heads, mesh(this.pools(built.pools), this.light, 'none'));
    }
    for (const l of lights) l.visible = this.world.night.value > 0;
    root.updateMatrixWorld(true);
    this.group.add(root);
    const s = solids(o.p);
    this.physics.openTile(o.id);
    this.physics.addMesh(o.id, { ...s.ground, kind: 'kerb' });
    this.physics.addMesh(o.id, { ...s.walls, kind: 'building' });
    this.physics.addObjects(o.id, s.posts, s.boxes);
    this.world.raise(o.id, s.ground);
    setTrodden(o.id, paved(o.p));
    o.here = { root, hands: clock, minute, lights, fit: own };
  }

  /** Round light on the paving under a lamp. */
  private pools(list: Built['pools']): THREE.BufferGeometry {
    const STEPS = 14;
    const p: number[] = [];
    const fall: number[] = [];
    const index: number[] = [];
    for (const [x, y, z, r] of list) {
      const base = fall.length;
      p.push(x, y, z);
      fall.push(1);
      for (let q = 0; q < STEPS; q++) {
        const t = (q / STEPS) * 2 * Math.PI;
        p.push(x + Math.cos(t) * r, y, z + Math.sin(t) * r);
        fall.push(0);
        index.push(base, base + 1 + ((q + 1) % STEPS), base + 1 + q);
      }
    }
    const g = geometryOf({ position: [p, 3], aFall: [fall, 1] }, index);
    g.setAttribute('aSeed', new THREE.Uint8BufferAttribute(fall.map(() => 102), 1, true));
    g.computeBoundingSphere();
    return g;
  }

  private strike(o: Place): void {
    this.group.remove(o.here!.root);
    // the models stay for the next time
    if (o.here!.fit) o.here!.root.remove(o.here!.fit.near, o.here!.fit.far, o.here!.fit.panes, ...o.here!.fit.seats.flatMap((s) => [s.near, s.far]));
    o.here!.root.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    this.world.raise(o.id, null);
    setTrodden(o.id, []);
    this.physics.discard(this.physics.detachTile(o.id));
    o.here = null;
  }
}
