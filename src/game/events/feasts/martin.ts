// The St Martin's procession (switch `martin`): from the stone in the quarter to the square before the palace, at dusk.
// Places and way are content of the region (content/feasts/martin.json).
import * as THREE from 'three';
import DEF from '@region/content/feasts/martin.json';
import { KEY_LABELS, prompt } from '../../../core/actions';
import { compassToHeading } from '../../../core/coords';
import type { Mixer } from '../../../audio/mixer';
import type { Figure } from '../../../people/figure';
import { warmUp } from '../../../world/night/dark';
import { CampFire } from '../../street/camp/fire';
import type { EventPart, EventRun } from '../../calendar';
import { longDay } from '../../calendar/dates';
import { G_BUILDING, G_GROUND, G_KERB } from '../../../player/physics';
import { ArrivalCard } from '../arrival';
import type { Action, EventContext } from '../index';
import type { Crowds, Lot, Reveller } from '../shared/crowd';
import { feastCrowd } from './crowd';
import { Band } from './band';
import { CloakScene } from './cloak-scene';
import { Cut } from './cut';
import { beggar, Wardrobe } from './dress';
import { BAND_AT, CHILDREN, onlookers, ranks } from './folk';
import { Flames, type Flame } from './flames';
import { Horse, jointed } from './horse';
import { STRIDE } from './horse-shape';
import { Lanterns, paperNow, type Holder } from './lanterns';
import { march } from './march';
import { Pieces, shine } from './pieces';
import { PhotoDressing } from './photo';
import { Prams } from './prams';
import { Ride, type Place } from './ride';
import { Saint } from './saint';
import { PastryTable } from './table';
import { PACE, Together } from './together';
import { corridor, Way } from './way';

const EVENT = 'martinszug-paulsmuehle';
/** Metres from the stone or the horse within which E works, and within which one is told what this is. */
const REACH = 5;
const GREETS = 40;
/** Metres from the procession and from the fire beyond which none of it is drawn. */
const SEEN = 330;
/** Milliseconds of one picture that go into building. */
const BUDGET = 4;
/** Without the player the procession has arrived after this share of the evening. */
const THERE = 0.7;
/** Metres before the stop at which it goes on when the way is cut short. */
const SHORT = 38;
/** Metres either side of the middle that are closed to traffic. */
const CLOSED = 6.5;

/** How dark the night over the procession is (`EventContext.askNight`). */
const NIGHT = 0.6;

/** Flame of a torch over the bearer's feet, and how far before him, for size 1 (`torch` in clothes.ts). */
const TORCH = { y: 1.5, ahead: 0.5, side: 0.02 };

const withLantern = (p: Reveller): boolean => p.move === 'lanternStand';

/** Logs in a ring of stones under the fire. */
function hearth(): THREE.Mesh {
  const p = new Pieces();
  for (let i = 0; i < 11; i++) p.ball(0.11 + 0.025 * Math.sin(i * 5), ['#5d5852', '#6b655d', '#4b4742'][i % 3]!, [Math.sin((i / 11) * 6.283) * 0.56, 0.05, Math.cos((i / 11) * 6.283) * 0.56], [1.1, 0.8, 1], 7);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.3;
    p.rod([Math.sin(a) * 0.42, 0.05, Math.cos(a) * 0.42], [Math.sin(a + 2.7) * 0.1, 0.36, Math.cos(a + 2.7) * 0.1], 0.05, i % 2 ? '#3a281a' : '#2a1d14', 7, 0.038);
  }
  return p.mesh('hearth');
}

/** Boulder of the memorial, as high as a table, without writing; beside it a lantern on a stake, which marks the start all year. */
function stone(): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(0.62, 4);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.09 * Math.sin(x * 5.1 + 1.3 * Math.sin(z * 4)) + 0.07 * Math.sin(y * 6.3 + x * 3) + 0.02 * Math.sin(z * 21 + y * 17);
    p.setXYZ(i, x * k * 1.15, Math.max(-0.35, y * k), z * k * 0.72);
  }
  g.computeVertexNormals();
  const p2 = new Pieces().add(g, '#86817a', [0, 0.32, 0]).rod([1.05, 0, 0], [1.05, 2.05, 0], 0.022, '#8a6236').rod([1.05, 2.0, 0], [1.05, 2.0, 0.42], 0.013, '#8a6236', 5);
  // a paper ball in stripes, light behind it
  const stripes = ['#ff4a1a', '#ffc824', '#ff4a1a', '#ffc824', '#ff4a1a'];
  p2.rod([1.05, 2.0, 0.4], [1.05, 1.88, 0.4], 0.004, '#d8d2c0', 3).shine(1);
  stripes.forEach((c, i) => {
    const [a, b] = [(i / 5) * Math.PI, ((i + 1) / 5) * Math.PI];
    p2.lathe([a, (a + b) / 2, b].map((t) => [Math.max(0.02, Math.sin(t) * 0.17), Math.cos(t) * 0.17] as const), c, [1.05, 1.71, 0.4]);
  });
  return p2.mesh('memorial stone');
}

type Steps = Generator<void, void>;

export class Martin implements EventPart {
  readonly way = new Way(DEF.way);
  /** Metres of the way behind the stone, where the tail gathers; and where the horse stands before the palace. */
  readonly from = this.way.nearest(DEF.stone.x - 8, DEF.stone.z - 6).s;
  readonly stop = this.way.nearest(DEF.stop[0]!, DEF.stop[1]!).s;
  private go = new Together(this.from, this.stop);
  /** The player has been in the saddle: from then on it goes by itself and not by the clock. */
  private own = false;
  private ride: Ride | null = null;
  private cloak: CloakScene | null = null;
  private shared = false;
  private waits = 0;
  private card = new ArrivalCard();
  private band: Band;
  private run: EventRun | null = null;
  private greeted: EventRun | null = null;
  private eaten = false;
  /** Tests and pictures move it by hand (`put`). */
  private byHand: { s: number; v: number } | null = null;

  private root = new THREE.Group();
  private list = ranks();
  private people: Reveller[] = [];
  private lot: Lot | null = null;
  private crowds: Crowds | null = null;
  private lanterns: Lanterns | null = null;
  private torches: Flames | null = null;
  private burning: Flame[] = [];
  private prams: Prams | null = null;
  private dressing: PhotoDressing | null = null;
  private horse: Horse | null = null;
  private hooves = 0;
  private saint: Saint | null = null;
  private rider: Figure | null = null;
  private seat = new THREE.Vector3(0, 0.8, 0);
  private fire: CampFire;
  private table = new PastryTable();
  private watchers: Lot | null = null;
  private waiting: Reveller[] = [];
  /** The steps belong to the palace's own body, which is solid only while the player is near. */
  private settled = false;
  private poor: Figure | null = null;
  private rags = new Wardrobe((t) => beggar(t, jointed()));
  private hearth = hearth();
  private heights = new Map<number, number>();
  private lowest = 0;
  private steps: Steps | null = null;
  private seen = false;
  /** Seconds the crowd has not been told of yet. */
  private passed = 0;

  constructor(private c: EventContext) {
    this.root.name = 'martin';
    this.root.userData.part = this; // for tests: `put`
    c.scene.add(this.root);
    this.band = new Band(() => c.desk());
    this.fire = new CampFire(c.scene, () => c.desk() as Mixer | null);
    const s = stone();
    const heading = compassToHeading(DEF.stone.to);
    // the stone is there all year
    c.events.on('area.ready', () => {
      s.position.set(DEF.stone.x, c.world.standAt(DEF.stone.x, DEF.stone.z) ?? 0, DEF.stone.z);
      s.rotation.y = heading;
      c.scene.add(s);
    });
    c.actions.push((key) => this.action(key));
    // the calendar has a mark while the day is near; the stone can be found all year
    c.marks.push(() => {
      const id = `event-${EVENT}`;
      return c.calendar()?.marks().some((m) => m.id === id) ? [] : [{ id, kind: 'event', name: 'Martinszug durch die Paulsmühle', x: DEF.stone.x, z: DEF.stone.z }];
    });
    void feastCrowd(c.models.figures).then((crowds) => {
      this.crowds = crowds;
      this.warm(crowds);
      if (this.run) this.steps = this.build(crowds);
    });
  }

  /** Every shader is there before the game begins: one of each, out of sight. */
  private warm(crowds: Crowds): void {
    const g = new THREE.Group();
    g.name = 'martin warm';
    g.position.y = -900;
    const one = new Lanterns(1);
    one.update(0, [{ x: 0, y: 0, z: 0, heading: 0, size: 1 }], 0);
    const flame = new Flames(1, 'warm');
    flame.update(0, [{ x: 0, y: 0, z: 0, wide: 0.1, high: 0.1, lean: 0, seed: 0 }]);
    g.add(new Pieces().box(0.1, 0.1, 0.1, '#ffffff').mesh('warm'), new Horse('white', 'saddle').root, one.root, flame.mesh, new PastryTable().root);
    this.fire.root.visible = true;
    this.fire.root.traverse((o) => void ((o as THREE.Mesh).material && (o.onAfterRender = () => void (this.fire.root.visible = this.fire.burning))));
    g.traverse((o) => void ((o as THREE.Mesh).material && warmUp(o)));
    this.c.scene.add(g, crowds.warm());
  }

  // ---------------------------------------------------------------- the evening
  begin(run: EventRun): void {
    this.run = run;
    this.own = this.shared = this.eaten = false;
    this.waits = 0;
    this.byHand = null;
    this.go = new Together(this.due(run), this.stop);
    this.c.askNight('martin', NIGHT);
    this.band.prepare();
    this.c.streets.close('martin', { areas: [corridor(this.way, 0, this.way.length, CLOSED)] });
    if (this.crowds) this.steps = this.build(this.crowds);
  }

  /** Where the head is by the clock. */
  private due(run: EventRun): number {
    return this.from + (this.stop - this.from) * Math.min(1, run.share / THERE);
  }

  private *build(crowds: Crowds): Steps {
    const { root } = this;
    this.waiting = onlookers((x, z) => this.c.world.standAt(x, z) ?? 0);
    yield* crowds.sew([...this.list.map((m) => ({ ...m, x: 0, y: 0, z: 0, heading: 0 })), ...this.waiting]);
    const horse = (this.horse = new Horse('white', 'saddle', 0.3));
    root.add(horse.root);
    yield;
    const saint = (this.saint = new Saint(horse, root));
    const rider = (this.rider = this.c.models.figures.make('man_sweater'));
    if (rider) {
      root.add(rider.root);
      rider.lifted = true;
      rider.play('sit', { fade: 0, at: 1 });
      rider.over = () => {
        const cut = this.cloak?.cut;
        saint.sit(rider.root, cut?.strike ?? null, cut?.out ?? 0);
        this.seat.copy(rider.root.position).sub(horse.root.position);
      };
    }
    yield;
    this.lanterns = new Lanterns(CHILDREN + this.waiting.filter(withLantern).length);
    root.add(this.lanterns.root);
    yield;
    this.torches = new Flames(this.list.filter((m) => m.costume === 'torch').length, 'torches');
    this.prams = new Prams(this.list.filter((m) => m.costume === 'pram').length);
    root.add(this.torches.mesh, this.prams.mesh);
    yield;
    const f = DEF.fire;
    const y = this.ground(f.x, f.z);
    this.fire.light(f.x, y, f.z);
    this.fire.flare = true; // twice the size of a camp fire
    this.hearth.position.set(f.x, y, f.z);
    const t = DEF.table;
    this.table.fill();
    this.table.root.position.set(t.x, this.ground(t.x, t.z), t.z);
    this.table.root.rotation.y = t.turn;
    root.add(this.hearth, this.table.root);
    this.poor = this.c.models.figures.make('man_senior');
    if (this.poor) {
      const { poor } = this;
      const b = DEF.beggar;
      poor.root.position.set(b.x, this.ground(b.x, b.z), b.z);
      poor.root.rotation.y = compassToHeading(b.to);
      poor.play('sit_ground', { fade: 0 });
      poor.over = () => this.rags.fit(poor.root);
      root.add(poor.root);
    }
    yield;
    this.settled = false;
    this.watchers = crowds.lot('martin onlookers', this.waiting);
    root.add(this.watchers.root);
    yield;
    this.place(0);
    this.lot = crowds.lot('martin', this.people);
    root.add(this.lot.root);
  }

  /** Height of the floor, kept per half metre: the way is asked for by hundreds of feet in every picture. */
  private ground = (x: number, z: number): number => {
    const key = Math.round(x * 2) * 100003 + Math.round(z * 2);
    let y = this.heights.get(key);
    if (y === undefined) {
      const at = this.c.world.standAt(x, z);
      if (at === null) return this.lowest; // not loaded yet: as high as the last place that was
      this.heights.set(key, (y = at + this.c.world.roadLiftAt(x, z)));
      this.lowest = y;
    }
    return y;
  };

  private get s(): number {
    return this.byHand?.s ?? this.go.head;
  }
  private get v(): number {
    return this.byHand?.v ?? this.go.walk;
  }
  private saddle(): Place {
    const at = this.way.spot(this.byHand?.s ?? this.go.horse);
    return { ...at, y: this.ground(at.x, at.z) };
  }

  /** Everybody to his place. */
  private place(dt: number): void {
    const { horse, crowds } = this;
    if (!horse || !crowds) return;
    march(this.way, this.list, this.s, this.v, (k) => crowds.stride(k), this.ground, this.people);
    const at = this.saddle();
    horse.root.position.set(at.x, at.y, at.z);
    horse.root.rotation.y = at.heading;
    // near enough for the people pack to draw him; the saddle has the last word (`over`)
    this.rider?.root.position.copy(horse.root.position).add(this.seat);
    const holders: Holder[] = [];
    for (let i = 0; i < CHILDREN; i++) {
      const p = this.people[i]!;
      holders.push({ x: p.x, y: p.y, z: p.z, heading: p.heading, size: p.size! * 0.92 });
    }
    for (const p of this.waiting) if (withLantern(p)) holders.push({ x: p.x, y: p.y, z: p.z, heading: p.heading, size: p.size! * 0.92 });
    this.lanterns!.update(dt, holders, Math.min(1, this.v / 1.2));
    this.burning.length = 0;
    let pram = 0;
    this.list.forEach((m, i) => {
      const p = this.people[i]!;
      if (m.costume === 'pram') this.prams!.set(pram++, p);
      if (m.costume !== 'torch') return;
      const [sin, cos, k] = [Math.sin(p.heading), Math.cos(p.heading), p.size ?? 1];
      this.burning.push({ x: p.x - sin * TORCH.ahead * k + cos * TORCH.side, y: p.y + TORCH.y * k, z: p.z - cos * TORCH.ahead * k - sin * TORCH.side, wide: 0.17, high: 0.36, lean: -0.05 * Math.min(1, this.v), seed: i * 0.37 });
    });
    this.torches!.update(dt, this.burning);
  }

  private settle(): void {
    const me = this.c.player.getPosition();
    if (this.settled || !this.watchers || Math.hypot(me.x - DEF.fire.x, me.z - DEF.fire.z) > 90) return;
    const { physics } = this.c.player;
    let found = 0;
    for (const p of this.waiting) {
      const from = (this.c.world.standAt(p.x, p.z) ?? p.y) + 4;
      const down = physics.castRay(p.x, from, p.z, 0, -1, 0, 6, G_GROUND | G_BUILDING | G_KERB);
      if (down === null) continue;
      found++;
      p.y = from - down;
    }
    if (found < this.waiting.length / 2) return; // not solid yet
    this.settled = true;
    this.watchers.moved();
  }

  /** The procession goes on: the player's horse, or by the clock. */
  private march(dt: number, run: EventRun): void {
    const { go } = this;
    if (this.ride) return go.step(dt, this.ride.wish);
    if (this.own) return go.step(dt, 0);
    if (run.phase === 'before') return;
    const due = this.due(run);
    // the clock counts whole minutes, the people do not
    if (Math.abs(due - go.head) > 40) [go.head, go.lead] = [due, 0];
    go.step(dt, go.head > due + 8 ? -0.35 : 0);
  }

  update(dt: number, run: EventRun): void {
    this.run = run;
    this.greet(dt, run);
    if (this.steps) {
      const from = performance.now();
      while (this.steps && performance.now() - from < BUDGET) if (this.steps.next().done) this.steps = null;
    }
    const { horse } = this;
    if (!this.lot || !horse) return;
    if (!this.byHand) this.march(dt, run);
    const v = this.byHand?.v ?? this.go.v;
    const at = this.saddle();
    const me = this.c.player.getPosition();
    const far = Math.min(Math.hypot(me.x - at.x, me.z - at.z), Math.hypot(me.x - DEF.fire.x, me.z - DEF.fire.z));
    // the rider always comes along, also when the way is cut short
    this.seen = this.root.visible = !!this.ride || far < SEEN || this.byHand !== null;
    this.hear(at, me, v);
    if (!this.byHand && this.go.arrived) this.share(dt, run);
    if (!this.seen) return;
    if (this.byHand) this.byHand.s = Math.min(this.way.length, this.byHand.s + v * dt);
    horse.step(dt, v);
    this.saint?.update(dt, v);
    this.settle();
    this.place(dt);
    this.ride?.follow(dt);
    if (this.cloak && !this.cloak.update(dt)) this.down();
    this.lot.moved();
    this.passed += dt;
    shine.value = paperNow();
    this.fire.update(dt, 0, me);
    this.rider?.update(dt);
    this.poor?.update(dt);
  }

  private hear(at: Place, me: { x: number; z: number }, v: number): void {
    const { band, go } = this;
    const heading = this.c.player.cam.yaw;
    band.update({ band: this.way.spot(this.s - BAND_AT), ear: { ...me, heading }, voices: go.touch ? 1 : 0, plays: this.run?.phase !== 'after' && (this.own || this.run?.phase === 'on') });
    // four feet a round
    const n = Math.floor((this.horse!.way / STRIDE) * 4);
    if (n === this.hooves) return;
    this.hooves = n;
    if (v > 0.2) band.step(0.3 / (1 + (Math.hypot(me.x - at.x, me.z - at.z) / 6) ** 2), n);
  }

  draw(): void {
    if (!this.seen) return;
    if (this.crowds) this.crowds.glow = paperNow();
    this.crowds?.update(this.passed, this.c.camera as THREE.PerspectiveCamera);
    if (this.dressing) this.fire.root.visible = false; // the picture has its own
    if (this.dressing && this.lanterns) this.dressing.draw(this.passed, this.c.camera, this.lanterns.tips, this.burning);
    this.passed = 0;
  }

  // ---------------------------------------------------------------- what the player does
  /** Once a day, when he comes to the stone: what this is and what to press. */
  private greet(dt: number, run: EventRun): void {
    this.card.update(dt);
    if (this.greeted === run || this.own || run.phase === 'after') return;
    const me = this.c.player.getPosition();
    if (Math.hypot(me.x - DEF.stone.x, me.z - DEF.stone.z) > GREETS) return;
    this.greeted = run;
    const { title, text, hours } = run.event;
    this.card.show({ title, when: `${longDay(run.day)}, ${hours[0]} Uhr`, text, keys: [`${KEY_LABELS.interact} – am Stein aufs Pferd`, `${KEY_LABELS.accelerate} / ${KEY_LABELS.brake} – schneller, langsamer: Die Kinder müssen mitkommen`, `${KEY_LABELS.recover} – absteigen`] }, 12);
  }

  private action(key: string): Action | null {
    const { c, run } = this;
    if (c.player.mode === 'car' || this.ride || this.cloak) return null;
    const me = c.player.getPosition();
    const near = (p: { x: number; z: number }, reach: number): boolean => Math.hypot(me.x - p.x, me.z - p.z) < reach;
    const stone = near(DEF.stone, REACH);
    if (near(DEF.stone, 200)) shine.value = paperNow();
    if (!run) return stone ? { hint: `${key} – Martinszug durch die Paulsmühle`, run: () => void c.calendar()?.offer(EVENT) } : null;
    if (!this.lot || run.phase === 'after') return null;
    if (this.shared && near(DEF.table, 2.2) && this.table.left) return { hint: `${key} – Weckmann nehmen`, run: () => this.eat() };
    const waits = this.go.head - this.from < 1;
    if (this.shared || this.go.arrived || !(near(this.saddle(), REACH) || (stone && waits))) return null;
    return { hint: `${key} – aufs Pferd steigen`, run: () => this.mount() };
  }

  private eat(): void {
    const { events } = this.c;
    if (this.eaten) return events.emit('toast', { text: 'Einer pro Nase. Die Kinder wollen auch noch.' });
    this.eaten = this.table.take();
    events.emit('sound.play', { name: 'cloth', gain: 0.4 });
    events.emit('toast', { text: 'Ein Weckmann, noch warm.' });
  }

  /** Into the saddle; also for tests. Null = done, otherwise why not. */
  mount(): string | null {
    const { c } = this;
    const why = c.bound();
    if (why) c.events.emit('toast', { text: why });
    if (why || this.ride || !this.lot || !c.player.walker || c.player.mover) return why ?? 'Gerade nicht.';
    this.card.hide();
    c.events.emit('screen.dip', {});
    this.own = true;
    const far = (): boolean => this.go.stop - this.go.horse > 80;
    this.ride = new Ride(c.player, c.events, {
      behind: 7.2, look: 0.36, above: 0.75,
      speed: () => this.go.v, at: () => this.saddle(), down: () => this.beside(),
      interact: () => far() && this.skip(),
      hint: () => (!this.go.touch ? 'Zu schnell: Die Kinder kommen nicht nach' : far() ? `${prompt('interact')} – gleich vor das Schloss` : ''),
      ended: () => (this.ride = null),
    });
    return null;
  }

  /** Where he stands when he gets off: to the left of the horse, or on his place before the palace. */
  private beside(): Place {
    if (this.go.arrived) return { x: DEF.down.x, z: DEF.down.z, y: this.ground(DEF.down.x, DEF.down.z), heading: compassToHeading(DEF.down.to) };
    const p = this.way.spot(this.go.horse, -1.5);
    return { ...p, y: this.ground(p.x, p.z) };
  }

  /** The rest of the way is left out: a little before the palace it goes on. */
  skip(): void {
    this.c.events.emit('screen.dip', {});
    [this.go.head, this.go.lead] = [this.stop - SHORT, 0];
    this.go.v = this.go.walk = PACE.walk;
  }

  /** Before the palace: the cloak is shared, by the player if he is in the saddle. */
  private share(dt: number, run: EventRun): void {
    if (this.shared || this.cloak || !this.saint || !this.poor) return;
    if ((this.waits += dt) < 1.5) return;
    if (run.phase === 'after' && !this.ride) return;
    const alone = !this.ride;
    this.band.solo('sankt-martin');
    this.cloak = new CloakScene(new Cut(alone), this.c, this.saint, this.poor, () => this.saddle(), this.ground);
  }

  private down(): void {
    this.cloak = null;
    this.shared = true;
    this.band.solo(null);
    const rode = this.ride;
    if (!rode) return;
    const { share } = this.go;
    rode.out();
    this.c.events.emit('toast', { text: share > 0.9 ? 'Alle Kinder sind mitgekommen. Am Feuer gibt es Weckmänner.' : 'Die Letzten kommen gerade um die Ecke. Am Feuer gibt es Weckmänner.', seconds: 5 });
  }

  /** What there is to see, for tests. */
  state(): Record<string, unknown> {
    const { go } = this;
    return { ready: !!this.lot, seen: this.seen, phase: this.run?.phase ?? null, card: this.card.open, rides: !!this.ride, head: go.head, lead: go.lead, v: go.v, walk: go.walk, left: go.stop - go.horse, share: go.share, cut: this.cloak ? { phase: this.cloak.cut.phase, mark: this.cloak.cut.mark, good: this.cloak.cut.good, misses: this.cloak.cut.misses } : null, shared: this.shared, dough: this.table.left, tunes: this.band.ready(), crowd: this.crowds?.weight() };
  }

  end(): void {
    this.cloak?.stop();
    this.cloak = null;
    this.ride?.out();
    this.ride = null;
    this.card.remove();
    this.band.stop();
    this.c.streets.open('martin');
    this.c.askNight('martin', null);
    this.run = null;
    this.steps = null;
    this.byHand = null;
    this.seen = false;
    this.watchers?.drop();
    this.watchers = null;
    if (this.poor) this.c.models.figures.remove(this.poor);
    this.poor = null;
    this.hearth.removeFromParent();
    this.table.root.removeFromParent();
    this.lot?.drop();
    this.lot = null;
    this.lanterns?.drop();
    this.saint?.drop();
    this.horse?.drop();
    if (this.rider) this.c.models.figures.remove(this.rider);
    this.torches?.drop();
    this.prams?.drop();
    this.dressing?.drop();
    this.torches = this.prams = this.dressing = null;
    this.lanterns = this.saint = this.horse = this.rider = null;
    this.fire.out();
    this.fire.root.visible = false;
  }

  /** Pictures: finer people further out. */
  set detail(v: number) {
    if (this.crowds) this.crowds.detail = v;
  }

  /** A still picture: everything photo.ts adds. Never while playing: it makes shader programs. */
  photo(): void {
    if (this.dressing || !this.lot || !this.watchers) return;
    this.dressing = new PhotoDressing([this.lot.root, this.watchers.root], [...this.people, ...this.waiting], this.ground);
    this.root.add(this.dressing.root);
  }

  /** Tests and pictures: the head stands `s` metres along the way (negative: from its end), going `v`. */
  put(s: number, v = 0): { s: number; x: number; z: number; length: number; ready: boolean } {
    this.byHand = { s: s < 0 ? this.way.length + s : s, v };
    const at = this.way.spot(this.byHand.s);
    return { s: this.byHand.s, x: at.x, z: at.z, length: this.way.length, ready: !!this.lot };
  }
}
