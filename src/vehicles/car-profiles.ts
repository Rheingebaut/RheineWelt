// The numbers of the cars made in code: the big fast off-roader, the rear-engined track car, two old saloons, and
// ten cars of the years around 2005, from the small one with the white roof to the mid-engined wedge.
import type { CarProfile } from '../player/profiles';
import { frame, seatAt, wheels } from './profiles';

interface Numbers extends Pick<CarProfile, 'id' | 'name' | 'mass' | 'suspension' | 'grip' | 'pull' | 'power' | 'driven' | 'handbrakeGrip' | 'powerSlide' | 'liftSlide' | 'slideLimit' | 'steerLock' | 'lean' | 'scaleKmh'> {
  /** Wide, high, long: the solid box, without the rounded ends. */
  size: [number, number, number];
  /** Its height above the ground; default 0.3. */
  clear?: number;
  /** Centre of mass: above the ground, behind the middle. */
  com: [number, number];
  radius: number;
  track: number;
  wheelbase: number;
  top: number;
  /** m/s² at full pedal. */
  stops: number;
  steeringWheel: [number, number, number];
  bonnet: number;
}

function road(n: Numbers): CarProfile {
  const { size, clear = 0.3, com, radius, track, wheelbase, top, stops, steeringWheel, bonnet, ...same } = n;
  const f = { ...frame(n.mass, size, clear, com[0]), comZ: com[1] };
  return {
    ...same, model: n.id, wheels: wheels(f, n.suspension, radius, track / 2, -wheelbase / 2, wheelbase / 2), wheelRadius: radius, maxSpeed: top / 3.6, maxReverse: 7,
    brake: (n.mass * stops) / 240, seat: seatAt(...steeringWheel), bonnet: { x: 0, y: bonnet, z: -0.95 }, frame: f,
  };
}

export const STEERING = {
  suv_turbo: [-0.41, 1.2, -0.36], gt_track: [-0.36, 0.72, -0.2], saloon_80s: [-0.35, 0.83, -0.2], saloon_diesel: [-0.37, 0.88, -0.24],
  mini_retro: [-0.35, 0.87, -0.24], hatch_turbo: [-0.37, 0.92, -0.32], roadster: [-0.34, 0.69, -0.02], rally_awd: [-0.36, 0.88, -0.3], coupe_v6: [-0.37, 0.76, -0.12],
  muscle_v8: [-0.38, 0.84, 0], coupe_six: [-0.37, 0.81, -0.14], coupe_biturbo: [-0.37, 0.71, -0.12], saloon_v8: [-0.39, 0.88, -0.24], wedge_v10: [-0.37, 0.6, -0.24], hatch_2000: [-0.36, 0.89, -0.28], saloon_1997: [-0.37, 0.88, -0.24],
  hatch_gti: [-0.35, 0.87, -0.3], hatch_small: [-0.34, 0.87, -0.3], saloon_90s: [-0.36, 0.86, -0.26], estate_w8: [-0.37, 0.89, -0.28],
  coupe_70s: [-0.34, 0.8, -0.12], sport_italian: [-0.37, 0.665, -0.24], gullwing: [-0.35, 0.765, 0.12], small_sixties: [-0.31, 0.9, -0.34], patrol_70s: [-0.43, 0.88, -0.36],
  proto_silver: [0.34, 0.62, -0.28], flat_twelve: [0.3, 0.555, -0.42], gt_sixties: [0.33, 0.58, -0.36],
  proto_hybrid_v4: [0.24, 0.555, -0.46], proto_hybrid_v6: [0.24, 0.56, -0.46], proto_hybrid_v8: [0.25, 0.61, -0.44],
} as const satisfies Record<string, readonly [number, number, number]>;
const at = (id: keyof typeof STEERING): [number, number, number] => [...STEERING[id]];

const suv_turbo = road({
  id: 'suv_turbo', name: 'Falkner Grat Turbo', mass: 2400, size: [1.9, 1.36, 4.35], clear: 0.38, com: [0.54, -0.05], radius: 0.395, track: 1.7, wheelbase: 2.855,
  suspension: { rest: 0.4, stiffness: 21, compression: 2.7, relaxation: 4.6, maxForce: 32_000 },
  grip: 1.15, pull: 17_000, power: 203_000, driven: 'all', top: 265, stops: 10, handbrakeGrip: 0.3, powerSlide: 0.35, slideLimit: 0.24, steerLock: 0.66,
  lean: { roll: 0.115, pitch: 0.06 }, scaleKmh: 300, steeringWheel: at('suv_turbo'), bonnet: 1.68,
});
const gt_track = road({
  id: 'gt_track', name: 'Falkner Ring', mass: 1400, size: [1.7, 0.86, 4.1], com: [0.4, 0.26], radius: 0.325, track: 1.49, wheelbase: 2.355,
  suspension: { rest: 0.3, stiffness: 44, compression: 4.6, relaxation: 6.4, maxForce: 24_000 },
  grip: 1.65, pull: 12_500, power: 146_000, driven: 'rear', top: 305, stops: 12.5, handbrakeGrip: 0.36, powerSlide: 0.42, liftSlide: 0.36, slideLimit: 0.5, steerLock: 0.6,
  lean: { roll: 0.026, pitch: 0.02 }, scaleKmh: 340, steeringWheel: at('gt_track'), bonnet: 1.16,
});
const saloon_80s = road({
  id: 'saloon_80s', name: 'Ammer Sechs', mass: 1100, size: [1.6, 0.94, 4.0], com: [0.38, -0.05], radius: 0.305, track: 1.41, wheelbase: 2.57,
  suspension: { rest: 0.33, stiffness: 25, compression: 3, relaxation: 5, maxForce: 15_000 },
  grip: 1.12, pull: 5_600, power: 57_500, driven: 'rear', top: 200, stops: 8.8, handbrakeGrip: 0.28, powerSlide: 0.6, liftSlide: 0.2, slideLimit: 0.5, steerLock: 0.72,
  lean: { roll: 0.085, pitch: 0.05 }, scaleKmh: 240, steeringWheel: at('saloon_80s'), bonnet: 1.24,
});
const saloon_diesel = road({
  id: 'saloon_diesel', name: 'Filder Diesel', mass: 1400, size: [1.72, 1, 4.4], com: [0.42, -0.04], radius: 0.317, track: 1.47, wheelbase: 2.795,
  suspension: { rest: 0.4, stiffness: 17, compression: 2.3, relaxation: 3.8, maxForce: 18_000 },
  grip: 0.95, pull: 4_300, power: 34_000, driven: 'rear', top: 145, stops: 7.6, handbrakeGrip: 0.3, powerSlide: 0.1, slideLimit: 0.3, steerLock: 0.8,
  lean: { roll: 0.13, pitch: 0.075 }, scaleKmh: 200, steeringWheel: at('saloon_diesel'), bonnet: 1.3,
});
const mini_retro = road({
  id: 'mini_retro', name: 'Winkel Floh S', mass: 1200, size: [1.6, 1.0, 3.35], com: [0.42, -0.1], radius: 0.305, track: 1.45, wheelbase: 2.467,
  suspension: { rest: 0.32, stiffness: 34, compression: 3.7, relaxation: 5.8, maxForce: 15_000 },
  grip: 1.25, pull: 6_500, power: 75_000, driven: 'front', top: 218, stops: 9.8, handbrakeGrip: 0.24, powerSlide: 0, slideLimit: 0.26, steerLock: 0.7,
  lean: { roll: 0.055, pitch: 0.035 }, scaleKmh: 240, steeringWheel: at('mini_retro'), bonnet: 1.3,
});
const hatch_turbo = road({
  id: 'hatch_turbo', name: 'Karo Wabe Turbo', mass: 1400, size: [1.68, 1.05, 3.9], com: [0.43, -0.08], radius: 0.317, track: 1.53, wheelbase: 2.578,
  suspension: { rest: 0.34, stiffness: 30, compression: 3.4, relaxation: 5.4, maxForce: 17_000 },
  grip: 1.28, pull: 8_000, power: 95_000, driven: 'front', top: 235, stops: 10, handbrakeGrip: 0.24, powerSlide: 0, slideLimit: 0.26, steerLock: 0.7,
  lean: { roll: 0.06, pitch: 0.04 }, scaleKmh: 260, steeringWheel: at('hatch_turbo'), bonnet: 1.36,
});
const roadster = road({
  id: 'roadster', name: 'Hoshiro Tombo', mass: 1070, size: [1.6, 0.8, 3.65], com: [0.37, 0], radius: 0.295, track: 1.42, wheelbase: 2.265,
  suspension: { rest: 0.31, stiffness: 33, compression: 3.6, relaxation: 5.6, maxForce: 14_000 },
  grip: 1.3, pull: 5_700, power: 65_000, driven: 'rear', top: 205, stops: 10, handbrakeGrip: 0.32, powerSlide: 0.5, liftSlide: 0.15, slideLimit: 0.45, steerLock: 0.72,
  lean: { roll: 0.055, pitch: 0.035 }, scaleKmh: 240, steeringWheel: at('roadster'), bonnet: 1.08,
});
const rally_awd = road({
  id: 'rally_awd', name: 'Kazemori Arashi', mass: 1420, size: [1.68, 1.02, 4.1], com: [0.4, -0.05], radius: 0.322, track: 1.52, wheelbase: 2.625,
  suspension: { rest: 0.34, stiffness: 36, compression: 4, relaxation: 6, maxForce: 20_000 },
  grip: 1.48, pull: 10_300, power: 130_000, driven: 'all', top: 250, stops: 11.5, handbrakeGrip: 0.3, powerSlide: 0.4, slideLimit: 0.34, steerLock: 0.7,
  lean: { roll: 0.042, pitch: 0.03 }, scaleKmh: 280, steeringWheel: at('rally_awd'), bonnet: 1.34,
});
const coupe_v6 = road({
  id: 'coupe_v6', name: 'Tanuka Hayate V6', mass: 1530, size: [1.74, 0.9, 3.95], com: [0.39, 0], radius: 0.33, track: 1.54, wheelbase: 2.65,
  suspension: { rest: 0.32, stiffness: 37, compression: 4.1, relaxation: 6, maxForce: 21_000 },
  grip: 1.45, pull: 10_500, power: 125_000, driven: 'rear', top: 250, stops: 11.2, handbrakeGrip: 0.34, powerSlide: 0.5, slideLimit: 0.46, steerLock: 0.64,
  lean: { roll: 0.04, pitch: 0.028 }, scaleKmh: 280, steeringWheel: at('coupe_v6'), bonnet: 1.24,
});
const muscle_v8 = road({
  id: 'muscle_v8', name: 'Harlan Outlaw V8', mass: 1620, size: [1.8, 0.98, 4.4], com: [0.44, -0.03], radius: 0.345, track: 1.585, wheelbase: 2.72,
  suspension: { rest: 0.37, stiffness: 24, compression: 3, relaxation: 5, maxForce: 21_000 },
  grip: 1.2, pull: 11_500, power: 130_000, driven: 'rear', top: 240, stops: 9.4, handbrakeGrip: 0.3, powerSlide: 0.62, slideLimit: 0.52, steerLock: 0.66,
  lean: { roll: 0.075, pitch: 0.05 }, scaleKmh: 260, steeringWheel: at('muscle_v8'), bonnet: 1.36,
});
const coupe_six = road({
  id: 'coupe_six', name: 'Ammer Sechs Coupé', mass: 1570, size: [1.72, 0.95, 4.15], com: [0.4, 0], radius: 0.327, track: 1.52, wheelbase: 2.731,
  suspension: { rest: 0.33, stiffness: 38, compression: 4.1, relaxation: 6.1, maxForce: 22_000 },
  grip: 1.5, pull: 11_500, power: 150_000, driven: 'rear', top: 262, stops: 11.6, handbrakeGrip: 0.34, powerSlide: 0.55, slideLimit: 0.48, steerLock: 0.64,
  lean: { roll: 0.038, pitch: 0.028 }, scaleKmh: 300, steeringWheel: at('coupe_six'), bonnet: 1.28,
});
const coupe_biturbo = road({
  id: 'coupe_biturbo', name: 'Tanuka Ryujin Biturbo', mass: 1570, size: [1.74, 0.86, 4.15], com: [0.39, 0], radius: 0.325, track: 1.52, wheelbase: 2.55,
  suspension: { rest: 0.31, stiffness: 36, compression: 4, relaxation: 6, maxForce: 22_000 },
  grip: 1.48, pull: 11_500, power: 150_000, driven: 'rear', top: 275, stops: 11.2, handbrakeGrip: 0.33, powerSlide: 0.58, slideLimit: 0.48, steerLock: 0.62,
  lean: { roll: 0.042, pitch: 0.03 }, scaleKmh: 320, steeringWheel: at('coupe_biturbo'), bonnet: 1.2,
});
const saloon_v8 = road({
  id: 'saloon_v8', name: 'Filder Acht Kompressor', mass: 1840, size: [1.76, 1.02, 4.45], com: [0.43, -0.04], radius: 0.338, track: 1.57, wheelbase: 2.854,
  suspension: { rest: 0.35, stiffness: 30, compression: 3.5, relaxation: 5.5, maxForce: 25_000 },
  grip: 1.35, pull: 13_300, power: 185_000, driven: 'rear', top: 285, stops: 10.8, handbrakeGrip: 0.32, powerSlide: 0.5, slideLimit: 0.4, steerLock: 0.66,
  lean: { roll: 0.055, pitch: 0.038 }, scaleKmh: 320, steeringWheel: at('saloon_v8'), bonnet: 1.36,
});
const wedge_v10 = road({
  id: 'wedge_v10', name: 'Fulvani Calabrone V10', mass: 1530, size: [1.82, 0.76, 4.0], com: [0.36, 0.16], radius: 0.335, track: 1.61, wheelbase: 2.56,
  suspension: { rest: 0.3, stiffness: 46, compression: 4.7, relaxation: 6.5, maxForce: 26_000 },
  grip: 1.7, pull: 11_800, power: 190_000, driven: 'all', top: 312, stops: 13, handbrakeGrip: 0.36, powerSlide: 0.3, liftSlide: 0.18, slideLimit: 0.34, steerLock: 0.58,
  lean: { roll: 0.022, pitch: 0.018 }, scaleKmh: 340, steeringWheel: at('wedge_v10'), bonnet: 1.06,
});
// Springs as hatch_turbo; pull, power, grip and top speed a step below it: the first proper car costs a third.
const hatch_2000 = road({
  id: 'hatch_2000', name: 'Donau Drei', mass: 1400, size: [1.66, 1.0, 3.8], com: [0.43, -0.08], radius: 0.317, track: 1.504, wheelbase: 2.513,
  suspension: { rest: 0.34, stiffness: 30, compression: 3.4, relaxation: 5.4, maxForce: 17_000 },
  grip: 1.22, pull: 7_200, power: 78_000, driven: 'front', top: 222, stops: 10, handbrakeGrip: 0.24, powerSlide: 0, slideLimit: 0.26, steerLock: 0.7,
  lean: { roll: 0.06, pitch: 0.04 }, scaleKmh: 260, steeringWheel: at('hatch_2000'), bonnet: 1.32,
});
// Heavier and calmer than hatch_2000 and a little slower away; the long car for the motorway.
const saloon_1997 = road({
  id: 'saloon_1997', name: 'Donau Sechs', mass: 1500, size: [1.72, 1.0, 4.42], com: [0.43, -0.08], radius: 0.318, track: 1.52, wheelbase: 2.69,
  suspension: { rest: 0.35, stiffness: 26, compression: 3.2, relaxation: 5.2, maxForce: 18_000 },
  grip: 1.18, pull: 7_200, power: 78_000, driven: 'front', top: 220, stops: 9.8, handbrakeGrip: 0.25, powerSlide: 0, slideLimit: 0.26, steerLock: 0.68,
  lean: { roll: 0.075, pitch: 0.045 }, scaleKmh: 260, steeringWheel: at('saloon_1997'), bonnet: 1.33,
});
// The light angular one of the late eighties: quick on its feet, short of breath above 190.
const hatch_gti = road({
  id: 'hatch_gti', name: 'Karo Wabe Sechzehn', mass: 1010, size: [1.6, 0.98, 3.65], com: [0.41, -0.1], radius: 0.297, track: 1.43, wheelbase: 2.475,
  suspension: { rest: 0.32, stiffness: 32, compression: 3.5, relaxation: 5.6, maxForce: 13_500 },
  grip: 1.24, pull: 5_600, power: 64_000, driven: 'front', top: 208, stops: 9.6, handbrakeGrip: 0.23, powerSlide: 0, liftSlide: 0.16, slideLimit: 0.3, steerLock: 0.7,
  lean: { roll: 0.062, pitch: 0.04 }, scaleKmh: 240, steeringWheel: at('hatch_gti'), bonnet: 1.3,
});
// The first car one can afford: honest, light and slow.
const hatch_small = road({
  id: 'hatch_small', name: 'Karo Dreikant', mass: 930, size: [1.58, 0.98, 3.4], com: [0.42, -0.1], radius: 0.282, track: 1.37, wheelbase: 2.407,
  suspension: { rest: 0.33, stiffness: 25, compression: 3.1, relaxation: 5, maxForce: 12_500 },
  grip: 1.06, pull: 3_750, power: 33_500, driven: 'front', top: 165, stops: 8.8, handbrakeGrip: 0.24, powerSlide: 0, slideLimit: 0.26, steerLock: 0.74,
  lean: { roll: 0.09, pitch: 0.05 }, scaleKmh: 220, steeringWheel: at('hatch_small'), bonnet: 1.3,
});
// The six-cylinder saloon of the motorway's left lane: strong in front, and one feels it in the wheel.
const saloon_90s = road({
  id: 'saloon_90s', name: 'Rautal Sechs', mass: 1370, size: [1.64, 1.0, 4.1], com: [0.42, -0.1], radius: 0.312, track: 1.47, wheelbase: 2.637,
  suspension: { rest: 0.34, stiffness: 29, compression: 3.3, relaxation: 5.4, maxForce: 17_000 },
  grip: 1.24, pull: 7_600, power: 92_000, driven: 'front', top: 232, stops: 10, handbrakeGrip: 0.24, powerSlide: 0, slideLimit: 0.26, steerLock: 0.7,
  lean: { roll: 0.062, pitch: 0.042 }, scaleKmh: 260, steeringWheel: at('saloon_90s'), bonnet: 1.31,
});
// Eight cylinders in a family's estate: heavy, sure on all four wheels, faster than anybody expects.
const estate_w8 = road({
  id: 'estate_w8', name: 'Karo Kontor Acht', mass: 1660, size: [1.68, 1.02, 4.3], com: [0.43, -0.06], radius: 0.318, track: 1.515, wheelbase: 2.703,
  suspension: { rest: 0.35, stiffness: 31, compression: 3.6, relaxation: 5.7, maxForce: 21_000 },
  grip: 1.36, pull: 9_300, power: 121_000, driven: 'all', top: 250, stops: 10.8, handbrakeGrip: 0.28, powerSlide: 0.18, slideLimit: 0.3, steerLock: 0.68,
  lean: { roll: 0.056, pitch: 0.036 }, scaleKmh: 280, steeringWheel: at('estate_w8'), bonnet: 1.33,
});
// The poor man's sports car of 1972: light, soft, and the tail comes round when asked.
const coupe_70s = road({
  id: 'coupe_70s', name: 'Rautal Rochen', mass: 960, size: [1.56, 0.9, 4.0], com: [0.38, 0], radius: 0.305, track: 1.33, wheelbase: 2.43,
  suspension: { rest: 0.33, stiffness: 25, compression: 3, relaxation: 5, maxForce: 13_500 },
  grip: 1.12, pull: 4_600, power: 48_500, driven: 'rear', top: 188, stops: 8.6, handbrakeGrip: 0.28, powerSlide: 0.58, liftSlide: 0.18, slideLimit: 0.5, steerLock: 0.74,
  lean: { roll: 0.085, pitch: 0.05 }, scaleKmh: 220, steeringWheel: at('coupe_70s'), bonnet: 1.2,
});
// The red one with the engine behind the seats: nervous, loud, quick to turn in.
const sport_italian = road({
  id: 'sport_italian', name: 'Fulvani Rondine', mass: 1390, size: [1.78, 0.8, 3.95], com: [0.36, 0.16], radius: 0.325, track: 1.6, wheelbase: 2.6,
  suspension: { rest: 0.3, stiffness: 43, compression: 4.5, relaxation: 6.3, maxForce: 24_000 },
  grip: 1.64, pull: 10_300, power: 156_500, driven: 'rear', top: 298, stops: 12.4, handbrakeGrip: 0.35, powerSlide: 0.5, liftSlide: 0.28, slideLimit: 0.44, steerLock: 0.6,
  lean: { roll: 0.028, pitch: 0.02 }, scaleKmh: 340, steeringWheel: at('sport_italian'), bonnet: 1.08,
});
// Silver, 1954: a racing engine in a coupé on narrow tyres. Fast in a line, and one has to ask it nicely for a bend.
const gullwing = road({
  id: 'gullwing', name: 'Filder Silberschwinge', mass: 1295, size: [1.66, 0.82, 4.1], com: [0.4, 0.04], radius: 0.335, track: 1.41, wheelbase: 2.4,
  suspension: { rest: 0.34, stiffness: 27, compression: 3.2, relaxation: 5.2, maxForce: 18_000 },
  grip: 1.2, pull: 5_900, power: 94_500, driven: 'rear', top: 250, stops: 9, handbrakeGrip: 0.3, powerSlide: 0.6, liftSlide: 0.34, slideLimit: 0.52, steerLock: 0.66,
  lean: { roll: 0.075, pitch: 0.05 }, scaleKmh: 280, steeringWheel: at('gullwing'), bonnet: 1.18,
});
// Round, cream, engine in the tail: it runs and runs, only not fast.
const small_sixties = road({
  id: 'small_sixties', name: 'Karo Kugel', mass: 780, size: [1.42, 1.0, 3.5], com: [0.41, 0.14], radius: 0.325, track: 1.31, wheelbase: 2.4,
  suspension: { rest: 0.35, stiffness: 21, compression: 2.7, relaxation: 4.6, maxForce: 11_500 },
  grip: 0.98, pull: 2_700, power: 21_000, driven: 'rear', top: 128, stops: 7.4, handbrakeGrip: 0.3, powerSlide: 0.22, liftSlide: 0.3, slideLimit: 0.4, steerLock: 0.76,
  lean: { roll: 0.11, pitch: 0.06 }, scaleKmh: 160, steeringWheel: at('small_sixties'), bonnet: 1.28,
});
// An American patrol car of 1974, long out of service: a ship with a big V8 and brakes from another age.
const patrol_70s = road({
  id: 'patrol_70s', name: 'Harlan Sheriff', mass: 1980, size: [1.92, 0.96, 5.1], com: [0.44, -0.08], radius: 0.352, track: 1.63, wheelbase: 3.1,
  suspension: { rest: 0.4, stiffness: 18, compression: 2.4, relaxation: 4, maxForce: 24_000 },
  grip: 1.06, pull: 10_550, power: 114_500, driven: 'rear', top: 208, stops: 7.8, handbrakeGrip: 0.27, powerSlide: 0.6, slideLimit: 0.5, steerLock: 0.66,
  lean: { roll: 0.13, pitch: 0.075 }, scaleKmh: 240, steeringWheel: at('patrol_70s'), bonnet: 1.3,
});
// Racing cars. The box stands as high above the road as that of any other car, though the metal is drawn lower: kerbs, rails
// and ramps are no obstacle. What the air adds to their grip is in racer.ts.
const proto_silver = road({
  id: 'proto_silver', name: 'Donau Achter Langstrecke', mass: 980, size: [1.9, 0.56, 4.2], com: [0.32, 0.14], radius: 0.335, track: 1.62, wheelbase: 2.73,
  suspension: { rest: 0.3, stiffness: 50, compression: 5.4, relaxation: 7.2, maxForce: 24_000 },
  grip: 2, pull: 9_300, power: 275_000, driven: 'rear', top: 330, stops: 21, handbrakeGrip: 0.42, powerSlide: 0.3, liftSlide: 0.12, slideLimit: 0.3, steerLock: 0.55,
  lean: { roll: 0.01, pitch: 0.01 }, scaleKmh: 360, steeringWheel: at('proto_silver'), bonnet: 1.0,
});
// Short, light, all its weight at the back: it wants to be driven, but the tail stays within what a thumb can catch.
const flat_twelve = road({
  id: 'flat_twelve', name: 'Falkner Zwölf Kurzheck', mass: 880, size: [1.88, 0.62, 3.75], com: [0.33, 0.24], radius: 0.32, track: 1.55, wheelbase: 2.3,
  suspension: { rest: 0.3, stiffness: 44, compression: 4.8, relaxation: 6.6, maxForce: 21_000 },
  grip: 1.72, pull: 8_300, power: 262_000, driven: 'rear', top: 350, stops: 14, handbrakeGrip: 0.36, powerSlide: 0.58, liftSlide: 0.36, slideLimit: 0.46, steerLock: 0.6,
  lean: { roll: 0.025, pitch: 0.022 }, scaleKmh: 380, steeringWheel: at('flat_twelve'), bonnet: 0.98,
});
const gt_sixties = road({
  id: 'gt_sixties', name: 'Harlan Vierzig', mass: 1080, size: [1.72, 0.66, 3.75], com: [0.35, 0.12], radius: 0.332, track: 1.44, wheelbase: 2.41,
  suspension: { rest: 0.32, stiffness: 34, compression: 3.9, relaxation: 5.8, maxForce: 21_000 },
  grip: 1.55, pull: 7_700, power: 225_000, driven: 'rear', top: 320, stops: 12, handbrakeGrip: 0.34, powerSlide: 0.42, liftSlide: 0.1, slideLimit: 0.42, steerLock: 0.62,
  lean: { roll: 0.05, pitch: 0.036 }, scaleKmh: 340, steeringWheel: at('gt_sixties'), bonnet: 1.04,
});
// Three hybrid prototypes of the 2010s and later. The pull here is the engine's alone; what the electric motor adds is in hybrid/drive.ts.
const proto_hybrid_v4 = road({
  id: 'proto_hybrid_v4', name: 'Falkner Neun Hybrid', mass: 945, size: [1.84, 0.56, 4.2], com: [0.31, 0.12], radius: 0.352, track: 1.58, wheelbase: 2.95,
  suspension: { rest: 0.3, stiffness: 52, compression: 5.5, relaxation: 7.3, maxForce: 25_000 },
  grip: 2.05, pull: 8_600, power: 270_000, driven: 'rear', top: 335, stops: 21, handbrakeGrip: 0.42, powerSlide: 0.26, liftSlide: 0.1, slideLimit: 0.28, steerLock: 0.55,
  lean: { roll: 0.009, pitch: 0.009 }, scaleKmh: 360, steeringWheel: at('proto_hybrid_v4'), bonnet: 1.0,
});
const proto_hybrid_v6 = road({
  id: 'proto_hybrid_v6', name: 'Aokawa Raijin Hybrid', mass: 950, size: [1.84, 0.56, 4.2], com: [0.31, 0.1], radius: 0.352, track: 1.58, wheelbase: 2.95,
  suspension: { rest: 0.3, stiffness: 52, compression: 5.5, relaxation: 7.3, maxForce: 25_000 },
  grip: 2.05, pull: 8_300, power: 262_000, driven: 'rear', top: 330, stops: 21, handbrakeGrip: 0.42, powerSlide: 0.22, liftSlide: 0.08, slideLimit: 0.26, steerLock: 0.55,
  lean: { roll: 0.009, pitch: 0.009 }, scaleKmh: 360, steeringWheel: at('proto_hybrid_v6'), bonnet: 1.0,
});
// Bigger and heavier, with a real eight-cylinder: more engine, less electricity, and the tail has to be watched.
const proto_hybrid_v8 = road({
  id: 'proto_hybrid_v8', name: 'Ammer Acht Hybrid', mass: 1100, size: [1.92, 0.6, 4.5], com: [0.33, 0.14], radius: 0.358, track: 1.64, wheelbase: 3.15,
  suspension: { rest: 0.3, stiffness: 48, compression: 5.3, relaxation: 7.1, maxForce: 27_000 },
  grip: 1.95, pull: 10_000, power: 330_000, driven: 'rear', top: 340, stops: 19.5, handbrakeGrip: 0.41, powerSlide: 0.34, liftSlide: 0.12, slideLimit: 0.32, steerLock: 0.56,
  lean: { roll: 0.012, pitch: 0.012 }, scaleKmh: 360, steeringWheel: at('proto_hybrid_v8'), bonnet: 1.06,
});

export const CAR_PROFILES = {
  suv_turbo, gt_track, saloon_80s, saloon_diesel,
  mini_retro, hatch_turbo, roadster, rally_awd, coupe_v6, muscle_v8, coupe_six, coupe_biturbo, saloon_v8, wedge_v10, hatch_2000, saloon_1997, hatch_gti, hatch_small, saloon_90s, estate_w8, coupe_70s, sport_italian, gullwing, small_sixties, patrol_70s,
  proto_silver, flat_twelve, gt_sixties, proto_hybrid_v4, proto_hybrid_v6, proto_hybrid_v8,
} as const;
