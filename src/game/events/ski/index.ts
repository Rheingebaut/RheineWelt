// A ski race in the middle of the town (switch `skiRace`): a loop of lorried-in snow with barriers, arches, stands, a crowd and a range for
// biathlon. It is built piece by piece when the player comes near and thrown away when he leaves. Where it lies: content/ski/ of the region.
import { streetOf } from '../../../world/lids';
import * as THREE from 'three';
import RACE from '@region/content/ski/race.json';
import type { BoxCollision } from '../../../core/types';
import { standing } from '../../../people/street';
import { G_BUILDING, G_GROUND } from '../../../player/physics';
import { closeToWalkers } from '../../../world/clearings';
import { LAYER_DETAIL } from '../../../world/look';
import { prompt } from '../../../core/actions';
import { longDay } from '../../calendar/dates';
import type { EventPart, EventRun } from '../../calendar';
import type { Action, EventContext } from '..';
import { ArrivalCard } from '../arrival';
import { SkiCrowd } from './crowd';
import { bar, discsOf, work, type Work } from './build';
import { PICTURE, skiMaterial } from './look';
import { SkiPlan, ahead, closedGround, ownGround } from './plan';
import { VENUES, type SkiVenue, type VenueName } from './venues';
import { MINE, SkiRun, beside, type Heights, type Result } from './race';
import { DISC, clockOf, type Length, type RivalDef } from './rules';
import { RacerBodies } from './body';
import { SkierMesh, type SkierState } from './skier';
import { suitMaterial, type Suit } from './suits';
import { Shape, rgb } from '../../../world/market/shape';

/** Metres from his place at the start where E works. */
const REACH = 5;
/** Metres from there within which he is told what this is. */
const GREETS = 45;
const LENGTHS = RACE.lengths as unknown as Length[];
const RIVALS = RACE.rivals as unknown as RivalDef[];
const BOUTS = { prone: 'liegend', standing: 'stehend' } as const;
/** Metres from the track at which it comes and goes. */
const COMES = 380;
const GOES = 480;
const MOST = 8;
/** Who warms up together: metres behind the first, metres right of the middle. */
const BUNCH = [[0, -0.5], [2.3, 0.75], [3.1, -1.75], [5.4, -0.35], [7, 1.25], [8.2, -1.5], [10.6, 0.3], [13.4, -0.9]] as const;
const NUMBERS = [7, 12, 3, 21, 15, 8, 4, 18] as const;
/** What the racers wear: the rivals in their order, the player last. */
const SUITS: readonly Suit[] = [...RIVALS.map((r) => r.colours), MINE].map((colours, i) => ({ colours: colours as Suit['colours'], number: NUMBERS[i]! }));
/** Each at another moment of his stroke, for a picture. */
const MOMENTS = [0.17, 0.68, 0.36, 0.92, 0.06, 0.56, 0.8, 0.3] as const;

interface Standing {
  root: THREE.Group;
  work: Work;
  todo: number;
  origin: { x: number; y: number; z: number };
}

/** What all courses share, for only one of them stands at a time: the picture, the skiers and the crowd. */
class Kit {
  readonly texts = [...new Set(Object.values(VENUES).flatMap((v) => [...v.banners, ...v.arches.map((a) => a.text)]))];
  readonly material: THREE.Material;
  readonly field: SkierMesh;
  readonly crowd: SkiCrowd;
  readonly bodies: RacerBodies;
  private static made = new WeakMap<THREE.Scene, Kit>();

  static of(c: EventContext): Kit {
    const kit = Kit.made.get(c.scene) ?? new Kit(c);
    Kit.made.set(c.scene, kit);
    return kit;
  }

  private constructor(c: EventContext) {
    this.material = skiMaterial(c.world.night, this.texts, 8);
    this.field = new SkierMesh(this.material, MOST, PICTURE.white, PICTURE.bib);
    this.crowd = new SkiCrowd(c.models.figures, c.scene);
    this.bodies = new RacerBodies(c.models.figures, suitMaterial(c.world.night, SUITS), c.world.night, MOST);
    void this.bodies.load(false);
  }
}

export class SkiRace implements EventPart {
  private venue: SkiVenue;
  private plan: SkiPlan;
  private texts: string[];
  private material: THREE.Material;
  private field: SkierMesh;
  private here: Standing | null = null;
  private run: EventRun | null = null;
  private time = 0;
  private go: SkiRun | null = null;
  private discs: Discs;
  private crowd: SkiCrowd;
  private bodies: RacerBodies;
  private card = new ArrivalCard();
  /** The run he has been greeted at. */
  private greeted: EventRun | null = null;
  private since = 0;
  /** Outside its day a board stands at the start. */
  private board: THREE.Mesh | null = null;

  private reopen: (() => void)[] = [];
  /** Steps until the solids of what made room are gone. */
  private settles = 0;

  constructor(private c: EventContext, name: VenueName) {
    this.venue = VENUES[name];
    this.plan = new SkiPlan(this.venue);
    ({ texts: this.texts, material: this.material, field: this.field, crowd: this.crowd, bodies: this.bodies } = Kit.of(c));
    this.discs = new Discs(this.material, this.plan);
    c.actions.push((key) => this.action(key));
    // the calendar has a mark while the day is near; the start can be found all year
    c.marks.push(() => {
      const id = `event-${this.venue.event}`;
      return c.calendar()?.marks().some((m) => m.id === id) ? [] : [{ id, kind: 'event', name: this.venue.title, x: this.stand.x, z: this.stand.z }];
    });
  }

  begin(run: EventRun): void {
    this.run = run;
    this.reopenGround();
    // whoever of the town is on the course is gone at once: not before the player's eyes, also when the clock has brought the day
    const me = this.c.camera.position;
    if (this.plan.loop.near(me.x, me.z).off < COMES) this.c.events.emit('screen.dip', {});
    this.reopen = closedGround(this.plan).map(({ line, half }) => closeToWalkers(line, half));
    // benches, lamps and bicycles of the river bank make room; only then is there a place for people and tents (`update`)
    this.c.keepOff(this.venue.event, ownGround(this.plan), { things: true });
    this.reopen.push(() => this.c.keepOff(this.venue.event, null));
    this.settles = 4;
  }

  update(dt: number): void {
    const me = this.c.camera.position;
    const { off } = this.plan.loop.near(me.x, me.z);
    if (this.here && off > GOES) this.strike();
    if (this.settles > 0) this.settles--;
    else if (!this.here && off < COMES && this.ground()) this.here = this.raise();
    const { here } = this;
    if (!here) return;
    // one piece a picture
    const step = here.work.steps[here.todo];
    if (step) {
      here.todo++;
      const mesh = new THREE.Mesh(step.make(), this.material);
      mesh.name = step.name;
      mesh.userData.shadow = 'both';
      mesh.layers.set(LAYER_DETAIL);
      here.root.add(mesh);
      mesh.updateMatrixWorld(true);
    }
    this.time += dt;
    this.since += dt;
    if (here.todo >= here.work.steps.length) this.crowd.stand(here.work.people, this.floorAt, here.origin.y);
    this.crowd.cheer(dt, this.go?.where ?? null);
    this.greet(dt);
    this.go?.update(dt);
    this.field.draw(this.go?.skiers() ?? this.warmingUp(here.work), here.origin, this.bodies.ready ? this.bodies : null);
  }

  /** The crowd is chosen for the place the picture is taken from. */
  draw(): void {
    if (!this.here) return;
    this.crowd.draw(this.since, this.c.camera as THREE.PerspectiveCamera);
    this.since = 0;
  }

  /** Once a day, when he comes to the start: what this is and what to press. */
  private greet(dt: number): void {
    const { run, card } = this;
    card.update(dt);
    if (!run || this.greeted === run || this.go || run.phase === 'after') return;
    const me = this.c.player.getPosition();
    if (Math.hypot(me.x - this.stand.x, me.z - this.stand.z) > GREETS) return;
    this.greeted = run;
    const { title, text, hours } = run.event;
    card.show({ title, when: `${longDay(run.day)}, ab ${hours[0]} Uhr`, text, keys: [`${prompt('interact')} – am Startbogen: Startnummer holen`, 'A / D – im Takt abstoßen', `${prompt('fire')} – schießen`] });
  }

  /** The people of the town may walk here again. */
  private reopenGround(): void {
    for (const open of this.reopen) open();
    this.reopen = [];
  }

  end(): void {
    this.reopenGround();
    this.card.remove();
    this.go?.finish(null);
    this.strike();
    this.run = null;
  }

  /** Dressed for a large picture: small things lie about and people are finer. Off while playing. */
  private photo = false;
  dress(on: boolean): void {
    if (on === this.photo) return;
    this.photo = on;
    void this.bodies.load(on);
    if (!this.go) this.strike(); // built anew at once
  }
  /** Where the leading one of those who warm up is, metres after the start, for a picture; null = they go on. */
  pack: number | null = null;
  /** Metres behind the leading one and to the right of the middle, for each of them; a picture may place them otherwise. */
  bunch: readonly (readonly [number, number])[] = BUNCH;

  /** What there is to see, for tests. */
  state(): { stands: boolean; ready: boolean; people: number; crowd: unknown; card: boolean; track: number; phase: string | null; stage: string | null; run: SkiRun | null } {
    const { here } = this;
    return { stands: !!here, ready: !!here && here.todo >= here.work.steps.length && (!this.photo || this.bodies.fine), people: here?.work.people.length ?? 0, crowd: this.crowd.weight(), card: this.card.open, track: this.plan.loop.length, phase: this.run?.phase ?? null, stage: this.go?.race.me.stage ?? null, run: this.go };
  }

  private get stand(): { x: number; z: number; heading: number } {
    return beside(this.plan);
  }

  /** Outside its day a board on two skis shows where the start is. Called for every picture through the marks of E. */
  private sign(near: boolean): void {
    const want = near && !this.here;
    if (want && !this.board) {
      const { heading } = this.stand;
      const { x, z } = this.plan.loop.at(this.plan.start + 1.8, this.plan.place.width / 2 + 2.2);
      const y = this.c.world.isLoaded(x, z) ? this.floorAt(x, z) : null;
      if (y === null) return;
      const o = new Shape(PICTURE.white);
      for (const k of [-0.62, 0.62]) bar(o, [k, 0, 0], [k * 0.94, 2.15, 0], 0.035, 0.03, rgb(k < 0 ? 0xc4171f : 0x1c4f96));
      const face = PICTURE.banner(this.texts.indexOf(this.venue.banners[0]!));
      o.quad([-0.75, 1.2, 0.045], [0.75, 1.2, 0.045], [0.75, 1.7, 0.045], [-0.75, 1.7, 0.045], [1, 1, 1], 0, face);
      o.quad([0.75, 1.2, -0.045], [-0.75, 1.2, -0.045], [-0.75, 1.7, -0.045], [0.75, 1.7, -0.045], [1, 1, 1], 0, face);
      this.board = new THREE.Mesh(o.geometry(), this.material);
      this.board.position.set(x, y, z);
      this.board.rotation.y = heading;
      this.board.userData.shadow = 'both';
      this.board.layers.set(LAYER_DETAIL);
      this.c.scene.add(this.board);
    } else if (!want && this.board) {
      this.board.removeFromParent();
      this.board.geometry.dispose();
      this.board = null;
    }
  }

  // ---------------------------------------------------------------- the start
  private action(key: string): Action | null {
    const me = this.c.player.getPosition();
    const far = Math.hypot(me.x - this.stand.x, me.z - this.stand.z);
    this.sign(far < 120);
    if (this.go || far > REACH || this.c.player.mode === 'car') return null;
    if (!this.run) return { hint: `${key} – ${this.venue.title}`, run: () => void this.c.calendar()?.offer(this.venue.event) };
    if (!this.here || this.here.todo < this.here.work.steps.length) return null;
    return { hint: `${key} – Startnummer holen`, run: () => this.choose() };
  }

  private choose(): void {
    const { c } = this;
    this.card.hide();
    const why = c.bound();
    c.openList({
      id: 'ski-race', title: this.venue.title, verb: 'starten', back: 'nur zugucken',
      note: this.venue.intro,
      rows: () => LENGTHS.map((l) => ({
        id: `ski-${l.id}`, label: l.name, detail: `${l.laps} Runden, ${((l.laps * this.plan.loop.length) / 1000).toFixed(1).replace('.', ',')} km, ${l.bouts.map((b) => BOUTS[b]).join(', ')}`,
        enabled: !why, ...(why && { reason: why }),
        run: () => {
          c.closeList();
          this.start(l);
        },
      })),
    });
  }

  /** Also for tests: begins at once. */
  start(length: Length = LENGTHS[0]!): boolean {
    const { here } = this;
    if (!here || this.go) return false;
    const { top } = here.work;
    const n = this.plan.loop.length;
    const heights: Heights = { top: (s) => heightAt(top, s, n), climb: (s) => (heightAt(top, s + 1, n) - heightAt(top, s - 1, n)) / 2 };
    this.c.events.emit('screen.dip', {});
    this.go = new SkiRun(this.c, this.plan, here.work, heights, 'Biathlon', length, RIVALS, SUITS, (lane, disc, prone) => this.discs.turn(lane, disc, prone), (r) => {
      this.go = null;
      if (r) this.result(r);
    });
    return true;
  }

  private result(r: Result): void {
    const { c } = this;
    const first = r.table[0]!.time;
    c.openList({
      id: 'ski-result', title: r.place === 1 ? 'Gewonnen!' : `Platz ${r.place} von ${r.table.length}`, verb: 'noch mal', back: 'fertig',
      // the menu takes the first line as text, numbers the others and marks the one that begins with "du"
      note: [
        `${r.length.name} · ${this.venue.title}`,
        ...r.table.map((t, i) => `${i + 1}. ${t.me ? 'du' : `${t.name} (${t.team})`}  ${i ? `+${clockOf(t.time - first)}` : clockOf(t.time)}  Fehler ${t.misses.join('+') || '0'}`),
      ].join('\n'),
      rows: () => [{
        id: 'ski-again', label: `${r.length.name} noch mal`, detail: '', enabled: true,
        run: () => {
          c.closeList();
          this.start(r.length);
        },
      }],
    });
  }

  /** The ground is loaded under all of the track. */
  private ground(): boolean {
    const { loop } = this.plan;
    for (let s = 0; s < loop.length; s += 40) {
      const p = loop.at(s);
      if (!this.c.world.isLoaded(p.x, p.z) || streetOf(this.c.world)(p.x, p.z) === null) return false;
    }
    // where it runs over the lid of a tunnel, that lid must be there first
    for (let s = 0; s < loop.length; s += 10) {
      const p = loop.at(s);
      if (this.sunk(streetOf(this.c.world)(p.x, p.z)!) && !this.c.world.isSolid(p.x, p.z)) return false;
    }
    return true;
  }

  /** How high the course lies: the middle one of the heights along it. */
  private get level(): number {
    if (this.usual === null) {
      const { loop } = this.plan;
      const all: number[] = [];
      for (let s = 0; s < loop.length; s += 5) {
        const p = loop.at(s);
        const y = streetOf(this.c.world)(p.x, p.z);
        if (y !== null) all.push(y);
      }
      if (!all.length) return 0;
      this.usual = all.sort((a, b) => a - b)[all.length >> 1]!;
    }
    return this.usual;
  }
  private usual: number | null = null;
  private sunk = (y: number): boolean => y < this.level - 3;

  /**
   * What one stands on. The ground of the map goes down into the trench of a road tunnel, and its lid is a solid like a
   * bridge: there the physics says how high it is.
   */
  private readonly floorAt = (x: number, z: number): number | null => {
    const y = streetOf(this.c.world)(x, z);
    if (y === null || !this.sunk(y)) return y;
    const from = this.level + 2.5;
    const down = this.c.player.physics.castRay(x, from, z, 0, -1, 0, 5.5, G_GROUND | G_BUILDING);
    return down === null ? y : from - down;
  };

  private raise(): Standing {
    const { player, scene } = this.c;
    const { physics } = player;
    const m = this.plan.loop.at(0);
    const origin = { x: m.x, y: this.floorAt(m.x, m.z) ?? 0, z: m.z };
    const room = standing(physics);
    const root = new THREE.Group();
    root.name = 'ski race';
    root.position.set(origin.x, origin.y, origin.z);
    const w = work({
      plan: this.plan, origin, ground: this.floorAt,
      free: (x, z) => {
        const y = this.floorAt(x, z);
        if (y === null || !room(x, z, y)) return false;
        // nobody watches from the foot of a wall beside the track
        const { s } = this.plan.loop.near(x, z);
        const q = this.plan.loop.at(s);
        return Math.abs((this.floorAt(q.x, q.z) ?? y) - y) < 1.2;
      },
      banner: (t) => this.texts.indexOf(t),
    }, this.photo);
    this.crowd.detail = this.photo ? 4 : 1;
    root.add(this.field.mesh, this.bodies.root, this.discs.mesh);
    this.discs.set(origin, w.floor);
    this.discs.mesh.layers.set(LAYER_DETAIL);
    this.field.mesh.layers.set(LAYER_DETAIL);
    this.bodies.layer = LAYER_DETAIL;
    scene.add(root);
    root.updateMatrixWorld(true);
    physics.addObstacles('ski race', this.solids());
    return { root, work: w, todo: 0, origin };
  }

  /** The barriers and the wall of the range. */
  private solids(): BoxCollision[] {
    const { loop, place } = this.plan;
    const out: BoxCollision[] = [];
    const LONG = 5;
    for (let s = 0; s + 1 < loop.length; s += LONG) for (const side of [-1, 1]) {
      if (side < 0 && (this.plan.atRange(s + LONG / 2) || Math.abs(ahead(this.plan.gate - 7, s + LONG / 2, loop.length) - 7) < 7)) continue;
      const p = loop.at(s + LONG / 2, side * (place.width / 2 + 0.7));
      const y = this.floorAt(p.x, p.z);
      if (y !== null) out.push({ x: p.x, z: p.z, y0: y - 0.5, y1: y + 1.1, hx: 0.06, hz: LONG / 2, rotation: Math.atan2(-p.dx, -p.dz) });
    }
    const { wall, lanes } = place.range;
    const [z0, z1] = [Math.min(...lanes) - 2, Math.max(...lanes) + 2];
    const y = this.floorAt(wall, (z0 + z1) / 2) ?? 0;
    out.push({ x: wall, z: (z0 + z1) / 2, y0: y - 0.5, y1: y + 3.6, hx: 0.3, hz: (z1 - z0) / 2, rotation: 0 });
    return out;
  }

  private strike(): void {
    if (!this.here) return;
    this.crowd.leave();
    const { root } = this.here;
    root.remove(this.field.mesh, this.bodies.root, this.discs.mesh); // stays for the next time, like the material
    root.removeFromParent();
    root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.c.player.physics.addObstacles('ski race', []);
    this.here = null;
  }

  /** Before the player's own race a few skiers do their laps. */
  private warmingUp({ top }: Work): SkierState[] {
    const { loop } = this.plan;
    return this.bunch.map(([behind, right], i): SkierState => {
      const { colours, number } = SUITS[i % SUITS.length]!;
      // a bunch, close together, and one who has lost touch
      const s = this.plan.start + (this.pack ?? 20 + this.time * 6.4) - behind;
      const p = loop.at(s, right);
      const [y, y1] = [heightAt(top, s, loop.length), heightAt(top, s + 1, loop.length)];
      return { x: p.x, y, z: p.z, heading: Math.atan2(-p.dx, -p.dz), pitch: Math.atan(y1 - y), technique: y1 - y < -0.03 ? 'tuck' : i % 4 === 3 ? 'pole' : 'skate', phase: this.pack === null ? (this.time * (0.62 + i * 0.013) + i * 0.37) % 1 : MOMENTS[i]!, effort: 1, colours, number, suit: i % SUITS.length };
    });
  }
}

export function heightAt(top: Float32Array, s: number, length: number): number {
  const f = (((s % length) + length) % length) / (length / top.length);
  const i = Math.floor(f) % top.length;
  return top[i]! + (top[(i + 1) % top.length]! - top[i]!) * (f - Math.floor(f));
}

/** All discs of the range in one mesh: black, and white once they have fallen. */
class Discs {
  readonly mesh: THREE.Mesh;
  private colour: THREE.BufferAttribute;
  private static SIDES = 14;

  constructor(material: THREE.Material, private plan: SkiPlan) {
    const g = new THREE.BufferGeometry();
    const n = plan.place.range.lanes.length * 5 * 2 * Discs.SIDES * 3;
    const [u, v] = [((PICTURE.white[0] + PICTURE.white[2]) / 2) * 65535, ((PICTURE.white[1] + PICTURE.white[3]) / 2) * 65535];
    const up = new Int8Array(n * 3);
    const uv = new Uint16Array(n * 2);
    for (let i = 0; i < n; i++) {
      up[i * 3] = 127;
      uv.set([u, v], i * 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
    g.setAttribute('color', (this.colour = new THREE.BufferAttribute(new Uint16Array(n * 3), 3, true)));
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Uint16Array(n), 1, true));
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'discs';
    this.mesh.frustumCulled = false;
    this.mesh.userData.shadow = 'none';
    for (let l = 0; l < plan.place.range.lanes.length; l++) this.turn(l, null, true);
  }

  /** They face the skiers (+x); each is a large ring and what counts lying, a little in front of it. */
  set(origin: { x: number; y: number; z: number }, floor: number): void {
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    let i = 0;
    for (let l = 0; l < this.plan.place.range.lanes.length; l++) for (const d of discsOf(this.plan, l)) for (const [r, out] of [[DISC.standing, 0], [DISC.prone, 0.004]] as const) for (let k = 0; k < Discs.SIDES; k++) {
      const at = (a: number): [number, number, number] => [d.x + out - origin.x, floor + d.up + Math.cos(a) * r - origin.y, d.z - Math.sin(a) * r - origin.z];
      const [a, b] = [(k / Discs.SIDES) * 2 * Math.PI, ((k + 1) / Discs.SIDES) * 2 * Math.PI];
      p.setXYZ(i++, d.x + out - origin.x, floor + d.up - origin.y, d.z - origin.z);
      // seen from the mats (+x), or the sight shows an empty frame
      p.setXYZ(i++, ...at(b));
      p.setXYZ(i++, ...at(a));
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }

  /** `disc`: from the left as he sees them, white now; null = all of the lane black again. */
  turn(lane: number, disc: number | null, prone: boolean): void {
    const each = 2 * Discs.SIDES * 3;
    for (let k = 0; k < 5; k++) {
      if (disc !== null && 4 - k !== disc) continue; // the discs are laid out along +z, he looks along −x: his left is +z
      const from = (lane * 5 + k) * each;
      for (let i = 0; i < each; i++) {
        const v = disc !== null ? 0.93 : i < each / 2 && prone ? 0.42 : 0.015;
        this.colour.setXYZ(from + i, v, v, v);
      }
    }
    this.colour.needsUpdate = true;
  }
}
