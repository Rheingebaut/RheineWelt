// The underground (switch `underground`): stations to walk into, and the tubes between them with their mouths. A station is built
// when the player comes near; it is only drawn for whom it can be seen: from below, or from the street near its stairs.
import * as THREE from 'three';
import { isOn } from '../../core/switches';
import type { Vec3 } from '../../core/types';
import type { Departure } from '../../traffic/rails/departures';
import type { Physics } from '../../player/physics';
import { clearStrip } from '../clearings';
import { Openings, type Outline } from '../openings';
import type { Solid } from '../stations/plan';
import { minuteOfDay } from '../light-clock';
import { setTrodden } from '../vegetation/trodden';
import type { World } from '../world';
import type { FigureLibrary } from '../../people/library';
import { spotsOf, Waiters } from './people';
import { buildChunk, buildDetail, buildLit } from './bore';
import { buildBoards, buildCollars, buildLifts, buildMouth, buildStation, buildSteps, linesOf } from './build';
import { undergroundMaterial } from './look';
import type { Lifts } from './lifts';
import { carvesOf } from './doors';
import { carStops, EDGE, floorsOf, headAt, liftBoxes, localOf, middle, PITS, places, STATIONS, wallsOf, worldOf, type Station } from './plan';
import { SIZES, standing } from './style';
import { chunks, cutOf, frames, solidOf, SQUARE, TUBES, type Chunk } from './tubes';

/** Metres at which a station comes and goes, and at which its stairs show it to somebody in the street. */
const COMES = 380;
const GOES = 450;
const SEEN = 90;
/** Squares of the tubes: how far they are drawn from below, and from before a mouth; how near they are solid. */
const DEEP = 420;
const MOUTH = 170;
const SOLID = 170;
/** So near one sees sleepers, cables and what is screwed to the walls. */
const FINE = 75;
/** So near a station has people, running escalators, boards that change: only one at a time. */
const LIVELY = 210;
/** Steps of an escalator that come by in a second. */
const STEPS = 1.6;
/** So far under the ground somebody is below. */
const BELOW = 1.5;

const pairs = (v: readonly number[]): [number, number][] => Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2]!, v[i * 2 + 1]!]);
const floorOf = (c: Chunk): Solid => solidOf(c.panels.filter((p) => p.part === 'floor').map((p) => p.p));

/** One name can have several stairs of its own. */
const idOf = (s: Station & { id?: string }): string => `under ${s.name}${s.id ? ` ${s.id}` : ''}`;

/** The middle line of an opening, the long way, and its width. */
function lineOf(h: readonly number[]): { a: [number, number]; b: [number, number]; w: number } {
  const p = pairs(h);
  const mid = (i: number, j: number): [number, number] => [(p[i]![0] + p[j]![0]) / 2, (p[i]![1] + p[j]![1]) / 2];
  const size = (i: number, j: number): number => Math.hypot(p[i]![0] - p[j]![0], p[i]![1] - p[j]![1]);
  return size(0, 1) > size(1, 2) ? { a: mid(0, 3), b: mid(1, 2), w: size(1, 2) } : { a: mid(0, 1), b: mid(3, 2), w: size(0, 1) };
}

/** Everything that is open in the ground for the underground, added to what is open already; and all its floors. */
export function dig(into: Openings | null): Openings {
  const o = into ?? new Openings([]);
  if (isOn('stairHeads')) o.pits = PITS;
  o.add([...places().flatMap((s) => s.holes.map(pairs)), ...TUBES.mouths.map((m) => pairs(cutOf(m)))] as Outline[], [...places().flatMap((s) => s.gone), ...TUBES.gone], carvesOf(), STATIONS.flatMap((s) => (s.clear ?? []).map(pairs)));
  // the map has a tree here and there where a stair goes down
  for (const h of places().flatMap((s) => s.holes)) {
    const { a, b, w } = lineOf(h);
    clearStrip([a, b], w / 2 + 0.4);
  }
  for (const s of places()) o.floors.add(floorsOf(s), idOf(s));
  for (const c of chunks().values()) o.floors.add(floorOf(c), `tube ${c.id}`);
  return o;
}

/** The street kit keeps off the stairs, their parapets and their signs. */
export const keepFree = (): { ax: number; az: number; bx: number; bz: number; r: number }[] => places().flatMap((s) => [
  ...s.holes.map((h) => {
    const { a, b, w } = lineOf(h);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ex, ez] = [((b[0] - a[0]) / l) * 2, ((b[1] - a[1]) / l) * 2];
    return { ax: a[0] - ex, az: a[1] - ez, bx: b[0] + ex, bz: b[1] + ez, r: w / 2 + 0.8 };
  }),
  // and off the way in at a door
  ...(s.ways ?? []).map(([t0, u0, , t1, u1]) => {
    const [a, b] = [worldOf(s, t0!, u0!), worldOf(s, t1!, u1!)];
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 5 };
  }),
  ...(s.marks ?? []).map(([t, u]) => {
    const { x, z } = worldOf(s, t, u);
    return { ax: x, az: z, bx: x, bz: z, r: 1.2 };
  }),
  ...s.lifts.filter((l) => l.street !== undefined).map((l) => {
    const { x, z } = worldOf(s, l.t, l.u);
    return { ax: x, az: z, bx: x, bz: z, r: 2.4 };
  }),
]);

interface Hall {
  id: string;
  s: Station;
  root: THREE.Group | null;
  /** All of it is on the graphics card: it may be shown. */
  sent: boolean;
  /** Doors and cars of its lifts; `moved`: not as they stand. */
  lifts: THREE.Mesh | null;
  moved: boolean;
  /** The boards with the next trains and the clocks: what they show. */
  boards: { mesh: THREE.Mesh; text: string } | null;
  /** Moving steps: where every corner is and how far it goes. */
  steps: { mesh: THREE.Mesh; at: Float32Array; moves: Float32Array } | null;
}
interface Piece {
  c: Chunk;
  mesh: THREE.Mesh | null;
  detail: THREE.Mesh | null;
  solid: boolean;
  /** The lit lamps of its signals, and which show red. */
  lit: { mesh: THREE.Mesh; red: string } | null;
}

export class Underground {
  readonly group = new THREE.Group();
  readonly halls: Hall[] = places().map((s) => ({ id: idOf(s), s, root: null, sent: false, lifts: null, moved: false, boards: null, steps: null }));
  private pieces: Piece[] = [...chunks().values()].map((c) => ({ c, mesh: null, detail: null, solid: false, lit: null }));
  private pictures = 0;
  /** The eye is below the ground. */
  below = false;
  private phase = 0;
  /** Who waits on the platforms; without figures nobody does. */
  private waiters: Waiters | null;
  /** The trains that come to a station (the traffic); without it the boards stay dark. */
  trains: ((station: string) => readonly Departure[]) | null = null;
  /** Set by whoever has the player (main.ts). */
  lifts: Lifts | null = null;
  private mouths = TUBES.mouths.map((m, i) => ({ id: `mouth ${i}`, m, mesh: null as THREE.Mesh | null }));

  constructor(scene: THREE.Scene, private world: World, private physics: Physics, private anisotropy = 4, figures: FigureLibrary | null = null) {
    this.group.name = 'underground';
    this.waiters = figures && new Waiters(this.group, figures, world.night);
    scene.add(this.group);
  }

  private mesh(g: THREE.BufferGeometry, x: number, z: number, shadow: string): THREE.Mesh {
    const it = new THREE.Mesh(g, undergroundMaterial(this.anisotropy));
    it.position.set(x, 0, z);
    it.userData.shadow = shadow;
    it.updateMatrixWorld(true);
    return it;
  }

  /** `red`: the places of the signals that show red. */
  update(eye: Vec3, red: () => ReadonlySet<string> | null = () => null, dt = 0): void {
    const ground = this.world.groundAt(eye.x, eye.z);
    const below = (this.below = ground !== null && eye.y < ground - BELOW);
    let built = false; // one thing per picture
    for (const h of this.halls) {
      const away = Math.hypot(eye.x - h.s.x, eye.z - h.s.z);
      if (h.root && away > GOES) this.close(h);
      else if (!h.root && !built && away < COMES && this.world.groundAt(h.s.x, h.s.z) !== null) {
        this.open(h, below || away < SEEN);
        built = true;
      }
      if (h.root) h.root.visible = h.sent && (below || h.s.holes.some((o) => Math.hypot(o[0]! - eye.x, o[1]! - eye.z) < SEEN));
    }
    const mouth = Math.min(...this.mouths.map(({ m }) => Math.hypot(m.x - eye.x, m.z - eye.z)));
    for (const o of this.mouths) {
      const away = Math.hypot(o.m.x - eye.x, o.m.z - eye.z);
      if (o.mesh && away > GOES) this.drop(o);
      else if (!o.mesh && !built && away < COMES) {
        o.mesh = this.mesh(buildMouth(o.m), o.m.x, o.m.z, 'both');
        this.group.add(o.mesh);
        this.physics.openTile(o.id);
        this.physics.addMesh(o.id, { ...solidOf(frames(o.m)), kind: 'building' });
        built = true;
      }
    }
    for (const p of this.pieces) {
      const away = Math.hypot(p.c.x - eye.x, p.c.z - eye.z) - SQUARE * 0.71;
      const wanted = below ? away < DEEP : mouth < MOUTH && away < MOUTH;
      if (!p.mesh && wanted && !built) {
        p.mesh = this.mesh(buildChunk(p.c), p.c.x, p.c.z, 'both');
        this.group.add(p.mesh);
        built = true;
      }
      if (p.mesh && !p.detail && !built && wanted && away < FINE) {
        p.detail = this.mesh(buildDetail(p.c), p.c.x, p.c.z, 'none');
        this.group.add(p.detail);
        built = true;
      }
      if (p.mesh) p.mesh.visible = wanted;
      if (p.detail) p.detail.visible = wanted && away < FINE;
      if (p.lit) p.lit.mesh.visible = wanted;
      if (p.mesh && away > GOES + 100) {
        this.group.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh = null;
        for (const m of [p.lit?.mesh, p.detail]) if (m) this.group.remove(m), m.geometry.dispose();
        p.lit = p.detail = null;
      }
      const solid = wanted && away < SOLID;
      if (solid !== p.solid && (solid || away > SOLID + 40 || !wanted)) this.harden(p, solid);
    }
    this.moveLifts();
    this.phase = (this.phase + dt * STEPS) % 1;
    // an upper hall may lie as high as the street beside it (the main station)
    const inHall = (s: Station): boolean => {
      const [t, u] = localOf(s, eye.x, eye.z);
      return eye.y < s.lid + 3 && s.foyers.some(([t0, t1, u0, u1]) => t > t0! && t < t1! && u > u0! && u < u1!);
    };
    const near = this.halls.find((h) => h.root && h.s.levels.length && Math.hypot(eye.x - h.s.x, eye.z - h.s.z) < LIVELY && (below || inHall(h.s))) ?? null;
    if (near) this.live(near, this.pictures % 30 === 0);
    this.waiters?.show(near?.s ?? null, spotsOf);
    if (this.pictures++ % 12 === 0 && this.pieces.some((p) => p.mesh?.visible && p.c.signals.length)) this.light(red());
  }

  /** The signals change over a few times a second. */
  private light(red: ReadonlySet<string> | null): void {
    for (const p of this.pieces) {
      if (!p.mesh?.visible || !p.c.signals.length) continue;
      const now = p.c.signals.map(({ at }) => (red?.has(`${at[0]} ${at[2]}`) ? 1 : 0)).join('');
      if (p.lit?.red === now) continue;
      const g = buildLit(p.c, red);
      if (p.lit) {
        p.lit.mesh.geometry.dispose();
        p.lit.mesh.geometry = g;
        p.lit.red = now;
      } else {
        p.lit = { mesh: this.mesh(g, p.c.x, p.c.z, 'none'), red: now };
        this.group.add(p.lit.mesh);
      }
    }
  }

  /** The escalators run; now and then the boards are read again. */
  private live(h: Hall, look: boolean): void {
    if (h.steps) {
      const { mesh, at, moves } = h.steps;
      const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < at.length; i++) p.array[i] = at[i]! + moves[i]! * this.phase;
      p.needsUpdate = true;
    }
    if (!look || !h.boards) return;
    const minute = Math.floor(minuteOfDay());
    const lines = linesOf(h.s, this.trains?.(h.s.name) ?? []);
    const text = `${minute} ${lines.flat().join('|')}`;
    if (text === h.boards.text) return;
    h.boards.text = text;
    h.boards.mesh.geometry.dispose();
    h.boards.mesh.geometry = buildBoards(h.s, lines, minute);
  }

  /** Doors and cars, only while one of them moves. */
  private moveLifts(): void {
    const now = this.lifts?.state() ?? null;
    for (const h of this.halls) {
      const mine = now && h.s.lifts.includes(now.lift) ? now : null;
      if (!h.lifts || (!mine && !h.moved)) continue;
      h.lifts.geometry.dispose();
      h.lifts.geometry = buildLifts(h.s, mine);
      h.moved = mine !== null;
    }
  }

  private harden(p: Piece, solid: boolean): void {
    const id = `tube ${p.c.id}`;
    if (solid) {
      this.physics.openTile(id);
      this.physics.addMesh(id, { ...floorOf(p.c), kind: 'kerb' });
      this.physics.addMesh(id, { ...solidOf(p.c.panels.filter((o) => o.part !== 'floor').map((o) => o.p)), kind: 'building' });
    } else this.physics.discard(this.physics.detachTile(id));
    p.solid = solid;
  }

  private drop(o: { id: string; mesh: THREE.Mesh | null }): void {
    this.group.remove(o.mesh!);
    o.mesh!.geometry.dispose();
    o.mesh = null;
    this.physics.discard(this.physics.detachTile(o.id));
  }

  /** `first`: somebody stands before it, its shapes go ahead of the others. Solid at once, seen when all of it is on the graphics card. */
  private open(h: Hall, first: boolean): void {
    const { s } = h;
    const root = new THREE.Group();
    root.name = h.id;
    const hall = this.mesh(buildStation(s), s.x, s.z, 'both');
    hall.rotation.y = Math.atan2(-s.dz, s.dx);
    root.add(hall);
    if (s.lifts.length) {
      h.lifts = this.mesh(buildLifts(s, null), s.x, s.z, 'both');
      h.lifts.rotation.y = hall.rotation.y;
      root.add(h.lifts);
    }
    const own = (g: THREE.BufferGeometry): THREE.Mesh => {
      const it = this.mesh(g, s.x, s.z, 'none');
      it.rotation.y = hall.rotation.y;
      root.add(it);
      return it;
    };
    if (s.levels.length) h.boards = { mesh: own(buildBoards(s, [], Math.floor(minuteOfDay()))), text: '' };
    const steps = buildSteps(s);
    h.steps = steps && { mesh: own(steps.geometry), at: Float32Array.from(steps.geometry.getAttribute('position').array), moves: steps.moves };
    const rings = buildCollars(s);
    if (rings) root.add(this.mesh(rings, s.x, s.z, 'none'));
    root.updateMatrixWorld(true);
    root.visible = false;
    this.group.add(root);
    const uploads = this.world.stream?.uploads;
    h.sent = !uploads;
    void uploads?.send([root], first).then(() => {
      if (h.root === root) h.sent = true;
    });
    this.physics.openTile(h.id);
    this.physics.addMesh(h.id, { ...floorsOf(s), kind: 'kerb' });
    this.physics.addMesh(h.id, { ...wallsOf(s), kind: 'building' });
    if (isOn('stairHeads')) this.physics.addBarriers(h.id, carStops(s), headAt(s));
    const rotation = Math.atan2(-s.dz, s.dx);
    // a column ends at its own ceiling: higher, it would stand unseen in the passage above
    this.physics.addObjects(h.id, [], [...liftBoxes(s), ...s.levels.flatMap((l) => l.platforms.flatMap((p) => standing(s, l, p).map(({ kind, t, u }) => ({ ...worldOf(s, t, u), y0: l.rail + 0.85, y1: Math.min(l.lid, l.rail + EDGE + SIZES[kind][2]), hx: SIZES[kind][0], hz: SIZES[kind][1], rotation }))))]);
    setTrodden(h.id, keepFree().map(({ ax, az, bx, bz, r }) => ({ x: (ax + bx) / 2, z: (az + bz) / 2, r: Math.hypot(bx - ax, bz - az) / 2 + r })));
    h.root = root;
  }

  private close(h: Hall): void {
    this.world.stream?.uploads?.forget(h.root!);
    h.sent = false;
    this.group.remove(h.root!);
    h.lifts = h.boards = h.steps = null;
    h.moved = false;
    h.root!.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    setTrodden(h.id, []);
    this.physics.discard(this.physics.detachTile(h.id));
    h.root = null;
  }

  /** For tests: what is built, and the stations' places. */
  state(): { waiting: number; boards: string[]; halls: string[]; entrances: number; tubes: number; shown: number; stations: { name: string; platform: Vec3 }[] } {
    return {
      waiting: this.waiters?.count ?? 0, boards: this.halls.flatMap((h) => (h.boards?.text ? [h.boards.text] : [])),
      halls: this.halls.filter((h) => h.root && h.s.levels.length).map((h) => h.s.name), entrances: this.halls.filter((h) => h.root && !h.s.levels.length).length, tubes: this.pieces.filter((p) => p.mesh).length, shown: this.pieces.filter((p) => p.mesh?.visible).length,
      stations: STATIONS.map((s) => ({ name: s.name, platform: { ...worldOf(s, s.levels[0]!.t[0]! + 6, middle(s.levels[0]!.platforms[0]!)), y: s.levels[0]!.rail + EDGE } })),
    };
  }
}
