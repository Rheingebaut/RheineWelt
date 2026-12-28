// The siren of the ambulance, the fire engine and the patrol car the player drives (switch `siren`): the horn key turns
// two-tone horn and blue lights on and off. While the horn sounds the traffic forms a lane and nobody crosses before it
// (rules.ts, src/traffic/sim.ts). The jobs turn on the blue light alone (`Door.setBeacon`).
import { prompt } from '../core/actions';
import type { Events } from '../core/events';
import { effectsOut } from '../audio/mixer';
import { twoTone, type TwoTone } from '../audio/two-tone';
import type { Player } from '../player/player';
import { comesThrough, type Siren as Call } from './rules';

/** Vehicles with a blue light (src/vehicles/kinds.ts). */
const WITH_SIREN: readonly string[] = ['rettungswagen', 'loeschfahrzeug', 'streifenwagen'];
/** The key is named again after so many seconds of driving without the horn. */
const AGAIN = 45;
/** In the cab one hears it through the roof. */
const LEVEL = 0.045;

type Driver = Pick<Player, 'mode' | 'getPosition' | 'getHeading'> & { car: { beacon: boolean; profile: { id: string } } | null; hornKey: (() => boolean) | null };

export class Siren {
  /** The horn sounds. */
  on = false;
  private time = 0;
  /** Seconds he has driven since the key was named or the horn was on. */
  private quiet = 0;
  private sound: TwoTone | null = null;
  private dead = false;

  constructor(private player: Driver, private events: Events) {
    player.hornKey = () => this.toggle();
    events.on('player.entered_vehicle', () => {
      if (this.fits()) this.tell();
    });
  }

  private tell(): void {
    this.quiet = 0;
    this.events.emit('toast', { text: `${prompt('horn')} – Blaulicht und Martinshorn`, seconds: 5 });
  }

  private fits(): boolean {
    const { mode, car } = this.player;
    return mode === 'car' && !!car && WITH_SIREN.includes(car.profile.id);
  }

  /** False where the key is an ordinary horn. */
  toggle(): boolean {
    if (!this.fits()) return false;
    this.on = !this.on;
    this.player.car!.beacon = this.on;
    return true;
  }

  /** For the traffic: where it drives, null while it is silent. */
  call(): Call | null {
    if (!this.on || !this.fits()) return null;
    const { x, z } = this.player.getPosition();
    return { x, z, heading: this.player.getHeading(), horn: true };
  }

  /** People on foot: it comes through here, nobody steps onto the road. */
  comes(x: number, z: number): boolean {
    const a = this.call();
    return !!a && comesThrough(a, x, z);
  }

  update(dt: number): void {
    if (this.on && !this.fits()) this.on = false; // he got out: the blue light stays, the horn does not
    if (this.on || !this.fits()) this.quiet = 0;
    else if ((this.quiet += dt) > AGAIN) this.tell();
    this.time += dt;
    if (this.dead || (!this.sound && !this.on)) return;
    try {
      if (!this.sound) {
        const a = new AudioContext();
        void a.resume();
        this.sound = twoTone(a, effectsOut(a));
        this.time = 0;
      }
      this.sound.set(this.time, this.on ? LEVEL : 0, 0);
    } catch {
      this.dead = true; // no sound in this browser
    }
  }
}
