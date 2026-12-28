// The long-term campers at the Unterbach lake (switch `campers`): rows of caravans with porches and gardens on both camp sites, lamps,
// boards, kiosk and wash house, and people by season, hour and weather. The player's own pitches (../../game/street/camp/) stay free.
// Every body is made once while the game loads (kit.ts) and drawn as copies: fine ones round the eye, plain ones beyond. What stands
// where: rules.ts. A part of a site comes and goes with its tile.
import * as THREE from 'three';
import type { FigureLibrary } from '../../people/library';
import type { Physics } from '../../player/physics';
import { Crowds, type Lot, type Reveller } from '../../game/events/shared/crowd';
import { clearStrip } from '../clearings';
import { lampLightMaterial } from '../dressing/materials';
import { LAYER_DETAIL } from '../look';
import { warmUp } from '../night/dark';
import { Part, type Paints } from '../riverside';
import { bankMaterial, groundMaterial } from '../riverside/look';
import { Shape } from '../riverside/shape';
import { Strollers } from '../riverside/strollers';
import { lawn } from '../season';
import { setTrodden } from '../vegetation/trodden';
import { Puffs } from '../weather/puffs';
import type { World } from '../world';
import { buildBoard, buildFar, buildFlag, buildGarden, buildGardenFar, buildHome, buildKiosk, buildLamp, buildWash, KIOSK, LAMP, WASH } from './kit';
import { CROWD } from './people';
import { bareOf, campers, cleared, DEEP, GARDENS, HOMES, isOpen, kioskOpen, KINDS, outside, placed, SITES, solidsOf, type Now, type Pitch, type Site, type Smoke, type Spot } from './rules';
import { layTurf, reachOf, type Reach } from './turf';
import type { BoxCollision } from '../../core/types';

/** Metres from a site's rim at which it is drawn, at which people come. */
const SHOWN = 430;
const PEOPLE = 170;
/** Fine bodies reach so far; the eye moves so far before they are picked anew. */
const FINE = 46;
const STEP = 5;
const SIZE = 500;
/** Pitches whose walls go into the physics in one picture. */
const AT_ONCE = 12;
/** Grills smoke only near by. */
const SMOKES = 110;

/** Everything one kind of body needs: fine and open, fine and shut, plain and open, plain and shut. */
type Set4 = [THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh];

interface Stand {
  pitch: Pitch;
  y: number;
  at: THREE.Matrix4;
  tint: THREE.Color;
}

const made = (build: (m: Shape) => void): THREE.BufferGeometry => {
  const m = new Shape();
  build(m);
  return m.geometry();
};
const heading = (s: Spot): number => (-s[2] * Math.PI) / 180;

/** What a tile holds of a site beside its pitches: lamps with their light, board, flags, kiosk, wash house. */
class Quarter extends Part {
  stands: Stand[] = [];
  /** Pitches whose walls are not in the physics yet. */
  private due: Pitch[] = [];
  private solid = 0;
  /** Pitches whose lawn is not laid yet, and what is laid so far. */
  private bare: Stand[] = [];
  private turf = new Shape();
  private readonly reach = new Map<Pitch, Reach>();
  here = false;
  private readonly lamps: readonly (readonly [number, number])[];
  private readonly pitches: readonly Pitch[];

  constructor(readonly site: Site, private n: number, readonly tile: string, private world: World, private physics: Physics, paint: Paints, private grass: THREE.Material) {
    const [i, j] = tile.split('_').map(Number) as [number, number];
    const pitches = site.pitches.filter((p) => tileOf(p.x, p.z) === tile);
    const lamps = site.lamps.filter(([x, z]) => tileOf(x, z) === tile);
    const all = [...pitches.map((p) => [p.x, p.z] as const), ...lamps];
    const mid = (k: 0 | 1): number => (all.length ? all.reduce((v, a) => v + a[k], 0) / all.length : ((k ? j : i) + 0.5) * SIZE);
    super(`camp ${site.id} ${tile}`, mid(0), 42, mid(1), paint);
    this.pitches = pitches;
    this.lamps = lamps;
    for (const p of pitches) this.reach.set(p, reachOf(site, p));
  }
  private mine = (s: readonly number[] | null): boolean => !!s && tileOf(s[0]!, s[1]!) === this.tile;

  /** True = something came or went. */
  follow(shown: boolean): boolean {
    if (this.here && this.due.length) this.harden();
    if (this.here && this.bare.length) this.lay();
    const there = shown && this.world.isLoaded(this.origin.x, this.origin.z);
    if (there === this.here) return false;
    this.here = there;
    if (there) this.raise();
    else this.lower();
    return true;
  }

  private raise(): void {
    const ground = (x: number, z: number): number | null => this.world.groundAt(x, z);
    this.stands = this.pitches.flatMap((pitch) => {
      const ys = [[0, 0.5], [-4, 3], [4, 3], [-3, DEEP - 0.8], [3, DEEP - 0.8]].map(([u, w]) => placed(pitch, u!, w!)).map((q) => ground(q.x, q.z)).filter((y): y is number => y !== null && Number.isFinite(y));
      if (ys.length < 5) return [];
      const y = (Math.max(...ys) + ys.reduce((a, b) => a + b, 0) / ys.length) / 2;
      const grey = 0.86 + 0.14 * ((pitch.chance * 7.7) % 1);
      return [{ pitch, y, at: new THREE.Matrix4().makeRotationY(pitch.heading).setPosition(pitch.x, y, pitch.z), tint: new THREE.Color(grey, grey * (0.98 + 0.02 * pitch.chance), grey * (0.94 + 0.06 * pitch.chance)) }];
    });
    const m = new Shape();
    const [ox, oy, oz] = this.origin.toArray();
    const set = (x: number, z: number, turn: number, build: () => void): void => {
      const y = ground(x, z);
      if (y === null) return;
      const [s, c] = [Math.sin(turn), Math.cos(turn)];
      m.warp = ([u, h, w]) => [x + c * u + s * w - ox, y + h - oy, z - s * u + c * w - oz];
      build();
    };
    const halos: number[] = [];
    for (const [x, z] of this.lamps) set(x, z, 0, () => {
      buildLamp(m);
      halos.push(...m.warp([0, LAMP, 0]));
    });
    const { board, flags, kiosk, wash } = this.site;
    if (this.mine(board)) set(board[0], board[1], heading(board), () => buildBoard(m, this.n));
    flags.forEach((f, k) => this.mine(f) && set(f[0], f[1], 0.6, () => buildFlag(m, k)));
    if (this.mine(kiosk)) set(kiosk![0], kiosk![1], heading(kiosk!), () => buildKiosk(m));
    if (this.mine(wash)) set(wash![0], wash![1], heading(wash!), () => buildWash(m));
    if (m.triangles) this.wall.push(this.add(new THREE.Mesh(m.geometry(), this.paint.body), 'lamps and boards', 'both'));
    if (halos.length) this.wall.push(this.heads(halos), this.shine(this.lamps.map(([x, z]) => ({ x, z })), ground));
    setTrodden(this.id, this.stands.flatMap((s) => bareOf(s.pitch)));
    this.bare = [...this.stands];
    this.due = this.stands.map((s) => s.pitch);
    this.harden();
  }

  /** The next few lawns; all of a tile become one body when the last is there. */
  private lay(): void {
    const [ox, oy, oz] = this.origin.toArray();
    for (const s of this.bare.splice(0, AT_ONCE)) {
      this.turf.warp = ([u, y, w]) => {
        const q = placed(s.pitch, u, w);
        return [q.x - ox, y + s.y - oy, q.z - oz];
      };
      layTurf(this.turf, s.pitch, this.reach.get(s.pitch)!, (u, w) => {
        const q = placed(s.pitch, u, w);
        const y = this.world.groundAt(q.x, q.z);
        return y !== null && Number.isFinite(y) ? y - s.y : 0;
      });
    }
    if (this.bare.length) return;
    if (this.turf.triangles) this.wall.push(this.add(new THREE.Mesh(this.turf.geometry(), this.grass), 'lawns', 'receive'));
    this.turf = new Shape();
  }

  /** The next few walls: a whole site in one picture would stop it. */
  private harden(): void {
    const some = this.due.splice(0, AT_ONCE);
    const boxes = some.flatMap((p) => solidsOf(p, this.stands.find((s) => s.pitch === p)!.y));
    if (this.solid === 0) boxes.push(...this.fixed());
    this.physics.addObstacles(`${this.id} ${this.solid++}`, boxes);
  }
  private fixed(): BoxCollision[] {
    const { board, kiosk, wash, flags } = this.site;
    const box = (s: readonly number[], turn: number, hx: number, hz: number, high: number): BoxCollision[] => {
      const y = this.world.groundAt(s[0]!, s[1]!);
      return y === null ? [] : [{ x: s[0]!, z: s[1]!, y0: y - 0.4, y1: y + high, hx, hz, rotation: turn }];
    };
    return [
      ...this.lamps.flatMap((l) => box(l, 0, 0.08, 0.08, 3.4)), ...flags.filter(this.mine).flatMap((f) => box(f, 0, 0.08, 0.08, 7)), ...(this.mine(board) ? box(board, heading(board), 1.85, 0.12, 2.8) : []),
      ...(this.mine(kiosk) ? box(kiosk!, heading(kiosk!), KIOSK.hx, KIOSK.hz, KIOSK.high) : []), ...(this.mine(wash) ? box(wash!, heading(wash!), WASH.hx, WASH.hz, WASH.high) : []),
    ];
  }

  private lower(): void {
    this.strike(this.wall);
    for (let k = 0; k < this.solid; k++) this.physics.addObstacles(`${this.id} ${k}`, []);
    this.solid = 0;
    this.due = [];
    this.bare = [];
    this.turf = new Shape();
    this.stands = [];
    setTrodden(this.id, []);
  }

  dark(on: boolean): void {
    for (const l of this.lights) l.visible = on;
  }
}
const tileOf = (x: number, z: number): string => `${Math.floor(x / SIZE)}_${Math.floor(z / SIZE)}`;

interface Place {
  site: Site;
  x: number;
  z: number;
  /** From the middle to the farthest pitch. */
  reach: number;
  quarters: Quarter[];
  lot: Lot | null;
  smoke: readonly Smoke[];
  share: number;
  month: number;
  due: number;
  /** Somebody was at the kiosk when the people were set out. */
  kiosk: boolean;
}

export class Campers {
  readonly places: readonly Place[];
  private readonly homes: Set4[];
  private readonly gardens: Set4[];
  private readonly group = new THREE.Group();
  private crowds: Crowds | null = null;
  private strollers: Strollers | null = null;
  private readonly smoke = new Puffs(48, new THREE.Color(0.8, 0.82, 0.86));
  private puff = 0;
  private eye = { x: Infinity, z: 0 };
  private month = 0;
  private dirty = true;
  private fine = FINE;
  private readonly grass: THREE.MeshStandardMaterial;

  /** `now`: when it is and whether it rains. */
  constructor(scene: THREE.Scene, private world: World, physics: Physics, figures: FigureLibrary, private now: () => Now) {
    this.group.name = 'campers';
    scene.add(this.group, this.smoke.mesh);
    const body = bankMaterial(world.night);
    this.grass = groundMaterial(world.night);
    const paint: Paints = { body, light: lampLightMaterial(world.night), halo: (like) => like };
    this.places = SITES.map((site, n) => {
      const [xs, zs] = [site.pitches.map((p) => p.x), site.pitches.map((p) => p.z)];
      const [x, z] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
      const spots = [...site.pitches.map((p) => [p.x, p.z] as const), ...site.lamps, site.board, ...site.flags, ...[site.kiosk, site.wash].filter((s) => s !== null)];
      const tiles = [...new Set(spots.map((s) => tileOf(s[0], s[1])))];
      const quarters = tiles.map((t) => new Quarter(site, n, t, world, physics, paint, this.grass));
      for (const q of quarters) scene.add(q.group);
      return { site, x, z, reach: Math.max(...site.pitches.map((p) => Math.hypot(p.x - x, p.z - z))) + 10, quarters, lot: null, smoke: [], share: -1, month: 0, due: 0, kiosk: false };
    });
    // one body, as many copies as there are pitches of its kind on both sites
    const set = (name: string, room: number, near: (open: boolean) => THREE.BufferGeometry, far: (open: boolean) => THREE.BufferGeometry, small: boolean): Set4 => [near(true), near(false), far(true), far(false)].map((g, k) => {
      const mesh = new THREE.InstancedMesh(g, body, Math.max(1, room));
      mesh.name = `campers ${name} ${['open', 'shut', 'far', 'far shut'][k]}`;
      mesh.userData.shadow = small && k > 1 ? 'receive' : 'both';
      if (small && k < 2) mesh.layers.set(LAYER_DETAIL);
      mesh.matrixAutoUpdate = false;
      // both lists are there from the start: with a list of colours added later the shader would be another one
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.count = 0;
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    }) as unknown as Set4;
    const all = SITES.flatMap((s) => s.pitches);
    this.homes = Array.from({ length: HOMES }, (_, n) => set(`home ${n}`, all.filter((p) => p.home === n).length, (open) => made((m) => buildHome(m, n, open)), (open) => made((m) => buildFar(m, n, open)), false));
    this.gardens = Array.from({ length: GARDENS }, (_, n) => set(`garden ${n}`, all.filter((p) => p.garden === n).length, (open) => made((m) => buildGarden(m, n, open)), (open) => made((m) => buildGardenFar(m, n, open)), true));
    // the shader of the copies is drawn once while the game loads
    const first = new THREE.InstancedMesh(made((m) => buildFar(m, 0)), body, 1);
    first.setMatrixAt(0, new THREE.Matrix4().setPosition(0, -500, 0));
    first.setColorAt(0, new THREE.Color(1, 1, 1));
    first.name = 'campers shader';
    first.userData.shadow = 'none';
    const flat = new THREE.Mesh(first.geometry, this.grass);
    flat.name = 'campers ground shader';
    flat.position.y = -500;
    flat.userData.shadow = 'none';
    scene.add(warmUp(first), warmUp(flat));
    void Crowds.make(figures, CROWD).then((crowds) => {
      this.crowds = crowds;
      const ground = (x: number, z: number): number | null => world.standAt(x, z);
      this.strollers = new Strollers(crowds, SITES.flatMap((s) => ways(s)), KINDS, ground, ['summer', 'own', 'sunhat']);
      scene.add(crowds.warm(), this.strollers.root);
    }).catch((e: unknown) => console.warn('campers: nobody comes,', e));
  }

  /** Once per picture. `detail` = how far the fine bodies reach, against the usual. */
  update(dt: number, camera: THREE.PerspectiveCamera, detail = 1): void {
    const eye = camera.position;
    const now = this.now();
    const dark = this.world.night.value > 0;
    let some = false;
    for (const p of this.places) {
      const away = Math.hypot(eye.x - p.x, eye.z - p.z) - p.reach;
      for (const q of p.quarters) {
        if (q.follow(away < SHOWN)) this.dirty = true;
        if (q.here) (some = true), q.dark(dark);
      }
      this.visit(p, dt, away, now);
    }
    this.group.visible = some;
    // the lawns fade in winter as those of the town do
    this.grass.color.setRGB(1 + 0.12 * lawn.value, 1 - 0.14 * lawn.value, 1 - 0.06 * lawn.value);
    if (some) {
      const fine = FINE * Math.min(4, Math.max(0.6, detail));
      if (this.dirty || now.month !== this.month || fine !== this.fine || Math.hypot(eye.x - this.eye.x, eye.z - this.eye.z) > STEP) {
        this.month = now.month;
        this.fine = fine;
        this.eye = { x: eye.x, z: eye.z };
        this.set(now.month);
      }
      this.air(dt, eye);
    }
    this.dirty = false;
    if (some || this.places.some((p) => p.lot)) {
      this.strollers?.update(dt, outside(now), eye);
      this.crowds?.update(dt, camera);
    } else if (this.strollers) this.strollers.root.visible = false;
    if (some || this.smoke.mesh.visible) this.smoke.update(dt);
  }

  /** Writes down which copy stands where: fine near the eye, plain beyond. */
  private set(month: number): void {
    const count = new Map<THREE.InstancedMesh, number>();
    const put = (mesh: THREE.InstancedMesh, s: Stand): void => {
      const i = count.get(mesh) ?? 0;
      if (i >= mesh.instanceMatrix.count) return;
      mesh.setMatrixAt(i, s.at);
      mesh.setColorAt(i, s.tint);
      count.set(mesh, i + 1);
    };
    for (const p of this.places) for (const q of p.quarters) for (const s of q.stands) {
      const c = placed(s.pitch, 0, DEEP / 2);
      const k = (Math.hypot(c.x - this.eye.x, c.z - this.eye.z) < this.fine ? 0 : 2) + (isOpen(s.pitch, month) ? 0 : 1);
      put(this.homes[s.pitch.home]![k]!, s), put(this.gardens[s.pitch.garden]![k]!, s);
    }
    for (const mesh of [...this.homes, ...this.gardens].flat()) {
      const n = count.get(mesh) ?? 0;
      mesh.visible = n > 0;
      mesh.count = n;
      if (!n) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  /** Who is out: set out anew when the hour has changed enough, at most every half minute; at once when one comes. */
  private visit(p: Place, dt: number, away: number, now: Now): void {
    p.due -= dt;
    const near = away < PEOPLE && p.quarters.some((q) => q.here);
    if (!near || !this.crowds) {
      if (p.lot && away > PEOPLE + 40) p.lot.drop(), (p.lot = null), (p.smoke = []), (p.share = -1);
      return;
    }
    const share = outside(now);
    const kiosk = kioskOpen(now);
    const jumped = p.share < 0 || p.month !== now.month || this.dirty || Math.abs(share - p.share) > 0.25;
    if (!jumped && (p.due > 0 || (Math.abs(share - p.share) < 0.06 && kiosk === p.kiosk))) return;
    p.lot?.drop();
    p.lot = null;
    const heights = new Map(p.quarters.flatMap((q) => q.stands.map((s) => [s.pitch, s.y] as const)));
    const { people, smoke } = campers(p.site.pitches, now, (q) => heights.get(q) ?? null);
    if (kiosk && p.site.kiosk) people.push(...this.atKiosk(p.site.kiosk, now));
    Object.assign(p, { share, month: now.month, due: 30, kiosk, smoke });
    if (!people.length) return;
    p.lot = this.crowds.lot(`campers ${p.site.id}`, people);
    this.group.parent!.add(p.lot.root);
  }

  /** Behind the hatch, and one or two before it. */
  private atKiosk(k: Spot, now: Now): Reveller[] {
    const at = { x: k[0], z: k[1], heading: heading(k) };
    const y = this.world.groundAt(k[0], k[1]);
    if (y === null) return [];
    const who = (u: number, w: number, face: number, more: Pick<Reveller, 'kind' | 'costume' | 'move' | 'chance'>): Reveller => ({ ...placed(at, u, w), y, heading: at.heading + face, size: 1, ...more });
    return [
      who(-0.2, -0.35, 0, { kind: 'woman_cardigan', costume: 'seller', move: 'listens', chance: 0.3 }),
      ...(now.rain ? [] : [who(0.2, -2, Math.PI, { kind: 'man_senior', costume: 'summer', move: 'talks', chance: 0.6 }), who(-0.7, -2.5, Math.PI + 0.3, { kind: 'woman_pink', costume: 'sunhat', move: 'idle', chance: 0.1 })]),
    ];
  }

  private air(dt: number, eye: { x: number; z: number }): void {
    if ((this.puff -= dt) > 0) return;
    this.puff = 0.45;
    const away = (s: Smoke): number => Math.hypot(s.x - eye.x, s.z - eye.z);
    const lit = this.places.flatMap((p) => p.smoke.filter((s) => away(s) < SMOKES)).sort((a, b) => away(a) - away(b)).slice(0, 6);
    for (const s of lit) this.smoke.add(s, [0.18 + Math.random() * 0.12, 0.5, 0.1], 3.2, 0.14, 0.95, 0.5);
  }

  state(): Record<string, unknown> {
    return {
      places: this.places.map((p) => ({ id: p.site.id, stands: p.quarters.reduce((n, q) => n + q.stands.length, 0), people: p.lot?.list.length ?? 0, grills: p.smoke.length, share: p.share, quarters: p.quarters.map((q) => ({ tile: q.tile, here: q.here })) })),
      drawn: [...this.homes, ...this.gardens].flat().filter((m) => m.visible).map((m) => ({ name: m.name, count: m.count, triangles: (m.geometry.getAttribute('position').count / 3) * m.count })),
    };
  }
}

/** The lanes one can walk up and down, the longest of a site, without double points. */
export function ways(s: Site): { line: [number, number][]; half: number; people: number }[] {
  const list = s.ways.map((w) => w.filter((p, i) => i === 0 || Math.hypot(p[0] - w[i - 1]![0], p[1] - w[i - 1]![1]) > 0.5).map((p): [number, number] => [p[0], p[1]])).filter((w) => w.length > 1);
  const long = (w: [number, number][]): number => w.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - w[i - 1]![0], p[1] - w[i - 1]![1]) : 0), 0);
  const best = list.sort((a, b) => long(b) - long(a)).slice(0, 4);
  return best.map((line) => ({ line, half: 0.75, people: Math.round(s.strollers / best.length) }));
}

/** Before the world is loaded: no bush of the map stands in a caravan. */
export const clearPitches = (): void => cleared().forEach((c) => clearStrip(c.line, c.half));
