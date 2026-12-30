// The church on Kirchplatz and the evening its roof burns (switch `churchFire`).
// The church stands there on every day, in place of the plain block of the baked world; the fire comes with the calendar's day.
// Then the turntable ladder stands beside the nave: whoever takes its nozzle steers the water with the keys for walking.
// The way there is a job (job.ts): from the fire station with the pump engine.
import * as THREE from 'three';
import { prompt } from '../../../core/actions';
import { ladderTruck, pumpEngine } from '../../../vehicles/models/fire-engine';
import { dark, NIGHT_EXPOSURE } from '../../../world/night/dark';
import { fireLight } from '../../../world/night/fire-light';
import { Puffs } from '../../../world/weather/puffs';
import { wx } from '../../../world/weather/uniforms';
import type { EventPart, EventRun } from '../../calendar';
import type { EventContext } from '..';
import { Blaze } from './blaze';
import type { Dressing } from './dressing';
import { churchGeometry, roofGeometry } from './church';
import { fireValues, roofMaterial, wallMaterial } from './church-look';
import { Gear } from './gear';
import type { Unit } from '../../blaulicht/crew';
import { PoliceView } from '../../blaulicht/view';
import { Jet } from './jet';
import { fireJobs, type FireSite } from './job';
import { Monitor, type Drop } from './monitor';
import { firePlace, frameOf, into, out, SECTORS, strikes } from './place';
import { FireSound } from './sound';
import { FULL, RoofFire } from './spread';

/** Metres to the church up to which it is drawn. */
const SEEN = 1500;
/** The night while the roof burns (1 = the usual one): the flames and the blue lights carry the picture. */
const NIGHT = 0.35;
/** The ladder's pose: radians over the level, metres from its foot to the basket. */
const POSE = { lift: 1, out: 23 };
/** Seconds the fire has had when the first engine stands there. */
const HEADSTART = 105;
/** On foot so near to the ladder engine one can take the nozzle. */
const REACH = 7;
/** Metres to the station's mark at which it is offered. */
const AT_STATION = 9;
const EVENT = 'kirchplatz-brand';
/** The vehicle of the job, and its kind. */
const ENGINE = 'loeschfahrzeug';
/** Seconds the card stands before the job begins, and until it goes. */
const CARD = { starts: 3.5, goes: 6.5 };
/** Metres from which one hears the roof burn. */
const HEARD = 260;
/** Half the length and width of the engines that stand there. */
const BODY: Record<'ladder' | 'pump', [number, number]> = { ladder: [4.9, 1.25], pump: [3.9, 1.25] };
const facing = (compass: number): number => (-compass * Math.PI) / 180;

export class ChurchFire implements EventPart {
  readonly root = new THREE.Group();
  readonly values = fireValues();
  private readonly blaze: Blaze;
  private readonly frame = frameOf(firePlace.church);
  /** The night this part asks for now; null = the usual one. */
  private asked: number | null = null;

  private readonly brigade = new THREE.Group();
  private readonly ladder = ladderTruck();
  private readonly pump = pumpEngine();
  private readonly jet: Jet;
  private readonly steam = new Puffs(150, new THREE.Color(4.4, 3, 2.1), [2, 7]);
  private monitor: Monitor | null = null;
  private fire = new RoofFire();
  /** The player has the nozzle. */
  private manned = false;
  private keys = { x: 0, y: 0 };
  private steamDue = 0;
  /** What the water hit last, and how long ago. */
  private struck: { note: string; ago: number; on?: number } = { note: '', ago: 9 };
  private readonly mouth = new THREE.Vector3();
  private time = 0;
  private gear: Gear | null = null;
  private readonly police: PoliceView;
  /** The patrol cars and officers on the ground that is there. */
  private cordon: Unit[] = [];
  private readonly sound: FireSound;
  private run: EventRun | null = null;
  /** The job runs: its own engine stands for the one of the other crew, and it steps the fire. */
  private working = false;
  /** He has asked at the station for that evening. */
  private called = false;
  /** Seconds since the card came; null = there is none. */
  private card: number | null = null;
  /** Pictures only; null while playing. */
  private dressing: Dressing | null = null;

  constructor(private c: EventContext) {
    const { values: v, root, frame } = this;
    root.name = 'church';
    root.position.set(frame.x, frame.y, frame.z);
    root.rotation.y = frame.turn;
    const walls = new THREE.Mesh(churchGeometry(), wallMaterial(v));
    const roof = new THREE.Mesh(roofGeometry(), roofMaterial(v));
    walls.name = 'church walls';
    roof.name = 'church roof';
    for (const m of [walls, roof]) m.userData.shadow = 'both';
    this.blaze = new Blaze(v, wx);
    root.add(walls, roof, this.blaze.group);
    this.jet = new Jet(v, wx.wxLit);
    this.brigade.name = 'fire brigade';
    this.brigade.visible = false;
    this.brigade.add(this.ladder.root, this.pump.root, this.jet.mesh);
    c.scene.add(root, this.brigade, this.steam.mesh);
    // once per picture, also on days without the fire
    walls.onBeforeRender = () => void (v.shown.value = 1 / (1 + (NIGHT_EXPOSURE - 1) * dark.open));

    this.police = new PoliceView(c.scene, c.models, c.world.standAt);
    this.sound = new FireSound(() => c.desk());
    // without the engine from the station there is no water
    c.actions.push((key) => (!this.manned && !c.jobs()?.running && this.byLadder() ? { hint: `${key} – Einsatzleiter fragen`, run: () => this.send() } : null));
    c.events.on('calendar.day', ({ jumped }) => {
      if (jumped && this.called && this.near()) this.card = 0;
      this.called = false;
    });
    c.jobs()?.register(fireJobs({
      place: firePlace.station,
      burns: () => this.run !== null && this.run.phase !== 'after' && (this.card === null || this.card >= CARD.starts),
      near: () => this.near(),
      ask: () => void (this.called = c.calendar()?.offer(EVENT) ?? false),
      // ahead of the mark: on it stands the car he came in
      board: () => {
        const { x, z, facing: to } = firePlace.station.engine;
        return c.jobs()?.board(firePlace.station.id, ENGINE, ENGINE, { x, z, heading: facing(to) }) ?? false;
      },
      site: () => this.site(),
    }));
    c.events.on('input.aim', (a) => {
      if (this.manned) this.keys = { x: a.move.x, y: a.move.y };
    });
    c.events.on('input.decline', () => this.manned && this.leave());
  }

  // ------------------------------------------------------------ the job
  private near(): boolean {
    const at = this.c.jobs()?.at(firePlace.station.id);
    const p = this.c.player.getPosition();
    return !!at && Math.hypot(p.x - at.x, p.z - at.z) < AT_STATION;
  }

  /** Asked at the ladder, without an engine. */
  private send(): void {
    const { x, z, name } = firePlace.station;
    this.c.events.emit('waypoint.ask', { x, z });
    this.c.events.emit('toast', { text: `„Uns fehlt Wasser! In der ${name} steht noch ein Löschfahrzeug, und niemand fährt es.“ Der Wegpunkt ist gesetzt.`, seconds: 7 });
  }

  private site(): FireSite {
    const { c } = this;
    this.fire = new RoofFire();
    this.working = true;
    this.solid();
    c.giveWay(() => {
      if (c.player.mode !== 'car' || !this.inEngine() || !this.working) return null;
      const { x, z } = c.player.getPosition();
      return { x, z, heading: c.player.getHeading() };
    });
    const part = this;
    return {
      fire: this.fire,
      get stands() {
        return part.run !== null;
      },
      spots: { pump: firePlace.pump, hydrant: firePlace.hydrants[0]!, ladder: firePlace.foot },
      inside: () => this.inEngine(),
      hoses: (on) => this.gear?.hoses(on),
      nozzle: (on) => (on ? this.take() : this.leave()),
      get manned() {
        return part.manned;
      },
      pressure: (share) => void (this.monitor && (this.monitor.pressure = share)),
      note: () => this.words(),
      over: () => {
        this.working = false;
        this.gear?.hoses(false);
        if (this.monitor) this.monitor.pressure = 1;
        c.giveWay(null);
        this.solid();
      },
    };
  }

  private inEngine(): boolean {
    return this.c.player.mode === 'car' && this.c.player.drawn().kind === ENGINE;
  }

  /** The card: what comes, and where. Behind it the picture is black while the evening is set up. */
  private announce(dt: number, run: EventRun): void {
    if (this.card === null) return;
    const before = this.card;
    this.card += dt;
    const { events } = this.c;
    if (before === 0) {
      events.emit('input.freeze', { frozen: true, reason: 'church fire' });
      events.emit('screen.black', { on: true, text: run.event.title, lines: ['20. Juni 2007, spät am Abend', 'Der Dachstuhl von St. Peter brennt. Bring das Löschfahrzeug zum Kirchplatz, schließ den Schlauch an und steig in den Korb der Drehleiter.', `Strahl lenken: ${prompt('move')} · Es bleibt nicht viel Zeit.`] });
    }
    if (before < CARD.starts && this.card >= CARD.starts) {
      events.emit('input.freeze', { frozen: false, reason: 'church fire' });
      this.c.jobs()?.start(firePlace.station.id);
      events.emit('input.freeze', { frozen: true, reason: 'church fire' });
    }
    if (this.card < CARD.goes) return;
    this.cardEnds();
  }

  private cardEnds(): void {
    if (this.card === null) return;
    this.card = null;
    this.c.events.emit('screen.black', { on: false });
    this.c.events.emit('input.freeze', { frozen: false, reason: 'church fire' });
  }

  /** What the water does, in a few words. */
  private words(): string {
    return this.struck.ago < 1.5 ? this.struck.note : 'Das Wasser geht vorbei.';
  }

  /** The engines that stand there cannot be walked or driven through. */
  private solid(): void {
    const boxes = this.brigade.visible
      ? ([[this.ladder, 'ladder'], [this.pump, 'pump']] as const).filter(([, id]) => id === 'ladder' || !this.working).map(([e, id]) => {
          const { x, y, z } = e.root.position;
          return { x, z, y0: y, y1: y + 2.8, hx: BODY[id][1], hz: BODY[id][0], rotation: e.root.rotation.y };
        })
      : [];
    for (const u of this.cordon) if (u.kind === 'car') boxes.push({ x: u.x, z: u.z, y0: u.y, y1: u.y + 1.5, hx: 0.95, hz: 2.25, rotation: u.heading });
    this.pump.root.visible = !this.working;
    this.c.player.addObstacles('fire engines', boxes);
  }

  // ------------------------------------------------------------ the engines
  /** Engines on the ground that is there by now; the ladder over the nave. */
  private place(): boolean {
    this.brigade.visible = true;
    const { world } = this.c;
    for (const [engine, at] of [[this.ladder, firePlace.ladder], [this.pump, firePlace.pump]] as const) {
      const y = world.isLoaded(at.x, at.z) ? world.standAt(at.x, at.z) : null;
      if (y === null) return (this.brigade.visible = false);
      engine.root.position.set(at.x, y, at.z);
      engine.root.rotation.y = facing(at.facing);
    }
    const { cars, officers } = firePlace.police;
    this.cordon = [...cars, ...officers].map((s, i): Unit => ({
      id: `church-fire-${i}`, kind: i < cars.length ? 'car' : 'foot', x: s.x, y: world.standAt(s.x, s.z) ?? this.frame.y, z: s.z, heading: facing(s.facing),
      speed: 0, steer: 0, rolled: 0, sees: false, blue: true, look: i % 2 ? 'older' : 'young',
    }));
    // the ladder leans towards the middle of the nave
    const [tx, , tz] = out(this.frame, 0, 0, -4);
    const at = firePlace.ladder;
    const heading = Math.atan2(-(tx - at.x), -(tz - at.z));
    this.ladder.set(heading - facing(at.facing), POSE.lift, POSE.out);
    this.brigade.updateMatrixWorld(true);
    const [mx, , mz] = out(this.frame, 0, 0, 2);
    this.ladder.mouth.getWorldPosition(this.mouth);
    this.monitor ??= new Monitor(Math.atan2(-(mx - this.mouth.x), -(mz - this.mouth.z)));
    if (!this.gear) {
      this.gear = new Gear(this.c.models.figures, (x, z) => world.standAt(x, z) ?? this.frame.y);
      this.c.scene.add(this.gear.group);
    }
    this.solid();
    return true;
  }

  private byLadder(): boolean {
    if (!this.brigade.visible || !this.monitor || this.c.player.mode !== 'foot') return false;
    const [p, at] = [this.c.player.getPosition(), firePlace.ladder];
    return Math.hypot(p.x - at.x, p.z - at.z) < REACH;
  }

  /** Up in the basket: the keys for walking push the nozzle. */
  take(): void {
    if (this.manned || !this.monitor) return;
    const { player, events } = this.c;
    this.manned = true;
    this.monitor.open = true;
    this.keys = { x: 0, y: 0 };
    player.setInputMode('arcade');
    events.emit('screen.dip', {});
    events.emit('arcade.start', { id: 'kirchplatz-brand', name: 'Strahlrohr', world: true, rule: 'Das Wasser kommt später an, als du lenkst. Geh dahin, wo es am hellsten brennt.', keys: [`${prompt('move')} – Strahl lenken`, `${prompt('decline')} – absteigen`] });
  }

  leave(): void {
    if (!this.manned) return;
    const { player, events } = this.c;
    this.manned = false;
    if (this.monitor) this.monitor.open = false;
    player.setCamera(null);
    player.setInputMode('normal');
    if (!this.working) events.emit('arcade.close', {});
  }

  // ------------------------------------------------------------ the water
  private hit(d: Drop): boolean {
    const [x, y, z] = into(this.frame, d.x, d.y, d.z);
    if (y < 0) return true;
    const on = strikes(x, y, z);
    if (!on) return false;
    // it counts for whoever steers; for a picture it only flies
    const amount = this.manned ? FULL * (this.monitor?.pressure ?? 1) : 0;
    let hot = 0;
    if ('sector' in on) {
      hot = this.fire.heat[on.sector]!;
      this.fire.water(on, amount);
      this.struck = { on: on.sector, note: hot > 0.5 ? 'Treffer! Drauf bleiben.' : hot > 0.08 ? 'Der Abschnitt gibt nach.' : 'Hier ist es aus. Weiter zum nächsten!', ago: 0 };
    } else if ('tower' in on) {
      this.fire.water(on, amount);
      this.struck = { note: 'Der Turm wird nass. Das hält ihn.', ago: 0 };
    } else this.struck = { note: 'Zu kurz. Höher halten!', ago: 0 };
    // steam where it is hot, spray where it is not
    if ((this.steamDue -= 0.06) <= 0) {
      this.steamDue = hot > 0.3 ? 0.05 : 0.14;
      const r = (): number => Math.random() - 0.5;
      const up = 0.6 + 4.2 * hot;
      this.steam.add({ x: d.x + r() * 4.5, y: d.y + 0.4 + r() * 0.8, z: d.z + r() * 4.5 }, [r() * 2.6 + this.blaze.wind.value.x * 1.2, up * (0.6 + Math.random()), r() * 2.6 + this.blaze.wind.value.y * 1.2], hot > 0.1 ? 2.4 + Math.random() * 1.8 : 1.1, hot > 0.1 ? 1.2 : 0.7, hot > 0.1 ? 5 + Math.random() * 5 : 2.4, hot > 0.1 ? 0.2 : 0.16);
    }
    return true;
  }

  /** The eye over the shoulder of whoever holds the nozzle: the arc and where it lands are both in the picture. */
  private view(m: Monitor): void {
    const [s, c] = [Math.sin(m.heading), Math.cos(m.heading)];
    const { x, y, z } = this.mouth;
    this.c.player.setCamera({ x: x + s * 8 + c * 2.4, y: y + 3, z: z + c * 8 - s * 2.4, heading: m.heading + 0.06, pitch: 0.04 + (m.pitch - 0.6) * 0.3, fov: 66 });
  }

  // ------------------------------------------------------------ the evening
  private night(level: number | null): void {
    if (level === this.asked) return;
    this.asked = level;
    this.c.events.emit('look.night', { who: 'churchFire', level });
  }

  begin(run: EventRun): void {
    this.run = run;
    this.fire = new RoofFire();
    for (let t = 0; t < HEADSTART; t += 0.25) this.fire.step(0.25);
    this.update(0, run);
  }

  update(dt: number, run: EventRun): void {
    const { values: v, frame, c, fire } = this;
    this.time += dt;
    this.announce(dt, run);
    v.time.value = (v.time.value + dt) % 5000;
    v.dark.value = dark.value;
    this.night(run.here && run.phase !== 'after' ? NIGHT : null);
    const eye = c.camera.position;
    this.root.visible = Math.hypot(eye.x - frame.x, eye.z - frame.z) < SEEN;
    if (!this.brigade.visible || !this.monitor) this.place();

    // without the player the crews hold it as it is
    if (this.manned && !this.working) fire.step(dt);
    for (let i = 0; i < SECTORS; i++) {
      v.heat.value[i] = fire.heat[i]!;
      v.wet.value[i] = fire.wet[i]!;
      v.gone.value[i] = Math.min(1, (1 - fire.wood[i]!) * 1.25);
    }
    const t = v.time.value;
    const all = fire.heat.reduce((a, b) => a + b, 0) / SECTORS;
    const flicker = 1 + 0.07 * Math.sin(t * 5.1) + 0.05 * Math.sin(t * 9.3 + 1.7) + 0.05 * Math.sin(t * 17.7 + 3 * Math.sin(t * 2.9));
    fireLight.set(...out(frame, 0, 39, -2), 1.25 * all ** 0.7 * flicker * (0.15 + 0.85 * dark.value), 210);

    if (this.brigade.visible) this.fight(dt, all);
    this.police.update(this.brigade.visible ? this.cordon : [], dt, eye);
    const far = Math.hypot(eye.x - frame.x, eye.z - frame.z);
    this.sound.update(dt, this.working && this.inEngine() ? 1 : 0, all * Math.max(0, 1 - far / HEARD) ** 1.5, this.manned && this.monitor ? this.monitor.pressure : 0);
    this.steam.update(dt);
  }

  private fight(dt: number, all: number): void {
    const { monitor: m, ladder, pump, jet, frame, time } = this;
    if (!m) return;
    ladder.blink(true, time);
    if (pump.root.visible) pump.blink(true, time + 0.31);
    const at = ladder.root.position;
    fireLight.blue(at.x, at.y + 3.2, at.z - 3, time * 7.5, 1.5 * (0.2 + 0.8 * dark.value), 75);
    ladder.mouth.getWorldPosition(this.mouth);
    const wind = this.blaze.wind.value;
    const gust = 1 + 0.6 * Math.sin(time * 0.37) + 0.35 * Math.sin(time * 1.13 + 2);
    this.struck.ago += dt;
    m.step(dt, this.keys, this.mouth, { x: wind.x * gust, z: wind.y * gust }, (d) => this.hit(d));
    ladder.aim(m.heading - ladder.root.rotation.y, m.pitch);
    ladder.root.updateMatrixWorld(true);
    ladder.mouth.getWorldPosition(this.mouth);
    jet.update(m, this.mouth);
    jet.fireAt.value.set(...out(frame, 0, 30, -4));
    jet.fireHot.value = all;
    if (!this.manned) return;
    this.view(m);
    if (this.working) return; // the job has the panel
    const saved = this.fire.saved();
    this.c.events.emit('arcade.state', {
      countdown: null, score: 0, left: 0, total: 0, crosshair: false, cover: 0,
      bars: [
        { id: 'fire-heat', label: 'Feuer', value: all, text: `${Math.round(all * 100)} %`, alarm: all > 0.6 },
        { id: 'fire-roof', label: 'Dach', value: saved.roof, text: `${Math.round(saved.roof * 100)} %`, alarm: saved.roof < 0.3 },
        { id: 'fire-tower', label: 'Turm', value: saved.tower, text: `${Math.round(saved.tower * 100)} %`, alarm: saved.tower < 0.6 },
      ],
      note: this.words(),
    });
  }

  end(): void {
    this.run = null;
    this.cardEnds();
    this.leave();
    this.sound.update(0, 0, 0, 0);
    this.gear?.dispose();
    this.gear = null;
    this.night(null);
    this.values.heat.value.fill(0);
    this.values.gone.value.fill(0);
    this.values.wet.value.fill(0);
    this.brigade.visible = false;
    this.police.update([], 0, this.c.camera.position);
    this.cordon = [];
    this.solid();
    for (const d of this.monitor?.drops ?? []) d.age = -1;
    fireLight.set(0, 0, 0, 0);
    fireLight.blue(0, 0, 0, 0, 0);
  }

  /** For pictures and tests: water on, the nozzle there (radians: beside the middle, over the level). */
  pose(side: number, pitch: number): void {
    const m = this.monitor;
    if (!m) return;
    m.open = true;
    m.heading = m.middle + side;
    m.pitch = pitch;
  }

  /** For pictures: hoses, crews, onlookers and the rest round the fire. Call it when the engines stand; `false` takes them away. */
  async dress(on = true): Promise<boolean> {
    if (on && !this.dressing) {
      const { Dressing } = await import('./dressing');
      const { world, models, scene } = this.c;
      this.dressing = new Dressing(models.figures, (x, z) => world.standAt(x, z) ?? this.frame.y, this.frame, this.values);
      scene.add(this.dressing.group);
      await this.dressing.ready;
    }
    if (this.dressing) this.dressing.group.visible = on;
    this.pump.open(on);
    this.gear?.hoses(on);
    return on;
  }

  /** For tests: what burns and what still stands. */
  state(): Record<string, unknown> {
    return { manned: this.manned, working: this.working, card: this.card, people: this.gear?.people ?? 0, stiff: this.gear?.stiff ?? [], stands: this.brigade.visible, heat: [...this.fire.heat].map((h) => +h.toFixed(2)), saved: this.fire.saved(), note: this.struck, nozzle: this.monitor && { side: this.monitor.heading - this.monitor.middle, pitch: this.monitor.pitch }, mouth: this.mouth.toArray() };
  }
}
