// The bird shoot on the screen: he looks through the sight of the rifle on its rest, the others shoot between his turns. Rules: bird.ts.
import * as THREE from 'three';
import DEF from '@region/content/feasts/fair.json';
import { worded } from '../../../avatar/words';
import { prompt } from '../../../core/actions';
import type { Events } from '../../../core/events';
import type { PlayerApi } from '../../../core/types';
import { BirdShoot, DRIFT, ORDER, PIECES, Sight, wind, type Piece, type Shot } from './bird';
import type { Bird } from './fairground';

const NAMES: Record<Piece, string> = { head: 'Kopf', right: 'rechter Flügel', left: 'linker Flügel', tail: 'Schwanz', body: 'Rumpf' };
/** Seconds: from a shot to the next one's turn, and what a rival needs to aim. */
const AFTER = 1.2;
const AIMS = 1.3;
/** The view through the sight, and over it while others shoot, degrees. */
const CLOSE = 7.5;
const WIDE = 11;
/** Metres in the plane of the bird per radian of the mouse. */
const HAND = 5;

export class ShootScene {
  readonly game = new BirdShoot(DEF.rivals.map((r) => r.skill), 7 + Math.floor(Math.random() * 1000));
  readonly sight = new Sight();
  private t = Math.random() * 40;
  private wait = 0;
  private aims = 0;
  private note = 'Reihenfolge: Kopf, rechter Flügel, linker Flügel, Schwanz, Rumpf.';
  private fov = CLOSE;
  private kick = 0;
  private hand = { dx: 0, dy: 0, hold: false, fired: false };
  private off: () => void;
  over = false;

  constructor(private c: { events: Events; player: PlayerApi }, private bird: Bird, private eye: THREE.Vector3, private middle: THREE.Vector3, private bang: () => void) {
    const { events, player } = c;
    events.emit('screen.dip', {});
    bird.whole();
    events.emit('arcade.start', {
      id: 'vogel', name: 'Vogelschießen', rule: 'Der Reihe nach fällt Stück um Stück. Wer den Rumpf herunterholt, gewinnt und fährt in der Kutsche.',
      keys: [`${prompt('fire')} – schießen`, `${prompt('holdBreath')} – Luft anhalten`, `${prompt('decline')} – aufhören`], world: true,
    });
    events.emit('hud.quiet', { on: true });
    player.setInputMode('arcade');
    this.off = events.on('input.aim', ({ dx, dy, primary, hold }) => {
      this.hand.dx += dx;
      this.hand.dy += dy;
      this.hand.hold = hold;
      this.hand.fired ||= primary;
    });
    this.look(0);
  }

  get wind(): number {
    return wind(this.t);
  }
  private who(by: number): string {
    return by === 0 ? 'Du' : DEF.rivals[by - 1]!.name;
  }

  /** The player's shot now, where the sight points and the wind takes it. */
  shoot(): Shot | null {
    if (this.game.turn !== 0 || this.wait > 0 || !this.game.piece) return null;
    const [x, y] = this.sight.aim;
    const s = this.game.shoot(x + this.wind * DRIFT, y);
    if (s) this.told(s);
    return s;
  }

  private told(s: Shot): void {
    this.bang();
    this.wait = AFTER + (s.falls ? 1.3 : 0);
    this.aims = 0;
    if (s.by === 0) this.kick = 1;
    if (s.worth) this.bird.splinter(s.at[0], s.at[1], s.worth * 5);
    if (s.falls) this.bird.drop(s.piece);
    const who = this.who(s.by);
    const verb = s.by ? 'holt' : 'holst';
    this.note = s.falls ? (s.piece === 'body' ? (s.by ? `${who} holt den Rumpf herunter und ist König.` : worded('Der Rumpf fällt. Du bist {Schützenkönigin|Schützenkönig|die Schützenmajestät}!')) : `${who} ${verb} den ${NAMES[s.piece].replace('rechter', 'rechten').replace('linker', 'linken')}.`)
      : s.worth === 2 ? `${who}: mitten drauf.` : s.worth ? `${who}: Holz splittert.` : `${who}: daneben.`;
  }

  private look(dt: number): void {
    const [x, y] = this.game.turn === 0 && this.wait < AFTER - 0.35 ? this.sight.aim : [0, 0];
    this.kick *= Math.exp(-dt * 9);
    const mine = this.game.turn === 0;
    this.fov += ((mine ? CLOSE : WIDE) - this.fov) * Math.min(1, dt * 4);
    const [dx, dy, dz] = [this.middle.x + x - this.eye.x, this.middle.y + y + this.kick * 0.16 - this.eye.y, this.middle.z - this.eye.z];
    this.c.player.setCamera({ x: this.eye.x, y: this.eye.y, z: this.eye.z, heading: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), fov: this.fov });
  }

  /** False when it is over: `game.king` says who won, null = he has left. */
  update(dt: number): boolean {
    if (this.over) return false;
    const { game, sight, hand } = this;
    this.t += dt;
    const mine = game.turn === 0;
    sight.step(dt, mine ? hand.dx * HAND : 0, mine ? -hand.dy * HAND : 0, mine && hand.hold);
    const { fired } = hand;
    this.hand = { dx: 0, dy: 0, hold: hand.hold, fired: false };
    if (this.wait > 0) this.wait -= dt;
    else if (!game.piece) {
      this.stop();
      return false;
    } else if (mine) fired && this.shoot();
    else if ((this.aims += dt) > AIMS) this.told(game.rival()!);
    this.look(dt);
    this.panel();
    return true;
  }

  private panel(): void {
    const { game, sight } = this;
    const { piece } = game;
    const mine = game.turn === 0 && this.wait <= 0;
    this.c.events.emit('arcade.state', {
      countdown: null, score: Object.values(game.taken).filter((by) => by === 0).length, left: ORDER.length - Object.keys(game.taken).length, total: ORDER.length, crosshair: mine, cover: 0,
      bars: [
        ...(piece ? [{ id: 'piece', label: NAMES[piece], value: Math.max(0, game.left / PIECES[piece].holds), text: 'hält noch' }] : []),
        { id: 'wind', label: 'Wind', value: this.wind, signed: true, text: Math.abs(this.wind) < 0.15 ? 'still' : this.wind < 0 ? 'nach links' : 'nach rechts' },
        ...(game.turn === 0 ? [{ id: 'air', label: 'Luft', value: sight.air, alarm: sight.air < 0.25 }] : []),
      ],
      note: this.wait > 0 || !piece ? this.note : mine ? (game.shots ? `Du bist dran: ${NAMES[piece]}.` : this.note) : `${this.who(game.turn)} zielt.`,
    });
  }

  stop(): void {
    if (this.over) return;
    this.over = true;
    this.off();
    const { events, player } = this.c;
    events.emit('screen.dip', {});
    player.setCamera(null);
    player.setInputMode('normal');
    events.emit('hud.quiet', { on: false });
    events.emit('arcade.close', {});
  }
}
