// The player on the way with a procession, in the saddle or in the coach: for the player it is a mover, as the seat in a train is
// (src/traffic/rails/ride). Whoever one sees there belongs to the procession; the player's own figure is away meanwhile.
import type * as THREE from 'three';
import type { Events } from '../../../core/events';
import { wrapAngle } from '../../../people/gait';
import type { Mover, Player } from '../../../player/player';

export interface RideOptions {
  /** Metres of the camera from him, how far it looks down, and the height of what it looks at above a walker's eyes. */
  behind: number;
  look: number;
  above: number;
  /** m/s now. */
  speed(): number;
  /** Where he sits now. */
  at(): Place;
  /** Where he stands when he gets off. */
  down(): Place;
  /** E, while `hint` offers it. */
  interact(): void;
  /** The line at the foot of the screen, or ''. */
  hint(): string;
  ended(): void;
}

type Host = Pick<Player, 'mover' | 'mode' | 'cam' | 'walker' | 'input'>;
export interface Place {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export class Ride implements Mover {
  /** −1..1: what he asks of the horse. */
  wish = 0;
  private place: Place;
  private off: (() => void)[];
  private hint = '';

  constructor(private player: Host, private events: Events, private o: RideOptions) {
    this.place = o.at();
    player.mover = this;
    player.walker!.setEnabled(false);
    player.cam.yaw = this.place.heading;
    player.cam.pitch = o.look;
    this.off = [
      player.input.onAction('interact', () => o.interact()),
      // the game takes its hint away because nothing can be done on foot: ours comes back
      events.on('hint.show', ({ text }) => {
        if (!text && this.hint) events.emit('hint.show', { text: this.hint });
      }),
    ];
    this.follow(0);
  }

  /** After the horse was moved in this picture. */
  follow(dt: number): void {
    const { player } = this;
    if (player.mover !== this) return;
    const p = this.o.at();
    const { cam } = player;
    cam.yaw += wrapAngle(p.heading - this.place.heading);
    this.place = p;
    const walker = player.walker!;
    // where the horse will be in the next picture: the camera is set before it moves
    const on = this.o.speed() * dt;
    walker.curr = { x: p.x - Math.sin(p.heading) * on, y: p.y + this.o.above, z: p.z - Math.cos(p.heading) * on };
    walker.prev = { ...walker.curr };
    walker.heading = p.heading;
    this.say(this.o.hint());
  }

  private say(text: string): void {
    if (text === this.hint) return;
    this.hint = text;
    this.events.emit('hint.show', { text: text || null });
  }

  // ---- as the player's mover
  fixedUpdate(still: boolean): void {
    this.wish = still ? 0 : Math.max(-1, Math.min(1, this.player.input.controls().forward));
  }
  render(figure: THREE.Group): void {
    figure.visible = false;
    if (!this.player.cam.firstPerson()) this.player.cam.distance = this.o.behind;
  }
  speed(): number {
    return this.o.speed();
  }
  pace(): number {
    return 0;
  }
  land(): void {
    this.out();
  }
  stop(): void {
    this.out();
  }
  saveSpot(): { x: number; z: number } {
    return this.o.down();
  }
  landingSpot(): { x: number; y: number; z: number } {
    return this.o.down();
  }

  /** Down again. */
  out(): void {
    for (const f of this.off) f();
    this.off = [];
    this.say('');
    const { player } = this;
    if (player.mover !== this) return;
    player.mover = null;
    const walker = player.walker!;
    walker.setEnabled(true);
    const p = this.o.down();
    walker.place(p.x, p.z, p.heading, p.y);
    walker.safe = { x: p.x, z: p.z };
    if (!player.cam.firstPerson()) player.cam.distance = 5.5;
    player.cam.pitch = 0.22;
    this.o.ended();
  }
}
