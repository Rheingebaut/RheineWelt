// What the instruments show, worked out from what the train does: current and voltage, the air of the brakes, which lamps are
// lit. The needles follow like needles do. No drawing.
import { RAIL_KINDS } from '../sound/kinds';
import { workOf } from '../sound/rules';
import type { CabGauge } from '../cab';
import type { LampId, Reading } from './desk';

export interface Doing {
  kind: string;
  v: number;
  a: number;
  /** −1 … 1, and whether it is the emergency brake. */
  lever: number;
  hard: boolean;
  gauge: CabGauge;
}
/** Current at full pull, amperes, and the pull itself, kN: rounded, own choice within what such motors do. */
const FULL: Record<string, { amps: number; kn: number }> = { tram_pair: { amps: 700, kn: 0 }, tram_low: { amps: 520, kn: 0 }, tram_new: { amps: 520, kn: 0 }, tram_old: { amps: 330, kn: 0 }, sbahn: { amps: 0, kn: 130 } };
/** Air, bar: tank, pipe when the brakes are off, most in the cylinders. */
const AIR = { tank: 8.6, pipe: 5, cylinder: 3.8 };

const near = (now: number, to: number, dt: number, seconds: number): number => now + (to - now) * (1 - Math.exp(-dt / seconds));

export class Readings {
  now: Record<Reading, number> = { speed: 0, pull: 0, volts: 750, amps: 0, pipe: AIR.pipe, tank: AIR.tank, cylinder: 0 };

  update(d: Doing, dt: number): void {
    const { now } = this;
    const kind = RAIL_KINDS[d.kind]!;
    const full = FULL[d.kind]!;
    const { pull, rub } = workOf(d.v, d.a, kind.most);
    const brakes = Math.max(rub, d.hard ? 1 : 0, d.v < 0.05 ? 0.6 : 0);
    now.speed = near(now.speed, d.v * 3.6, dt, 0.12);
    now.pull = near(now.pull, pull * full.kn, dt, 0.25);
    // much speed needs much current for the same pull; braking gives it back
    now.amps = near(now.amps, pull * full.amps * Math.min(1, 0.35 + d.v / 12), dt, 0.2);
    now.volts = near(now.volts, 760 - (now.amps / Math.max(1, full.amps)) * 70, dt, 0.3);
    now.pipe = near(now.pipe, d.hard ? 0 : AIR.pipe - 1.5 * Math.max(0, -d.lever), dt, d.hard ? 0.5 : 0.9);
    now.cylinder = near(now.cylinder, brakes * AIR.cylinder, dt, 0.7);
    now.tank = near(now.tank, AIR.tank - 0.5 * brakes, dt, 4);
  }

  /** Lit lamps. The signal lamps repeat the next light or signal within sight; the blue one of the S-Bahn shows that it is watched. */
  static lamps({ gauge: g, a, lever, kind }: Doing): Record<LampId, boolean> {
    const red = g.light?.colour === 'red' ? g.light.metres : Infinity;
    return {
      doorsShut: g.doors === 'closed', doorsOpen: g.doors !== 'closed', green: g.light?.colour === 'green', yellow: g.light?.colour === 'yellow', red: red < Infinity,
      pzb85: kind === 'sbahn', pzb1000: red < 1000 && red >= 250, pzb500: red < 250, brake: lever < 0 || a < -0.2, guard: g.guard !== null, power: lever > 0 || kind === 'sbahn', dead: false,
    };
  }
}
