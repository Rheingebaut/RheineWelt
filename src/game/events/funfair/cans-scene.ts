// The can booth on the screen: he stands at the counter, his hand sways, the ball flies, the cans fall. Rules: cans.ts.
import * as THREE from 'three';
import { prompt } from '../../../core/actions';
import { formatEuro, toCents } from '../../../core/money';
import { Shape } from '../../../world/riverside/shape';
import { Sight } from '../feasts/bird';
import type { EventContext } from '..';
import { ball, can } from './booths';
import { SHELF } from './booths-size';
import { CAN, Cans, CANS, MIDDLE, payOut, type Prices } from './cans';
import { at, GROUND, type Stand } from './plan';

/** Seconds a ball is on its way, and until the next one is in the hand. */
const FLIES = 0.34;
const RESTS = 0.55;
/** Seconds the result stands before one can go on. */
const SHOWS = 0.9;
/** Metres from the counter to the eyes, and their height. */
const STANDS = 1.15;
const EYES = 1.66;
/** Metres in the plane of the cans per radian of the mouse. */
const HAND = 3;
const FOV = 25;

interface Falling {
  v: THREE.Vector3;
  spin: THREE.Vector3;
}

export class CansScene {
  readonly root = new THREE.Group();
  private cans: THREE.Mesh[] = [];
  /** All of them in one drawing while nobody plays. */
  private pile: THREE.Mesh;
  private ball: THREE.Mesh;
  private falling = new Map<number, Falling>();
  private game = new Cans();
  private sight = new Sight();
  private hand = { dx: 0, dy: 0, hold: false, fired: false };
  private flight: { t: number; x: number; y: number } | null = null;
  private rest = 0;
  private note = '';
  private paid = false;
  private off: (() => void)[] = [];
  playing = false;

  /** `wonToday` and `won`: the large prize is paid once a day. */
  constructor(private c: EventContext, private q: Stand, private prices: Prices, private wonToday: () => boolean, private won: () => void, material: THREE.Material) {
    const tin = new Shape();
    can(tin, CAN.r, CAN.h);
    const g = tin.geometry();
    const round = new Shape();
    ball(round);
    this.cans = CANS.map(() => new THREE.Mesh(g, material));
    this.ball = new THREE.Mesh(round.geometry(), material);
    this.ball.visible = false;
    const all = new Shape();
    for (const q of CANS) {
      all.warp = ([x, y, z]) => [x + q.x, y + SHELF.y + q.y, z + SHELF.w];
      can(all, CAN.r, CAN.h);
    }
    this.pile = new THREE.Mesh(all.geometry(), material);
    for (const o of [...this.cans, this.ball, this.pile]) {
      o.userData.shadow = 'none';
      this.root.add(o);
    }
    this.root.name = 'cans';
    this.root.position.set(q.x, GROUND, q.z);
    this.root.rotation.y = q.heading + Math.PI;
    this.stack();
  }

  private stack(): void {
    this.game = new Cans();
    this.falling.clear();
    this.flight = null;
    this.ball.visible = false;
    this.pile.visible = !this.playing;
    this.cans.forEach((o, i) => {
      o.visible = this.playing;
      o.position.set(CANS[i]!.x, SHELF.y + CANS[i]!.y, SHELF.w);
      o.rotation.set(0, i * 1.7, 0);
    });
  }

  get price(): number {
    return toCents(this.prices.price);
  }

  /** Pays and begins; otherwise says why not. */
  begin(): void {
    const { c } = this;
    if (this.playing) return;
    if (!this.pay()) return;
    this.playing = true;
    c.events.emit('screen.dip', {});
    c.player.setInputMode('arcade');
    c.events.emit('hud.quiet', { on: true });
    c.events.emit('arcade.start', {
      id: 'dosen', name: 'Dosenwerfen', rule: 'Drei Bälle, sechs Dosen. Nur wer alle abräumt, bekommt etwas.',
      keys: [`${prompt('fire')} – werfen`, `${prompt('holdBreath')} – Luft anhalten, dann zittert die Hand weniger`, `${prompt('decline')} – aufhören`], world: true,
    });
    this.off = [
      c.events.on('input.aim', ({ dx, dy, primary, hold }) => {
        this.hand.dx += dx;
        this.hand.dy += dy;
        this.hand.hold = hold;
        this.hand.fired ||= primary;
      }),
      c.player.input.onAction('decline', () => this.stop()),
    ];
    this.round();
  }

  private pay(): boolean {
    const ok = this.c.pay(this.price, this.q.name);
    if (!ok) this.c.events.emit('toast', { text: `Drei Bälle kosten ${formatEuro(this.price)}. So viel hast du nicht.` });
    return ok;
  }

  private round(): void {
    this.stack();
    this.sight = new Sight();
    this.hand = { dx: 0, dy: 0, hold: false, fired: false };
    this.rest = RESTS;
    this.paid = false;
    this.note = this.wonToday() ? 'Den großen Preis hattest du heute schon. Beim Abräumen gibt es das Geld zurück.' : `Räum alle ab: ${formatEuro(toCents(this.prices.prize))}.`;
    this.look();
  }

  /** Where the hand points now, in the plane of the cans. */
  get aim(): [number, number] {
    const [x, y] = this.sight.aim;
    return [x, y + MIDDLE];
  }

  private throwIt(): void {
    const [x, y] = this.aim;
    this.flight = { t: 0, x, y };
    this.c.events.emit('sound.play', { name: 'cloth', gain: 0.5 });
  }

  private lands(x: number, y: number): void {
    const down = this.game.throw(x, y);
    for (const i of down) {
      const side = CANS[i]!.x - x;
      this.falling.set(i, { v: new THREE.Vector3(side * 9 + (Math.random() - 0.5) * 0.6, 0.9 + Math.random() * 0.9, -1.6 - Math.random()), spin: new THREE.Vector3(-6 - Math.random() * 6, Math.random() * 4, (Math.random() - 0.5) * 9) });
    }
    if (down.length) this.c.events.emit('sound.play', { name: 'kerb_bump', gain: 0.7 });
    const { fallen, left, done } = this.game;
    this.rest = done ? SHOWS : RESTS;
    if (!done) this.note = down.length ? `${down.length === 1 ? 'Eine Dose' : `${down.length} Dosen`}! Noch ${CANS.length - fallen} stehen, noch ${left === 1 ? 'ein Ball' : `${left} Bälle`}.` : `Daneben. Noch ${left === 1 ? 'ein Ball' : `${left} Bälle`}.`;
  }

  private finish(): void {
    this.paid = true;
    const euros = payOut(this.game.fallen, this.wonToday(), this.prices);
    const more = `${prompt('fire')} – noch einmal (${formatEuro(this.price)})`;
    if (euros) {
      const first = !this.wonToday();
      this.won();
      this.c.earn(toCents(euros), this.q.name);
      this.c.events.emit('sound.play', { name: 'ui_confirm', gain: 1 });
      this.note = `${first ? 'Abgeräumt! Der Stand zahlt, mit langem Gesicht.' : 'Schon wieder abgeräumt. Geld zurück, mehr gibt es heute nicht.'} ${more}`;
    } else this.note = `${this.game.fallen} von ${CANS.length}. Dafür gibt es einen Händedruck. ${more}`;
  }

  update(dt: number): void {
    for (const [i, f] of this.falling) {
      const o = this.cans[i]!;
      f.v.y -= 9.8 * dt;
      o.position.addScaledVector(f.v, dt);
      o.rotation.x += f.spin.x * dt;
      o.rotation.z += f.spin.z * dt;
      if (o.position.y < 0.6) (o.visible = false), this.falling.delete(i);
      // the cloth behind stops them
      if (o.position.z < SHELF.w - 0.55) (o.position.z = SHELF.w - 0.55), (f.v.z *= -0.2);
    }
    if (!this.playing) return;
    const { hand } = this;
    const fired = hand.fired;
    this.sight.step(dt, hand.dx * HAND, -hand.dy * HAND, hand.hold);
    this.hand = { dx: 0, dy: 0, hold: hand.hold, fired: false };
    if (this.flight) {
      const f = this.flight;
      f.t += dt / FLIES;
      const k = Math.min(1, f.t);
      this.ball.visible = k < 1;
      const from = [0.26, EYES - 0.32, STANDS - 0.35] as const;
      this.ball.position.set(from[0] + (f.x - from[0]) * k, from[1] + (SHELF.y + f.y - from[1]) * k + 0.22 * 4 * k * (1 - k), from[2] + (SHELF.w - from[2]) * k);
      if (k === 1) (this.flight = null), this.lands(f.x, f.y);
    } else if (this.rest > 0) this.rest -= dt;
    else if (this.game.done && !this.paid) this.finish();
    else if (fired && this.paid) return this.pay() ? this.round() : this.stop();
    else if (fired) this.throwIt();
    this.look();
  }

  private look(): void {
    const { q, game, sight } = this;
    const [x, y] = this.aim;
    const eye = at(q, 0, STANDS);
    const to = at(q, x, SHELF.w);
    const [dx, dy, dz] = [to.x - eye.x, SHELF.y + y - EYES, to.z - eye.z];
    this.c.player.setCamera({ x: eye.x, y: GROUND + EYES, z: eye.z, heading: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), fov: FOV });
    this.c.events.emit('arcade.state', {
      countdown: null, score: game.fallen, left: game.left, total: 3, crosshair: !game.done && !this.flight, cover: 0,
      bars: [{ id: 'cans', label: 'Dosen unten', value: game.fallen / CANS.length, text: `${game.fallen} von ${CANS.length}` }, { id: 'air', label: 'Luft', value: sight.air, alarm: sight.air < 0.25 }],
      note: this.note,
    });
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    for (const off of this.off) off();
    const { player, events } = this.c;
    player.setCamera(null);
    player.setInputMode('normal');
    events.emit('hud.quiet', { on: false });
    events.emit('arcade.close', {});
    events.emit('screen.dip', {});
    this.stack();
  }

  state(): Record<string, unknown> {
    return { playing: this.playing, left: this.game.left, fallen: this.game.fallen, standing: [...this.game.standing], aim: this.aim, air: this.sight.air, ready: this.playing && !this.flight && this.rest <= 0, paid: this.paid, note: this.note };
  }
}
