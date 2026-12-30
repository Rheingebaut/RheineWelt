// The marksmen's fair before the palace (switch `fair`): fairground with the bird shoot, and the parade in which the king rides in
// an open coach through the quarter. Places and way are content of the region (content/feasts/fair.json).
import * as THREE from 'three';
import DEF from '@region/content/feasts/fair.json';
import MARCHES from '@region/content/feasts/marches.json';
import { worded } from '../../../avatar/words';
import { KEY_LABELS, prompt } from '../../../core/actions';
import { compassToHeading } from '../../../core/coords';
import type { PersonModel } from '../../../core/models';
import { G_BUILDING } from '../../../player/physics';
import { poseRider, type RiderPose } from '../../../vehicles/rider';
import { warmUp } from '../../../world/night/dark';
import type { EventPart, EventRun } from '../../calendar';
import { longDay } from '../../calendar/dates';
import { ArrivalCard } from '../arrival';
import type { Action, EventContext } from '../index';
import type { Crowds, Lot, Reveller } from '../shared/crowd';
import { Band } from './band';
import { wind } from './bird';
import { Coach, SEATS } from './coach';
import { feastCrowd } from './crowd';
import { COACH, guests, kerbs, parade, PARADE_BAND } from './fair-folk';
import { Bird, Carousel, pennants, pole, rifle, stall, tables, WindFlag } from './fairground';
import { march } from './march';
import { paperNow } from './lanterns';
import { Pieces, piecesMaterial, shine } from './pieces';
import { Ride, type Place } from './ride';
import { ShootScene } from './shoot-scene';
import { corridor, Way } from './way';

const EVENT = 'schuetzenfest-benrath';
const TITLE = 'Schützenfest vor dem Schloss';
const REACH = 3;
const GREETS = 45;
/** Metres from the parade and from the fairground beyond which neither is drawn. */
const SEEN = 300;
const BUDGET = 4;
/** m/s of the parade; which share of the afternoon is over when it sets out by the clock, and when it has arrived. */
const WALK = 1.15;
const SETS_OUT = 0.35;
const THERE = 0.85;
const CLOSED = 7.5;
/** Metres round the coach in which people stand at the kerbs. */
const KERB = 170;
/** Metres between two flags at the houses. */
const FLAGS = 9;
type Steps = Generator<void, void>;

const SITS: RiderPose = {
  hip: new THREE.Vector3(...SEATS.king), crouch: -0.08,
  feet: [new THREE.Vector3(-0.38, 0.72, 0.0), new THREE.Vector3(-0.18, 0.72, 0.02)], hands: [new THREE.Vector3(-0.42, 1.24, 0.16), new THREE.Vector3(-0.14, 1.24, 0.16)],
};

export class Fair implements EventPart {
  readonly way = new Way(DEF.way);
  /** Metres of the way at which the head starts, and at which it stops. */
  readonly from = DEF.start;
  readonly stop = this.way.nearest(DEF.stop[0]!, DEF.stop[1]!).s;
  s = this.from;
  v = 0;
  private own = false;
  private king = false;
  private run: EventRun | null = null;
  private greeted: EventRun | null = null;
  private card = new ArrivalCard();
  private band: Band;
  private scene: ShootScene | null = null;
  private ride: Ride | null = null;
  private waves = 0;
  private waved = 0;

  private root = new THREE.Group();
  private ground0 = new THREE.Group();
  private crowds: Crowds | null = null;
  private steps: Steps | null = null;
  private ready = false;
  private list = parade();
  private people: Reveller[] = [];
  private lot: Lot | null = null;
  private guests: Lot | null = null;
  private kerb: Lot | null = null;
  private coach: Coach | null = null;
  private person: PersonModel | null = null;
  private bird: Bird | null = null;
  private flag: WindFlag | null = null;
  private carousel: Carousel | null = null;
  private flags: THREE.InstancedMesh | null = null;
  private flagged = new Set<number>();
  private heights = new Map<number, number>();
  private lowest = 0;
  private t = 0;
  private passed = 0;
  private seen = false;

  constructor(private c: EventContext) {
    this.root.name = 'marksmen fair';
    this.root.userData.part = this; // for tests
    this.root.add(this.ground0);
    c.scene.add(this.root);
    this.band = new Band(() => c.desk(), MARCHES.tunes);
    c.actions.push((key) => this.action(key));
    c.marks.push(() => {
      const id = `event-${EVENT}`;
      return c.calendar()?.marks().some((m) => m.id === id) ? [] : [{ id, kind: 'event', name: TITLE, x: DEF.rifle.x, z: DEF.rifle.z }];
    });
    // the sign where it starts stands all year
    const sign = new Pieces().rod([0, 0, 0], [0, 2.1, 0], 0.035, '#8a6236').box(0.62, 0.62, 0.03, '#1f6a3a', [0, 1.75, -0.03]).box(0.54, 0.54, 0.034, '#f3f0e6', [0, 1.75, -0.03]);
    for (const k of [-1, 1] as const) sign.ball(0.075, '#7a3d1f', [0, 1.74, -0.03], [0.9, 1.6, 0.35]).cut([[0, -0.05], [0.2, 0.05], [0.19, -0.03], [0, -0.09]].map(([x, y]) => [x! * k, y!] as const), 0.045, '#1f6a3a', [k * 0.04, 1.79, -0.03]);
    const board = sign.ball(0.04, '#1f6a3a', [0, 1.89, -0.03], [1, 1, 0.6]).mesh('sign of the bird');
    c.events.on('area.ready', () => {
      const [x, z] = [DEF.rifle.x + 2.4, DEF.rifle.z + 0.6];
      board.position.set(x, c.world.standAt(x, z) ?? 0, z);
      board.rotation.y = Math.PI;
      c.scene.add(board);
    });
    void feastCrowd(c.models.figures).then((crowds) => {
      this.crowds = crowds;
      const g = new THREE.Group();
      g.position.y = -900;
      g.add(new Coach().horses[0].root, new Pieces().box(0.1, 0.1, 0.1, '#ffffff').mesh('warm'), tables([[0, 0, 0]]));
      g.traverse((o) => void ((o as THREE.Mesh).material && warmUp(o)));
      c.scene.add(g, crowds.warm());
      if (this.run) this.steps = this.build(crowds);
    });
  }

  // ---------------------------------------------------------------- the afternoon
  begin(run: EventRun): void {
    this.run = run;
    this.own = this.king = false;
    this.v = 0;
    this.s = this.due(run);
    this.band.prepare();
    this.c.streets.close('marksmen parade', { areas: [corridor(this.way, 0, this.way.length, CLOSED)] });
    if (this.crowds) this.steps = this.build(this.crowds);
  }

  private due(run: EventRun): number {
    return this.from + (this.stop - this.from) * Math.max(0, Math.min(1, (run.share - SETS_OUT) / (THERE - SETS_OUT)));
  }

  private *build(crowds: Crowds): Steps {
    const { root, ground0 } = this;
    const crowd = guests(this.ground);
    yield* crowds.sew([...this.list.map((m) => ({ ...m, x: 0, y: 0, z: 0, heading: 0 })), ...crowd]);
    const at = (o: THREE.Object3D, x: number, z: number, heading = 0): void => {
      o.position.set(x, this.ground(x, z), z);
      o.rotation.y = heading;
      ground0.add(o);
    };
    const { pole: p, rifle: r } = DEF;
    at(pole(p.high), p.x, p.z);
    this.bird = new Bird(p.high);
    at(this.bird.root, p.x, p.z);
    this.bird.root.position.y += p.high;
    yield;
    const rise = Math.atan2(this.ground(p.x, p.z) + p.high - this.ground(r.x, r.z) - 1.25, r.z - p.z);
    at(rifle(rise), r.x, r.z);
    this.flag = new WindFlag();
    at(this.flag.root, p.x + 3.2, p.z + 1.5);
    yield;
    for (const s of DEF.stalls) {
      at(stall(s.kind), s.x, s.z, compassToHeading(s.to));
      yield;
    }
    ground0.add(tables(DEF.tables.map(([x, z]) => [x!, this.ground(x!, z!), z!] as const)));
    const top = (x: number, z: number, y: number): number[] => [x, this.ground(x, z) + y, z];
    const mast = top(p.x, p.z - 0.4, p.high - 1.4);
    ground0.add(pennants([[mast, top(118, -962, 3.3)], [mast, top(134, -961.5, 3.3)], [mast, top(78, -958, 4)], [top(78, -958, 4), top(60, -961.5, 3.3)], [mast, top(66, -949, 5.7)]]));
    ground0.add(new Pieces().rod(top(78, -958, 0), top(78, -958, 4.1), 0.04, '#f3f0e6').mesh('pennant mast'));
    yield;
    this.carousel = new Carousel();
    at(this.carousel.root, DEF.carousel.x, DEF.carousel.z);
    this.carousel.update(0, 0);
    yield;
    this.coach = new Coach();
    root.add(this.coach.root, ...this.coach.horses.map((h) => h.root));
    this.person = this.c.models.person('player', 0x2f6fb5);
    root.add(this.person.root);
    this.person.setMotion('drive');
    const { figure } = this.person;
    if (figure) figure.lifted = true;
    if (figure) figure.over = () => this.sit(figure.root);
    yield;
    this.flags = this.hang();
    root.add(this.flags);
    // riders of the carousel, and king's company in the coach, belong to the guests: they are moved by hand
    this.seated = crowd.length;
    for (let i = 0; i < this.carousel.riders.length; i += 2) crowd.push({ x: 0, y: 0, z: 0, heading: 0, kind: crowd[i]!.kind, costume: 'guest', move: 'sit', size: 0.9, chance: (i * 0.137) % 1 });
    this.inCoach = crowd.length;
    crowd.push({ x: 0, y: 0, z: 0, heading: 0, kind: 'woman_cardigan', costume: 'queen', move: 'sit', size: 0.97, chance: 0.3 }, { x: 0, y: 0, z: 0, heading: 0, kind: 'man_senior', costume: 'coachman', move: 'sit', size: 1, chance: 0.6 }, { x: 0, y: 0, z: 0, heading: 0, kind: 'man_jacket', costume: 'officer', move: 'sit', size: 1, chance: 0.2 });
    this.guests = crowds.lot('fair guests', crowd);
    root.add(this.guests.root);
    yield;
    const line = kerbs((s, side) => this.way.spot(s, side), this.from - 20, this.stop - 45, this.ground);
    yield* crowds.sew(line);
    this.kerb = crowds.lot('fair kerbs', line);
    root.add(this.kerb.root);
    yield;
    this.place();
    this.lot = crowds.lot('parade', this.people);
    root.add(this.lot.root);
    this.ready = true;
  }
  private seated = 0;
  private inCoach = 0;

  private ground = (x: number, z: number): number => {
    const key = Math.round(x * 2) * 100003 + Math.round(z * 2);
    let y = this.heights.get(key);
    if (y === undefined) {
      const at = this.c.world.standAt(x, z);
      if (at === null) return this.lowest;
      this.heights.set(key, (y = at + this.c.world.roadLiftAt(x, z)));
      this.lowest = y;
    }
    return y;
  };

  /** Flags that hang from the houses: placed when the walls are solid, near the player. */
  private hang(): THREE.InstancedMesh {
    const g = new Pieces().rod([0, 0, 0], [0, 0.35, 1.15], 0.02, '#8a6236');
    const cloth = new THREE.PlaneGeometry(0.75, 1.7, 3, 8).rotateY(Math.PI / 2);
    const p = cloth.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setX(i, 0.05 * Math.sin(p.getY(i) * 4 + p.getZ(i) * 3));
    cloth.computeVertexNormals();
    g.add(cloth, '#1f6a3a', [0, -0.62, 0.74]);
    const white = new THREE.PlaneGeometry(0.76, 0.56, 1, 1).rotateY(Math.PI / 2);
    g.add(white, '#f3f0e6', [0.055, -0.62, 0.74]).add(white, '#f3f0e6', [-0.055, -0.62, 0.74]);
    const mesh = new THREE.InstancedMesh(g.geometry(), piecesMaterial(), 2 * Math.ceil((this.stop - this.from) / FLAGS) + 4);
    mesh.name = 'flags at the houses';
    mesh.userData.shadow = 'both';
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.flagged.clear();
    return mesh;
  }
  private m = new THREE.Matrix4();
  private hangNear(me: { x: number; z: number }): void {
    const { flags } = this;
    if (!flags) return;
    const near = this.way.nearest(me.x, me.z);
    if (near.off > 60) return;
    const { physics } = this.c.player;
    // one place a picture
    for (let k = Math.ceil((near.s - 45) / FLAGS); k <= (near.s + 45) / FLAGS; k++) for (const side of [-1, 1] as const) {
      const id = k * 2 + (side > 0 ? 1 : 0);
      const s = k * FLAGS;
      if (this.flagged.has(id) || s < this.from - 25 || s > this.stop - 60) continue;
      this.flagged.add(id);
      if (flags.count >= flags.instanceMatrix.count) return;
      const a = this.way.spot(s);
      const [dx, dz] = [Math.cos(a.heading) * side, -Math.sin(a.heading) * side];
      const y = this.ground(a.x, a.z) + 5.4 + 0.5 * Math.sin(k * 2.1);
      const far = physics.castRay(a.x, y, a.z, dx, 0, dz, 22, G_BUILDING);
      if (far === null || far < 5) return;
      flags.setMatrixAt(flags.count++, this.m.makeRotationY(Math.atan2(-dx, -dz)).setPosition(a.x + dx * far, y, a.z + dz * far));
      flags.instanceMatrix.needsUpdate = true;
      return;
    }
  }

  private seat(): Place {
    const at = this.way.spot(this.s - COACH.coach);
    return { ...at, y: this.ground(at.x, at.z) };
  }

  private place(): void {
    const { crowds, coach } = this;
    if (!crowds) return;
    march(this.way, this.list, this.s, this.v, (k) => crowds.stride(k), this.ground, this.people);
    if (!coach) return;
    const at = this.seat();
    // the axles stand on the ground, before and behind
    const [a, b] = [-1.1, 1.1].map((d) => {
      const p = this.way.spot(this.s - COACH.coach - d);
      return this.ground(p.x, p.z);
    }) as [number, number];
    coach.root.position.set(at.x, (a + b) / 2, at.z);
    coach.root.rotation.set(Math.atan2(a - b, 2.2), at.heading, 0, 'YXZ');
    coach.horses.forEach((h, i) => {
      const p = this.way.spot(this.s - COACH.horses, i ? 0.55 : -0.55);
      h.root.position.set(p.x, this.ground(p.x, p.z), p.z);
      h.root.rotation.y = p.heading;
    });
    this.person?.root.position.copy(coach.root.position).add(this.v3.set(0, 0.6, 0));
    const { guests, carousel } = this;
    if (!guests || !carousel) return;
    const list = guests.list as Reveller[];
    for (let i = this.seated; i < this.inCoach; i++) {
      const r = carousel.riders[(i - this.seated) * 2]!;
      Object.assign(list[i]!, { x: r.x, y: r.y - 0.42, z: r.z, heading: r.heading });
    }
    coach.root.updateMatrixWorld(true);
    // without the player somebody else is king
    if (this.person) this.person.root.visible = !!this.ride;
    (['queen', 'coachman', 'king'] as const).forEach((who, i) => {
      const [x, y, z] = SEATS[who];
      const p = coach.root.localToWorld(this.v3.set(x, y - 0.47, z + 0.1));
      Object.assign(list[this.inCoach + i]!, { x: p.x, y: who === 'king' && this.own ? -900 : p.y, z: p.z, heading: at.heading });
    });
    guests.moved(this.seated, list.length - this.seated);
  }
  private v3 = new THREE.Vector3();

  /** The king sits. He waves with the left hand, close beside his head: the elbow stays low and well bent, never a stretched arm. */
  private sit(person: THREE.Object3D): void {
    if (!this.coach) return;
    const k = Math.min(1, this.waves * 3);
    const hands = [this.hand.copy(SITS.hands[0]).lerp(this.up.set(-0.57 + 0.06 * Math.sin(this.t * 8), 1.79, 0.43), k), SITS.hands[1]] as [THREE.Vector3, THREE.Vector3];
    poseRider(person, this.coach.root, { ...SITS, hands });
  }
  private hand = new THREE.Vector3();
  private up = new THREE.Vector3();

  update(dt: number, run: EventRun): void {
    this.run = run;
    this.t += dt;
    this.greet(dt, run);
    if (this.steps) {
      const from = performance.now();
      while (this.steps && performance.now() - from < BUDGET) if (this.steps.next().done) this.steps = null;
    }
    if (!this.ready || !this.coach) return;
    this.go(dt, run);
    const me = this.c.player.getPosition();
    const at = this.seat();
    const [toParade, toGround] = [Math.hypot(me.x - at.x, me.z - at.z), Math.hypot(me.x - DEF.rifle.x, me.z - DEF.rifle.z)];
    // the king always comes along, also when the way is cut short
    this.seen = this.root.visible = !!this.ride || Math.min(toParade, toGround) < SEEN;
    this.ground0.visible = toGround < SEEN;
    this.kerb!.root.visible = this.way.nearest(me.x, me.z).off < KERB;
    this.band.update({ band: this.way.spot(this.s - PARADE_BAND), ear: { ...me, heading: this.c.player.cam.yaw }, voices: 0, plays: this.v > 0.2 || (this.s >= this.stop && run.phase === 'on' && this.own) });
    if (this.scene && !this.scene.update(dt)) this.shot();
    if (!this.seen) return;
    this.waves = Math.max(0, this.waves - dt / 2.2);
    this.coach.roll(dt, this.v);
    this.bird?.update(dt);
    this.flag?.update(this.t, this.scene?.wind ?? wind(this.t));
    this.carousel?.update(dt, run.phase === 'on' ? 0.95 * Math.min(1, 1.6 * Math.max(0, Math.sin(this.t * 0.07) + 0.35)) : 0);
    this.place();
    this.lot!.moved();
    this.person?.update(dt);
    this.hangNear(me);
    this.ride?.follow(dt);
    shine.value = Math.max(0.25, paperNow());
    this.passed += dt;
  }

  private go(dt: number, run: EventRun): void {
    let want = 0;
    if (this.own) want = this.ride || this.s > this.from + 1 ? WALK : 0;
    else if (run.phase !== 'before') {
      const due = this.due(run);
      if (Math.abs(due - this.s) > 40) this.s = due;
      want = due > this.s + 0.5 ? Math.min(WALK * 1.25, WALK * (0.8 + (due - this.s) * 0.05)) : 0;
    }
    want = Math.min(want, Math.sqrt(2 * 0.4 * Math.max(0, this.stop - this.s)));
    this.v += Math.max(-1.2 * dt, Math.min(0.6 * dt, want - this.v));
    this.s = Math.min(this.stop, this.s + this.v * dt);
    if (this.ride && this.stop - this.s < 0.05) {
      this.ride.out();
      this.c.events.emit('toast', { text: worded(`${this.waved > 5 ? 'Ganz Benrath hat dich gesehen.' : 'Am Schloss angekommen.'} Hoch lebe {die Königin|der König|die Majestät}!`), seconds: 5 });
    }
  }

  draw(): void {
    if (!this.seen || !this.crowds) return;
    this.crowds.glow = paperNow();
    this.crowds.update(this.passed, this.c.camera as THREE.PerspectiveCamera);
    this.passed = 0;
  }

  // ---------------------------------------------------------------- what the player does
  private greet(dt: number, run: EventRun): void {
    this.card.update(dt);
    if (this.greeted === run || run.phase === 'after') return;
    const me = this.c.player.getPosition();
    if (Math.hypot(me.x - DEF.rifle.x, me.z - DEF.rifle.z) > GREETS) return;
    this.greeted = run;
    const { title, text, hours } = run.event;
    this.card.show({ title, when: `${longDay(run.day)}, ab ${hours[0]} Uhr`, text, keys: [`${KEY_LABELS.interact} – am Gewehr mitschießen`, `${KEY_LABELS.holdBreath} – Luft anhalten`, `${KEY_LABELS.fire} – schießen`] }, 12);
  }

  private action(key: string): Action | null {
    const { c, run } = this;
    if (c.player.mode === 'car' || this.ride || this.scene) return null;
    const me = c.player.getPosition();
    if (Math.hypot(me.x - DEF.rifle.x, me.z - DEF.rifle.z - 0.6) > REACH) {
      const at = this.seat();
      return this.ready && this.king && this.s < this.stop - 5 && Math.hypot(me.x - at.x, me.z - at.z) < 4.5 ? { hint: `${key} – in die Kutsche steigen`, run: () => this.board(false) } : null;
    }
    if (!run) return { hint: `${key} – ${TITLE}`, run: () => void c.calendar()?.offer(EVENT) };
    if (!this.ready || run.phase === 'after') return null;
    if (this.king) return this.s < this.stop - 5 ? { hint: `${key} – zur Kutsche`, run: () => this.board(true) } : null;
    return { hint: `${key} – auf den Vogel schießen`, run: () => this.shoot() };
  }

  /** Also for tests. */
  shoot(): string | null {
    const { c } = this;
    const why = c.bound();
    if (why) c.events.emit('toast', { text: why });
    if (why || !this.bird || this.scene) return why ?? 'Gerade nicht.';
    this.card.hide();
    const { rifle: r, pole: p } = DEF;
    this.scene = new ShootScene(c, this.bird, new THREE.Vector3(r.x, this.ground(r.x, r.z) + 1.34, r.z + 0.35), new THREE.Vector3(p.x, this.ground(p.x, p.z) + p.high, p.z), () => this.band.crack());
    const stop = c.player.input.onAction('decline', () => this.scene?.stop());
    this.quit = stop;
    return null;
  }
  private quit: (() => void) | null = null;

  private shot(): void {
    const king = this.scene?.game.king ?? null;
    this.scene = null;
    this.quit?.();
    this.quit = null;
    if (king === null) return;
    this.king = king === 0;
    const { c } = this;
    if (!this.king) {
      c.openList({ id: 'fair-lost', title: `${DEF.rivals[king - 1]!.name} ist Schützenkönig`, verb: 'machen', back: 'zugucken', note: 'Der Rumpf ist unten. Es gibt noch einen Vogel in der Kiste.', rows: () => [{ id: 'fair-again', label: 'Noch ein Vogel', detail: '', enabled: true, run: () => (c.closeList(), void this.shoot()) }] });
      return;
    }
    c.openList({
      id: 'fair-king', title: worded('Du bist {Schützenkönigin|Schützenkönig|die Schützenmajestät}'), verb: 'machen', back: 'später', note: 'Vor dem Umzug wartet die offene Kutsche. Zwei Pferde, der ganze Hofstaat, ganz Benrath am Straßenrand.',
      rows: () => [{ id: 'fair-coach', label: 'In die Kutsche steigen', detail: 'Der Umzug fährt durch das Viertel bis vor das Schloss', enabled: true, run: () => (c.closeList(), this.board(true)) }],
    });
  }

  /** Into the coach; `start` = the parade gathers anew for him. Also for tests. */
  board(start: boolean): void {
    const { c } = this;
    if (this.ride || !this.ready || !c.player.walker || c.player.mover) return;
    c.events.emit('screen.dip', {});
    if (start) [this.s, this.v] = [this.from, 0];
    this.own = true;
    this.waved = 0;
    const far = (): boolean => this.stop - this.s > 90;
    const wave = c.player.input.onAction('jump', () => {
      if (!this.waves) this.waved++;
      this.waves = 1;
    });
    this.ride = new Ride(c.player, c.events, {
      behind: 6.4, look: 0.26, above: 0.55, speed: () => this.v, at: () => this.seat(),
      down: () => {
        const p = this.way.spot(this.s - COACH.coach, -2);
        return { ...p, y: this.ground(p.x, p.z) };
      },
      interact: () => far() && this.skip(),
      hint: () => (far() ? `${prompt('jump')} – winken    ${prompt('interact')} – gleich vor das Schloss` : `${prompt('jump')} – winken`),
      ended: () => {
        wave();
        this.ride = null;
      },
    });
  }

  skip(): void {
    this.c.events.emit('screen.dip', {});
    this.s = this.stop - 60;
    this.v = WALK;
  }

  /** What there is to see, for tests. */
  state(): Record<string, unknown> {
    const { scene } = this;
    return { ready: this.ready, seen: this.seen, phase: this.run?.phase ?? null, card: this.card.open, s: this.s, v: this.v, left: this.stop - this.s, king: this.king, rides: !!this.ride, waved: this.waved, flags: this.flags?.count ?? 0, shoot: scene ? { turn: scene.game.turn, piece: scene.game.piece, left: scene.game.left, shots: scene.game.shots, taken: scene.game.taken, aim: scene.sight.aim, wind: scene.wind } : null, tunes: this.band.ready() };
  }

  /** Tests and pictures. */
  put(s: number, v = 0): void {
    this.own = true;
    [this.s, this.v] = [s, v];
  }

  end(): void {
    this.scene?.stop();
    this.quit?.();
    this.scene = this.quit = null;
    this.ride?.out();
    this.ride = null;
    this.card.remove();
    this.band.stop();
    this.c.streets.open('marksmen parade');
    this.run = this.steps = null;
    this.ready = this.seen = false;
    for (const l of [this.lot, this.guests, this.kerb]) l?.drop();
    this.lot = this.guests = this.kerb = null;
    this.coach?.drop();
    this.coach = null;
    if (this.person?.figure) this.c.models.figures.remove(this.person.figure);
    this.person?.root.removeFromParent();
    this.person = null;
    this.flags?.removeFromParent();
    this.flags?.geometry.dispose();
    this.flags?.dispose();
    this.flags = null;
    for (const o of [...this.ground0.children]) {
      o.removeFromParent();
      o.traverse((m) => (m as THREE.Mesh).geometry?.dispose());
    }
    this.bird = null;
    this.flag = null;
    this.carousel = null;
  }
}
