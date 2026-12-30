// Road tyres (switch `roadTyres`): what a vehicle holds in a bend and how hard it can brake, worked out from the
// numbers it has already. The lists of vehicles were set for an arcade racer: a small car holds more than its weight
// sideways and brakes with less. Here a road car holds about 0.9 of its weight, sports cars a little more, heavy ones
// clearly less, and the brakes go up to what tyres and ground give. Pure numbers; `Car` drives by them.
// Measured in tests/unit/driving; targets and their sources there.
import type { CarProfile } from '../../player/profiles';
import { isOn } from '../../core/switches';

export const ROAD = {
  on: isOn('roadTyres'),
  /** A profile's grip of `from` becomes `holds`; of what lies above or below that, `spread` is left. */
  from: 1.1,
  holds: 0.88,
  spread: 0.4,
  /** Racing tyres, from this grip on, keep more of it. */
  slick: 1.7,
  slickSpread: 1.2,
  /** Every kilogramme beyond `light` costs this much; nothing on wheels holds less than `least`. */
  light: 1500,
  perKg: 0.00007,
  least: 0.5,
  /** Lengthways a tyre gives more than sideways. */
  brakes: 1.15,
  /** Brakes of their time: at most this much more than the list says. */
  better: 1.2,
  /** Harder brakes throw the nose down further: this share of the drawn dive and squat is left. */
  dive: 0.8,
  /** The rear axle holds this much more than the front: at the limit the nose pushes out, the tail stays. */
  rear: 1.05,
};

export interface RoadTyres {
  /** Share of its weight the vehicle holds in a bend, at any speed (air pressing on racing cars comes on top). */
  holds: number;
  /** Takes the place of the profile's grip: times this. */
  factor: number;
  /** m/s² with the pedal down on dry asphalt. */
  stops: number;
}

/** None for what floats, flies or is ridden. */
export function roadTyres(p: CarProfile): RoadTyres | null {
  if (!ROAD.on || p.grip <= 0 || p.pull <= 0 || p.mass < 500) return null;
  const holds = Math.max(ROAD.least, ROAD.holds + (Math.min(p.grip, ROAD.slick) - ROAD.from) * ROAD.spread + Math.max(0, p.grip - ROAD.slick) * ROAD.slickSpread - Math.max(0, p.mass - ROAD.light) * ROAD.perKg);
  return { holds, factor: holds / p.grip, stops: Math.min(holds * ROAD.brakes * 9.81, ((p.brake * 240) / p.mass) * ROAD.better) };
}
