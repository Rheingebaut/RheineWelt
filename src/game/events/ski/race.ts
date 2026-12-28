// The player's own race: he pushes in the rhythm, lies down at the range, shoots at five discs and skis his penalty loops. The rules are in
// rules.ts; here is what one sees, hears and presses. He moves on the track through a mover of his own (`Player.mover`).
import { streetOf } from '../../../world/lids';
import { prompt } from '../../../core/actions';
import type { Suit } from './suits';
import type { GameEvents } from '../../../core/events';
import type { CameraPose } from '../../../core/types';
import type { Mover } from '../../../player/player';
import type { EventContext } from '..';
import type { Work } from './build';
import type { SkiPlan } from './plan';
import { BREATH, Race, Shooting, Skiing, clockOf, type Length, type Push, type RivalDef, type Runner } from './rules';
import type { SkierState, Technique } from './skier';

export interface Heights {
  /** Height of the snow, and metres up per metre, at `s` metres along the track. */
  top(s: number): number;
  climb(s: number): number;
}
interface Shown {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** He has got to where he belongs. */
  there: boolean;
  phase: number;
}
export interface Result {
  length: Length;
  place: number;
  table: ReturnType<Race['table']>;
}

/** The player's lane is in the middle; the others by their numbers. */
const LANES = [3, 0, 1, 2, 4, 5, 6, 7];
export const MINE = [0xf2f2ee, 0xc4171f, 0xc4171f] as const;
const COUNT = 3;
/** Seconds to look through the sight and away from it. */
const SIGHTS = 0.8;
/** Metres on the target a radian of the mouse moves the rifle, and a key a second. */
const MOUSE = 0.9;
const KEYS = 0.4;
const FOV = 58;
const SCOPE = 1.9;
const WEST = Math.PI / 2;

export class SkiRun implements Mover {
  readonly race: Race;
  readonly ski = new Skiing();
  shooting: Shooting | null = null;
  private shown: Shown[];
  private count = COUNT + 0.6;
  private aim: GameEvents['input.aim'] | null = null;
  private wanted: Push[] = [];
  private legs = { left: false, right: false };
  private fire = false;
  /** 0 = behind him, 1 = through the sight. */
  private scope = 0;
  private yaw: number | null = null;
  private note = '';
  private noteFor = 0;
  private after = 0;
  private off: (() => void)[];
  private at = { x: 0, y: 0, z: 0 };

  /** How far left of the middle the others ski, metres (negative). */
  private get edge(): number {
    return 0.6 - this.plan.place.width / 2;
  }

  constructor(
    private c: EventContext, private plan: SkiPlan, private work: Work, private heights: Heights, title: string, length: Length, rivals: readonly RivalDef[],
    private suits: readonly Suit[], private changed: (lane: number, disc: number | null, prone: boolean) => void, private ended: (r: Result | null) => void,
  ) {
    this.race = new Race(plan, length, rivals);
    this.shown = this.race.runners.map((r) => ({ ...this.place(r), there: true, phase: Math.random() }));
    const { events, player } = c;
    this.off = [events.on('input.aim', (a) => this.hear(a)), events.on('input.decline', () => this.finish(null))];
    player.mover?.stop();
    player.mover = this;
    player.setInputMode('arcade');
    events.emit('hud.quiet', { on: true });
    events.emit('arcade.start', {
      id: 'ski', name: `${title}: ${length.name}`, rule: 'Links, rechts im Takt. Ruhiger Puls trifft besser.',
      keys: ['A / D – links, rechts abstoßen', `${prompt('fire')} – Doppelstock, am Stand: Schuss`, 'S – Abfahrtshocke', `${prompt('holdBreath')} – Luft anhalten`, `${prompt('decline')} – aufgeben`], world: true,
    });
    this.follow(1);
  }

  /** The player's skier on the track, null at the range. */
  get where(): { x: number; z: number } | null {
    return this.race.me.stage === 'range' ? null : this.at;
  }

  // ---------------------------------------------------------------- keys
  private hear(a: GameEvents['input.aim']): void {
    const [left, right] = [a.legs?.left || a.move.x < -0.5, a.legs?.right || a.move.x > 0.5];
    if (left && !this.legs.left) this.wanted.push('left');
    if (right && !this.legs.right) this.wanted.push('right');
    if (a.primary) this.wanted.push('both');
    this.fire ||= a.primary;
    this.legs = { left, right };
    if (this.shooting) {
      // looking moves add up until the next step
      const before = this.aim;
      this.aim = before ? { ...a, dx: before.dx + a.dx, dy: before.dy + a.dy } : a;
    } else this.aim = a;
  }

  // ---------------------------------------------------------------- each picture
  update(dt: number): void {
    const { race, ski } = this;
    const { me } = race;
    this.noteFor -= dt;
    if (this.count > 0) {
      this.count -= dt;
      this.wanted = [];
      if (this.count <= 0) this.sound('ui_confirm', 1);
    } else {
      for (let left = dt; left > 1e-6; left -= 1 / 30) {
        const h = Math.min(left, 1 / 30);
        race.step(h, (d) => this.heights.climb(this.plan.start + d));
        this.skis(me, h);
      }
      this.range(me, dt);
      this.others(dt);
    }
    this.fire = false;
    this.wanted = [];
    if (this.aim) this.aim = { ...this.aim, dx: 0, dy: 0 };
    race.runners.forEach((r, i) => this.show(r, this.shown[i]!, dt));
    this.at = { x: this.shown[0]!.x, y: this.shown[0]!.y, z: this.shown[0]!.z };
    if (me.stage === 'done' && (this.after += dt) > 3) return this.finish({ length: race.length, place: race.place(), table: race.table() });
    this.follow(dt);
    this.tell(me, ski);
  }

  private skis(me: Runner, dt: number): void {
    const { ski, race } = this;
    const going = me.stage === 'ski' || me.stage === 'penalty';
    ski.tuck = going && (this.aim?.move.y ?? 0) < -0.5;
    if (going) for (const p of this.wanted.splice(0)) {
      const q = ski.push(p);
      this.sound('step_snow_run', 0.35 + 0.4 * q);
    }
    ski.step(dt, me.stage === 'ski' ? this.heights.climb(this.plan.start + me.d) : 0);
    if (me.stage === 'range') ski.v = Math.max(0, ski.v - 6 * dt);
    me.v = ski.v;
    if (!going) return;
    const { loops, stage } = me;
    race.move(ski.v * dt);
    if (stage === 'penalty' && me.loops < loops) this.say(me.loops ? `Noch ${me.loops} ${me.loops === 1 ? 'Runde' : 'Runden'}` : 'Strafrunden geschafft');
  }

  private range(me: Runner, dt: number): void {
    if (me.stage !== 'range') {
      this.scope = Math.max(0, this.scope - dt / SIGHTS);
      return;
    }
    const bout = this.race.length.bouts[me.misses.length]!;
    const lane = LANES[0]!;
    if (!this.shooting) {
      this.scope = Math.max(0, this.scope - dt / SIGHTS);
      if (!this.shown[0]!.there || me.t < 2.2) return;
      this.shooting = new Shooting(bout, this.ski.pulse, Math.random() * 6);
      this.changed(lane, null, bout === 'prone');
      return;
    }
    const s = this.shooting;
    if (s.done) {
      if ((this.after += dt) < 1.1) return; // he sees the last disc fall
      this.after = 0;
      const { missed } = s;
      this.shooting = null;
      this.ski.pulse = Math.max(0.4, this.ski.pulse - s.time * 0.01);
      this.race.leaveRange(missed);
      this.say(missed ? `${missed} ${missed === 1 ? 'Fehler: eine Strafrunde' : `Fehler: ${missed} Strafrunden`}` : 'Alles getroffen!');
      return;
    }
    this.scope = Math.min(1, this.scope + dt / SIGHTS);
    const a = this.aim;
    s.step(dt, (a?.dx ?? 0) * MOUSE + (a?.move.x ?? 0) * KEYS * dt, -(a?.dy ?? 0) * MOUSE + (a?.move.y ?? 0) * KEYS * dt, a?.hold ?? false);
    if (!this.fire || this.scope < 1) return;
    const hit = s.fire();
    if (hit === null) return;
    this.crack(1);
    if (hit === 'miss') this.say('Daneben', 0.9);
    else {
      this.changed(lane, hit, bout === 'prone');
      this.sound('pellet_metal', 0.6);
    }
  }

  /** The discs of the rivals fall when their time has come. */
  private others(dt: number): void {
    this.race.runners.forEach((r, i) => {
      if (!r.def || r.stage !== 'range') return;
      const prone = this.race.length.bouts[r.misses.length] === 'prone';
      if (r.t < dt * 1.5) this.changed(LANES[i]!, null, prone);
      r.plan.forEach((p, k) => {
        if (r.t < p.at || r.t - dt >= p.at) return;
        this.crack(0.25);
        if (p.hit) this.changed(LANES[i]!, k, prone);
      });
    });
    // whoever is faster goes round whoever is slower
    const on = this.race.runners.filter((r) => r.stage === 'ski');
    for (const r of on) {
      let want = ((r.lane % 3) - 1.4) * 1.2;
      for (const o of on) if (o !== r && o.d > r.d && o.d - r.d < 7 && Math.abs(o.u - want) < 1.1) want = o.u > 0 ? o.u - 1.5 : o.u + 1.5;
      r.u += Math.max(-1.3 * dt, Math.min(1.3 * dt, Math.max(this.edge, Math.min(-this.edge, want)) - r.u));
    }
  }

  // ---------------------------------------------------------------- where everybody is
  private place(r: Runner): { x: number; y: number; z: number; heading: number } {
    const { plan, work } = this;
    const { range } = plan.place;
    if (r.stage === 'range') return { x: range.mats, y: work.floor + 0.05, z: range.lanes[LANES[r.lane % LANES.length]!]!, heading: WEST };
    if (r.stage === 'penalty') {
      const p = plan.penalty.at(plan.penalty.near(...plan.place.penalty.gate).s + r.round);
      return { x: p.x, y: work.penaltyTop[0]!, z: p.z, heading: Math.atan2(-p.dx, -p.dz) };
    }
    const s = plan.start + r.d + (r.stage === 'done' ? Math.min(40, r.t * 5) : 0);
    const p = plan.loop.at(s, r.u);
    return { x: p.x, y: this.heights.top(s), z: p.z, heading: Math.atan2(-p.dx, -p.dz) };
  }

  /** Between the track, the mats and the penalty loop he glides over; else he is where the rules have him. */
  private show(r: Runner, s: Shown, dt: number): void {
    const p = this.place(r);
    const [dx, dz] = [p.x - s.x, p.z - s.z];
    const far = Math.hypot(dx, dz);
    const step = (Math.max(r.v, 3) + 4) * dt;
    if (far <= Math.max(0.8, step + r.v * dt)) Object.assign(s, p, { there: true });
    else {
      const k = step / far;
      Object.assign(s, { x: s.x + dx * k, y: s.y + (p.y - s.y) * k, z: s.z + dz * k, heading: Math.atan2(-dx, -dz), there: false });
    }
    const beat = 2 * Math.max(0.5, 0.74 - 0.017 * r.v);
    s.phase = (s.phase + dt / beat) % 1;
  }

  /** All that are to be drawn; the player not while one looks through his sight. */
  skiers(): SkierState[] {
    const out: SkierState[] = [];
    this.race.runners.forEach((r, i) => {
      const s = this.shown[i]!;
      if ((!r.def && this.scope > 0.35) || (r.def && r.stage === 'done' && r.t > 8)) return;
      const at = this.plan.start + r.d;
      const climb = r.stage === 'ski' ? this.heights.climb(at) : 0;
      let technique: Technique = 'skate';
      let { phase } = s;
      if (r.stage === 'range' && s.there) technique = r.def && r.t > r.plan[4]!.at + 1.5 ? 'stand' : this.race.length.bouts[r.misses.length] === 'prone' ? 'prone' : 'aim';
      else if (r.stage === 'wait' || this.count > 0) technique = 'stand';
      else if (!r.def && s.there) {
        const { ski } = this;
        const part = Math.min(0.98, ski.since / ski.beat(ski.last ?? 'left'));
        technique = ski.tuck ? 'tuck' : ski.v < 0.4 && ski.since > 1.5 ? 'stand' : ski.last === 'both' ? 'pole' : 'skate';
        phase = technique === 'pole' ? part : (ski.last === 'right' ? 0.5 : 0) + part / 2;
      } else if (r.def) technique = climb < -0.03 ? 'tuck' : r.stage === 'ski' && Math.floor(at / 60 + r.lane) % 4 === 0 && climb < 0.02 ? 'pole' : 'skate';
      out.push({ x: s.x, y: s.y, z: s.z, heading: s.heading, pitch: Math.atan(climb), technique, phase, effort: r.def ? 1 : 0.6 + 0.4 * this.ski.quality, colours: r.def?.colours ?? MINE, number: this.suits[i]!.number, suit: i });
    });
    return out;
  }

  // ---------------------------------------------------------------- the picture
  private follow(dt: number): void {
    const s = this.shown[0]!;
    const turn = this.yaw === null ? 0 : Math.atan2(Math.sin(s.heading - this.yaw), Math.cos(s.heading - this.yaw));
    this.yaw = this.yaw === null ? s.heading : this.yaw + turn * Math.min(1, dt * 3.2);
    const h = this.yaw;
    const behind: CameraPose = { x: s.x + Math.sin(h) * 5.4, y: s.y + 2.35, z: s.z + Math.cos(h) * 5.4, heading: h, pitch: -0.13, fov: FOV };
    const k = this.scope * this.scope * (3 - 2 * this.scope);
    if (k <= 0 || !this.shooting) return this.c.player.setCamera(behind);
    const { range } = this.plan.place;
    const { sight, bout } = this.shooting;
    const z = range.lanes[LANES[0]!]!;
    const eye = { x: range.mats - 1.6, y: this.work.floor + (bout === 'prone' ? 0.45 : 1.5), z };
    const way = { x: range.targets - eye.x, y: this.work.floor + 1.05 + sight.y - eye.y, z: -sight.x };
    const through: CameraPose = { ...eye, heading: Math.atan2(-way.x, -way.z), pitch: Math.atan2(way.y, Math.hypot(way.x, way.z)), fov: SCOPE };
    if (k >= 1) return this.c.player.setCamera(through);
    const mix = (a: number, b: number): number => a + (b - a) * k;
    const round = Math.atan2(Math.sin(through.heading - h), Math.cos(through.heading - h));
    this.c.player.setCamera({ x: mix(behind.x, through.x), y: mix(behind.y, through.y), z: mix(behind.z, through.z), heading: h + round * k, pitch: mix(behind.pitch, through.pitch), fov: FOV * (SCOPE / FOV) ** k });
  }

  private tell(me: Runner, ski: Skiing): void {
    const { race, shooting: s } = this;
    const beat = ski.beat();
    const now = Math.abs(ski.since - beat) < 0.12;
    const time = Math.max(0, race.time - (race.length.gaps ? 0 : me.from));
    const lap = Math.min(race.length.laps, Math.max(1, Math.floor(me.d / race.marks.lap) + 1));
    const toRange = race.toRange(me);
    let note = this.noteFor > 0 ? this.note : '';
    if (!note) {
      if (me.stage === 'wait') note = `Dein Start in ${Math.max(0, Math.ceil(me.from - race.time))} s`;
      else if (s) note = s.done ? '' : s.breath < 0.5 ? 'Luft holen' : s.ready ? '' : 'Repetieren';
      else if (me.stage === 'range') note = race.length.bouts[me.misses.length] === 'prone' ? 'Liegend: hinlegen, ruhig werden' : 'Stehend: Stöcke weg, ruhig werden';
      else if (me.stage === 'penalty') note = `Strafrunde, noch ${me.loops}`;
      else if (toRange !== null && toRange < 90) note = `Schießstand in ${Math.round(toRange / 10) * 10} m: Tempo raus, Puls runter`;
      else if (me.stage === 'done') note = `Platz ${race.place()}`;
    }
    const bars: GameEvents['arcade.state']['bars'] = [
      { id: 'place', label: 'Platz', value: 0, text: `${race.place()} / ${race.runners.length}` },
      { id: 'time', label: 'Zeit', value: 0, text: clockOf(time) },
      { id: 'lap', label: 'Runde', value: Math.min(1, me.d / race.goal), text: `${lap} von ${race.length.laps}` },
      { id: 'pulse', label: 'Puls', value: s ? ski.pulse : ski.pulse, text: String(ski.beats), alarm: ski.pulse > 0.8 },
    ];
    if (s) bars.push({ id: 'breath', label: 'Atem', value: s.breath / BREATH, alarm: s.breath < 1 });
    else bars.push(
      { id: 'beat', label: 'Takt', value: Math.min(1, ski.since / beat), text: now ? 'JETZT' : ski.quality > 0.6 && ski.since < 0.35 ? 'gut' : '' },
      { id: 'strength', label: 'Kraft', value: ski.strength, alarm: ski.strength < 0.2 },
      { id: 'speed', label: 'Tempo', value: Math.min(1, ski.v / 11), text: `${Math.round(ski.v * 3.6)} km/h` },
    );
    this.c.events.emit('arcade.state', {
      countdown: this.count > 0 ? Math.min(COUNT, Math.ceil(this.count)) : null, score: 0, left: s ? 5 - s.shots : 0, total: s ? 5 : 0, crosshair: !!s && this.scope >= 1, cover: 0, bars, note,
    });
  }

  private say(text: string, seconds = 2.5): void {
    this.note = text;
    this.noteFor = seconds;
  }

  // ---------------------------------------------------------------- sounds
  private sound(name: string, gain: number): void {
    this.c.events.emit('sound.play', { name, gain });
  }

  /** A small-bore rifle in the open: a short dry crack, made here. */
  private crack(gain: number): void {
    const d = this.c.desk();
    if (!d) return;
    const { ctx } = d;
    const n = Math.round(ctx.sampleRate * 0.12);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.exp((-i / n) * 14);
    const [from, high, level] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    from.buffer = b;
    high.type = 'highpass';
    high.frequency.value = 900;
    level.gain.value = 0.35 * gain;
    from.connect(high).connect(level).connect(d.effects);
    from.start();
  }

  // ---------------------------------------------------------------- the mover
  fixedUpdate(): void {
    const { walker } = this.c.player;
    if (!walker) return;
    walker.carry(this.at);
    walker.heading = this.shown[0]!.heading;
  }
  render(): void {}
  speed(): number {
    return this.ski.v;
  }
  pace(): number {
    return 0;
  }
  land(): void {
    this.finish(null);
  }
  stop(): void {
    this.finish(null);
  }
  saveSpot(): { x: number; z: number } {
    return beside(this.plan);
  }
  landingSpot(): { x: number; y: number; z: number } {
    const p = beside(this.plan);
    return { ...p, y: streetOf(this.c.world)(p.x, p.z) ?? this.at.y };
  }

  /** Puts the player back behind the barrier at the start; null = he gave up. */
  finish(result: Result | null): void {
    if (!this.off.length) return;
    for (const f of this.off.splice(0)) f();
    const { player, events } = this.c;
    if (player.mover === this) player.mover = null;
    events.emit('arcade.close', {});
    events.emit('hud.quiet', { on: false });
    events.emit('screen.dip', {});
    player.setInputMode('normal');
    player.setCamera(null);
    const p = beside(this.plan);
    player.teleport(p.x, p.z, p.heading);
    this.ended(result);
  }
}

/** Where one stands at the start: behind the barrier on the right, looking at the track. */
export function beside(plan: SkiPlan): { x: number; z: number; heading: number } {
  const p = plan.loop.at(plan.start, plan.place.width / 2 + 1.8);
  return { x: p.x, z: p.z, heading: Math.atan2(-p.dx, -p.dz) + Math.PI / 2 };
}

