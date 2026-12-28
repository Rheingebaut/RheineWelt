// On to a stop farther on without the way there: the picture goes black, the place is made ready, the very vehicle stands
// there with open doors, the clock goes on by the time of the ride, and the picture comes back.
import type { Events } from '../../../core/events';
import type { Carrier } from './seat';
import { minutes, type StopAhead } from './stops';

/** Seconds until the picture is black; it stays so at least so long after the jump. */
const FADES = 0.5;
const SETTLES = 0.7;
/** Seconds after which a place that is not ready is taken as it is, and after which a bus that finds no way is given up. */
const PATIENT = 12;
const GIVES_UP = 20;
/** It stands at the stop this long after the picture is back. */
const STANDS = 10;

export interface SkipWorld {
  /** Reads the ground and the solids of a place before anybody is there; what comes back lets go of them. */
  prepare(at: { x: number; z: number }): Promise<() => void>;
  /** Is what one sees there loaded? */
  ready(x: number, z: number): boolean;
  /** The vehicle stands at this stop from now on; false = not yet, ask again. */
  bring(v: Carrier, stop: StopAhead): boolean;
  /** So many hours go by on the town's clocks. */
  later(hours: number): void;
}

export class Skip {
  private phase: 'fade' | 'load' | 'settle' = 'fade';
  private t = 0;
  private loaded = false;
  private letGo: (() => void) | null = null;
  private over = false;

  constructor(private v: Carrier, readonly to: StopAhead, private world: SkipWorld, private events: Events) {
    events.emit('screen.black', { on: true, text: to.name, lines: [`${v.service!.line} ${v.service!.to ?? ''} · ${minutes(to.seconds)}`] });
    world.prepare(to).then((f) => {
      if (this.over) f();
      else this.letGo = f;
    }, () => undefined).finally(() => (this.loaded = true));
  }

  /** Before every step of the traffic. */
  update(dt: number): 'on' | 'there' | 'failed' {
    this.t += dt;
    const { v, world, to } = this;
    if (this.phase === 'fade') {
      if (this.t < FADES) return 'on';
      this.go('load');
    }
    if (this.phase === 'load') {
      if (!this.loaded && this.t < PATIENT) return 'on';
      if (!world.bring(v, to)) {
        if (this.t < GIVES_UP) return 'on';
        this.end();
        return 'failed';
      }
      world.later(to.seconds / 3600);
      this.go('settle');
    }
    v.staying = Math.max(v.staying, STANDS); // nobody misses his stop in the dark
    if (this.t < SETTLES || (this.t < PATIENT && !world.ready(to.x, to.z))) return 'on';
    this.end();
    return 'there';
  }

  private go(phase: Skip['phase']): void {
    this.phase = phase;
    this.t = 0;
  }

  /** Light again, also when he is taken out meanwhile. */
  end(): void {
    if (this.over) return;
    this.over = true;
    this.letGo?.();
    this.events.emit('screen.black', { on: false });
  }
}
