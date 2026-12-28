// The amphibious car by numbers: on the road a slow little car with all wheels driven, in the water a tub with two propellers.
import type { CarProfile } from '../../player/profiles';
import type { Hull } from '../../vendor/ruhrside/water/hulls';
import { AMPHIBIE } from '../../vendor/ruhrside/water/swim';
import { frame, seatAt, wheels } from '../profiles';

export const AMPHIBIAN = 'amphibian';

/** Where the driver's steering wheel is in the drawn body; the figure goes by it. */
export const STEERING = { x: -0.34, y: 1.065, z: -0.45 };

const body = frame(1050, [1.6, 0.6, 4.2], 0.36, 0.5, 1.25);
const springs = { rest: 0.36, stiffness: 22, compression: 2.8, relaxation: 4.6, maxForce: 14_000 };
export const AMPHIBIAN_PROFILE: CarProfile = {
  id: AMPHIBIAN, name: 'Karo Otter', model: AMPHIBIAN, mass: 1050, wheels: wheels(body, springs, 0.33, 0.65, -1.08, 1.06), wheelRadius: 0.33, suspension: springs,
  grip: 0.95, pull: 4_700, power: 44_000, driven: 'all', maxSpeed: 125 / 3.6, maxReverse: 6, brake: 34, handbrakeGrip: 0.35, powerSlide: 0.3, slideLimit: 0.3, steerLock: 0.68,
  lean: { roll: 0.09, pitch: 0.05 }, scaleKmh: 140, seat: seatAt(STEERING.x, STEERING.y, STEERING.z), bonnet: { x: 0, y: 1.5, z: -0.7 }, frame: body,
};

export const AFLOAT = {
  /** Metres of water in which the wheels begin to lose the ground, and in which it swims. */
  wades: 0.35,
  swims: 0.75,
  /** Metres it lies in the water. */
  draught: 0.46,
  /** How the propellers push and the water holds it. */
  drive: AMPHIBIE,
} as const;

/** The hull at the water line, for bow wave, spray and wake. */
export const HULL_AFLOAT: Hull = { L: 4.35, B: 1.62, aft: 0.1, blunt: 5 };
