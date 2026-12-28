// Two cars of the motorway around 2000, made in code, no badge, no lettering: the smooth six-cylinder saloon whose bonnet
// lines run out into the outer mirrors, and the big estate with roof rails and four tail pipes.
import * as THREE from 'three';
import { WOOD } from '../cabin';
import { CAR_PROFILES, STEERING } from '../car-profiles';
import { CHROME, GAP, alloyWheel, buildCar } from '../coachwork';
import { CarMetal } from '../paint';
import { even, oval, rect, rounded, strip, type P2 } from '../shell';
import { MAT } from '../sketch';
import type { VehicleView } from '../view';
import { amber, both, colourOf, grow, housing, lampEye, lampSet, lens, mirror, one, pane, plates, redGlass, screens, wipers, type Colours } from './car-parts';
import { GLOSS, bars, bonnet, door, handles, pipes, seats } from './cars-2005';
import { DARK_TRIM } from './hatches';

type Options = { colour?: number };
export const COLOURS_NINETIES = {
  saloon_90s: [[0x1d2c55, true], [0xa3a8ab, true], [0x5b1020, true], [0x0e2f2b, true], [0xe2e3de, false]],
  estate_w8: [[0x0d0f12, true], [0x8d9498, true], [0x15264a, true], [0x4a4d45, true]],
} as const satisfies Record<string, Colours>;
const plastic = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.8 });
const slats = new CarMetal({ color: 0x2b2e31, roughness: 0.4, metalness: 0.3 });

export function saloon90sView(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.saloon_90s;
  const paint = colourOf(p.id, COLOURS_NINETIES.saloon_90s, o.colour);
  const lamps = lampSet();
  const grille: P2[] = rounded([[-0.24, 0.6], [0.24, 0.6], [0.33, 0.7], [-0.33, 0.7]], 0.03);
  const lamp: P2[] = rounded([[0.36, 0.585], [0.62, 0.57], [1, 0.58], [1, 0.715], [0.43, 0.7]], 0.04);
  const lampSide: P2[] = rounded([[-2.4, 0.58], [-1.86, 0.612], [-1.8, 0.71], [-2.4, 0.715]], 0.03);
  const tail: P2[] = rounded([[0.45, 0.72], [1, 0.71], [1, 0.9], [0.49, 0.905]], 0.03);
  const tailSide: P2[] = rounded([[1.95, 0.735], [2.6, 0.71], [2.6, 0.9], [1.92, 0.89]], 0.035);
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -2.16, rear: 2.31,
      half: [[-2.16, 0.7], [-2.02, 0.775], [-1.7, 0.83], [-1.32, 0.85], [0, 0.853], [1.32, 0.85], [1.8, 0.83], [2.1, 0.8], [2.31, 0.74]],
      sill: [[-2.16, 0.23], [-1.7, 0.195], [0, 0.185], [1.7, 0.22], [2.31, 0.32]],
      belt: [[-2.16, 0.735], [-2.03, 0.79], [-1.6, 0.858], [-1.15, 0.9], [-0.85, 0.918], [0, 0.932], [1.3, 0.956], [1.9, 0.96], [2.31, 0.93]],
      crown: [[-2.16, 0.02], [-1.6, 0.052], [-0.85, 0.05], [1.8, 0.02], [2.31, 0.022]], crownPower: 2.8,
      section: [[0, 0.915], [0.16, 0.968], [0.42, 1], [0.64, 0.997], [0.86, 0.962], [1, 0.895]],
      nose: [[0.23, 0.06], [0.34, 0.006], [0.48, 0], [0.55, 0.01], [0.6, 0.035], [0.7, 0.065], [0.78, 0.12]], tail: [[0.32, 0.06], [0.42, 0.004], [0.6, 0], [0.66, 0.01], [0.7, 0.04], [0.92, 0.07]], bow: [0.22, 0.16],
      arch: { radius: 0.342, flare: 0.018, lip: paint },
      edge: { at: 0.87, deep: [[-1.95, 0], [-1.5, 0.01], [0, 0.013], [1.6, 0.011], [2.1, 0]] },
    },
    cabin: {
      screen: [[0, -0.98], [0.5, -0.64], [1, -0.22]], back: [[0, 1.77], [0.35, 1.55], [0.7, 1.3], [1, 1.02]],
      roof: [[-0.22, 1.335], [0.1, 1.378], [0.45, 1.388], [0.8, 1.372], [1.02, 1.342]], crown: 0.036,
      low: [[-0.98, 0.735], [0, 0.775], [1.1, 0.772], [1.77, 0.71]], high: [[-0.22, 0.57], [0.4, 0.6], [1.02, 0.575]], bulge: 0.024, bow: [0.18, 0.15],
    },
    bodyCuts: [
      // a shallow V of a grille with one bright bar, long lamps drawn round the corner
      one('front', grow(grille, 0.014), CHROME), one('front', grille, GAP), ...bars('front', [0.622, 0.678], 0.23, 0.008, slats), one('front', strip([-0.27, 0.65], [0.27, 0.65], 0.016), CHROME),
      ...both('front', grow(lamp, 0.007), GAP), ...both('front', lamp, housing), ...lampEye(0.47, 0.642, 0.048, lamps.head), ...lampEye(0.585, 0.64, 0.052, lamps.head),
      one('side', grow(lampSide, 0.007), GAP), one('side', lampSide, housing), one('side', rounded([[-1.95, 0.622], [-1.87, 0.626], [-1.83, 0.7], [-1.95, 0.7]], 0.015), amber),
      ...both('front', strip([0.33, 0.55], [1, 0.553], 0.007), GAP), one('side', strip([-2.4, 0.553], [-1.64, 0.56], 0.007), GAP),
      one('front', rounded([[-0.5, 0.27], [0.5, 0.27], [0.53, 0.38], [-0.53, 0.38]], 0.03), GAP), ...bars('front', [0.3, 0.325, 0.35], 0.49, 0.007, slats),
      ...both('front', oval(0.625, 0.325, 0.045), GAP), ...both('front', oval(0.625, 0.325, 0.038), lens), one('front', rect(-1, 0, 1, 0.255), plastic), one('side', rect(-2.4, 0, -1.63, 0.25), plastic),
      ...both('rear', grow(tail, 0.007), GAP), ...both('rear', tail, redGlass), ...both('rear', rect(0.5, 0.835, 1, 0.89, 0.012), lamps.tail), ...both('rear', rect(0.62, 0.735, 1, 0.785, 0.012), lamps.brake), ...both('rear', rect(0.48, 0.735, 0.6, 0.785, 0.012), lens), ...both('rear', rect(0.49, 0.797, 1, 0.823, 0.008), amber),
      one('side', grow(tailSide, 0.007), GAP), one('side', tailSide, redGlass),
      one('rear', rounded([[-0.32, 0.715], [0.32, 0.715], [0.32, 0.86], [-0.32, 0.86]], 0.012), GAP), one('rear', rounded([[-0.312, 0.723], [0.312, 0.723], [0.312, 0.852], [-0.312, 0.852]], 0.01), paint), one('rear', rect(-0.29, 0.845, 0.29, 0.856), GAP),
      one('rear', strip([-1, 0.68], [1, 0.68], 0.009), GAP), one('side', strip([1.66, 0.68], [2.6, 0.68], 0.007), GAP), one('rear', rect(-1, 0, 1, 0.36), plastic), one('side', rect(1.65, 0, 2.6, 0.35), plastic),
      ...door([-0.78, -0.83], [0.24, 0.27], 0.26, 0.94), ...door([0.24, 0.27], [0.92, 1.12], 0.26, 0.62), one('side', strip([0.92, 0.62], [1.12, 0.955]), GAP),
      one('side', rect(-0.98, 0.15, 0.98, 0.24), plastic), one('side', oval(-0.96, 0.72, 0.035, 0.016), amber),
      { ...one('side', oval(1.58, 0.81, 0.08, 0.075), GAP), only: 1 }, { ...one('side', oval(1.58, 0.81, 0.074, 0.069), paint), only: 1 },
      // the lines of the bonnet spread towards the mirrors
      ...bonnet([0.44, 0.74], [-2.08, -0.93]), one('front', strip([-1, 0.717], [1, 0.717], 0.007), GAP),
      one('top', strip([-0.68, 1.81], [0.68, 1.81], 0.008), GAP), ...both('top', strip([0.68, 1.81], [0.65, 2.4], 0.008), GAP),
    ],
    cabinCuts: [
      ...screens(GLOSS, 0.94, 0.91),
      ...pane([[-0.66, 0.962], [0.205, 0.978], [0.205, 1.312], [-0.16, 1.288], [-0.42, 1.17]], 0.025, [[MAT.black, 0.024]]),
      ...pane([[0.29, 0.98], [1.16, 0.998], [1.33, 1.03], [1.0, 1.27], [0.6, 1.312], [0.29, 1.316]], 0.03, [[MAT.black, 0.024]]),
      ...both('top', strip([0.525, -0.14], [0.53, 0.92], 0.012), GAP),
    ],
    steering: STEERING.saloon_90s, trim: { lower: DARK_TRIM, accent: MAT.frame }, seats: seats(0x33363c, 1.05),
    wheel: (side) => alloyWheel({ r: 0.312, rim: 0.207, width: 0.205, spokes: 7, arm: 0.062, side }),
    more: (s, { side }) => {
      handles(s, side, paint, [0.12, 0.93], 0.8);
      pipes(s, [-0.48], 0.255, 2.06, 0.026, false);
      for (const x of [-1, 1]) for (const [a, b] of [[-0.75, 0.22], [0.26, 0.9]] as const) s.pipe(paint, even(a, b, 6).map((z) => [x * (side(z, 0.5) - 0.003), 0.5, z] as const), 0.02, 8);
      s.tube(MAT.black, [0, 1.41, 0.72], [0, 1.52, 0.84], 0.004, 5);
      mirror(s, paint, 0.775, 0.965, -0.64, [0.19, 0.115, 0.13]);
      plates(s, [0, 0.46, -2.17], [0, 0.785, 2.28]);
      wipers(s, 0.958, -1.0, 0.49, 0.05);
    },
  });
}

export function estateW8View(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.estate_w8;
  const paint = colourOf(p.id, COLOURS_NINETIES.estate_w8, o.colour);
  const lamps = lampSet();
  const grille: P2[] = rounded([[-0.36, 0.6], [0.36, 0.6], [0.4, 0.725], [-0.4, 0.725]], 0.02);
  const lamp: P2[] = rounded([[0.43, 0.59], [1, 0.585], [1, 0.735], [0.46, 0.73]], 0.035);
  const lampSide: P2[] = rounded([[-2.5, 0.585], [-1.96, 0.605], [-1.9, 0.725], [-2.5, 0.735]], 0.03);
  const tail: P2[] = rounded([[0.57, 0.68], [1, 0.67], [1, 0.965], [0.6, 0.97]], 0.03);
  const tailSide: P2[] = rounded([[2.05, 0.69], [2.7, 0.67], [2.7, 0.965], [2.12, 0.97]], 0.03);
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -2.24, rear: 2.43,
      half: [[-2.24, 0.74], [-2.08, 0.81], [-1.75, 0.855], [-1.352, 0.873], [0, 0.875], [1.352, 0.875], [1.9, 0.855], [2.25, 0.82], [2.43, 0.77]],
      sill: [[-2.24, 0.23], [-1.8, 0.195], [0, 0.185], [1.8, 0.215], [2.43, 0.3]],
      belt: [[-2.24, 0.765], [-2.1, 0.815], [-1.7, 0.875], [-1.2, 0.918], [-0.85, 0.936], [0, 0.95], [1.3, 0.97], [2.43, 0.975]],
      crown: [[-2.24, 0.02], [-1.6, 0.045], [-0.85, 0.05], [2.43, 0.015]], crownPower: 3.4,
      section: [[0, 0.925], [0.16, 0.972], [0.42, 1], [0.64, 0.998], [0.86, 0.968], [1, 0.908]],
      nose: [[0.23, 0.06], [0.34, 0.006], [0.52, 0], [0.56, 0.006], [0.59, 0.03], [0.72, 0.05], [0.81, 0.09]], tail: [[0.31, 0.06], [0.42, 0.004], [0.62, 0], [0.66, 0.008], [0.69, 0.035], [0.98, 0.055]], bow: [0.2, 0.14],
      arch: { radius: 0.348, flare: 0.02, lip: paint },
      edge: { at: 0.88, deep: [[-2.0, 0], [-1.5, 0.008], [0, 0.012], [1.9, 0.01], [2.3, 0]] },
    },
    cabin: {
      screen: [[0, -0.96], [0.5, -0.63], [1, -0.2]], back: [[0, 2.36], [0.5, 2.22], [1, 1.98]],
      roof: [[-0.2, 1.36], [0.15, 1.41], [0.7, 1.422], [1.5, 1.405], [1.98, 1.365]], crown: 0.034,
      low: [[-0.96, 0.755], [0, 0.795], [1.5, 0.795], [2.36, 0.745]], high: [[-0.2, 0.58], [0.45, 0.61], [1.4, 0.605], [1.98, 0.58]], bulge: 0.022, bow: [0.17, 0.12],
    },
    bodyCuts: [
      // wide upright grille in a bright frame, four round units under clear glass
      one('front', rounded(grow(grille, 0.018), 0.03), CHROME), one('front', grille, GAP), ...bars('front', [0.628, 0.655, 0.682, 0.706], 0.36, 0.011, CHROME),
      ...both('front', grow(lamp, 0.007), GAP), ...both('front', lamp, housing), ...lampEye(0.51, 0.662, 0.048, lamps.head), ...lampEye(0.625, 0.66, 0.054, lamps.head),
      ...both('front', rounded([[0.445, 0.596], [0.73, 0.592], [0.73, 0.606], [0.445, 0.61]], 0.005), amber),
      one('side', grow(lampSide, 0.007), GAP), one('side', lampSide, housing), one('side', rounded([[-2.02, 0.615], [-1.965, 0.617], [-1.925, 0.715], [-2.02, 0.715]], 0.012), amber),
      ...both('front', strip([0.4, 0.565], [1, 0.567], 0.007), GAP), one('side', strip([-2.5, 0.567], [-1.68, 0.573], 0.007), GAP), one('front', strip([-1, 0.49], [1, 0.49], 0.012), CHROME), one('side', strip([-2.5, 0.49], [-1.72, 0.49], 0.012), CHROME),
      one('front', rounded([[-0.4, 0.255], [0.4, 0.255], [0.42, 0.365], [-0.42, 0.365]], 0.02), GAP), ...bars('front', [0.285, 0.31, 0.335], 0.39, 0.007, slats), ...both('front', rounded([[0.48, 0.27], [0.72, 0.28], [0.72, 0.36], [0.49, 0.36]], 0.02), GAP), ...both('front', oval(0.62, 0.316, 0.036), lens),
      one('front', rect(-1, 0, 1, 0.24), plastic),
      ...both('rear', grow(tail, 0.007), GAP), ...both('rear', tail, redGlass), ...both('rear', rect(0.61, 0.885, 1, 0.95, 0.012), lamps.tail), ...both('rear', rect(0.61, 0.8, 1, 0.835, 0.01), lens), ...both('rear', rect(0.6, 0.845, 1, 0.872, 0.01), amber), ...both('rear', rect(0.6, 0.69, 1, 0.78, 0.014), lamps.brake),
      one('side', grow(tailSide, 0.007), GAP), one('side', tailSide, redGlass),
      one('rear', strip([-0.55, 0.665], [0.55, 0.665], 0.009), GAP), one('rear', rounded([[-0.4, 0.71], [0.4, 0.71], [0.4, 0.86], [-0.4, 0.86]], 0.014), GAP), one('rear', rounded([[-0.392, 0.718], [0.392, 0.718], [0.392, 0.84], [-0.392, 0.84]], 0.01), paint), one('rear', strip([-0.4, 0.852], [0.4, 0.852], 0.018), CHROME),
      one('rear', strip([-1, 0.64], [1, 0.64], 0.009), GAP), one('side', strip([1.7, 0.64], [2.7, 0.64], 0.007), GAP), one('rear', strip([-1, 0.5], [1, 0.5], 0.012), CHROME), one('side', strip([1.75, 0.5], [2.7, 0.5], 0.012), CHROME), one('rear', rect(-1, 0, 1, 0.35), plastic),
      ...door([-0.77, -0.82], [0.26, 0.29], 0.265, 0.955), ...door([0.26, 0.29], [0.95, 1.15], 0.265, 0.62), one('side', strip([0.95, 0.62], [1.15, 0.975]), GAP),
      one('side', strip([-0.75, 0.5], [0.92, 0.5], 0.014), CHROME), one('side', rounded([[-1.0, 0.72], [-0.93, 0.72], [-0.93, 0.75], [-1.0, 0.75]], 0.01), amber),
      { ...one('side', oval(1.72, 0.82, 0.083, 0.078), GAP), only: 1 }, { ...one('side', oval(1.72, 0.82, 0.077, 0.072), paint), only: 1 },
      ...bonnet([0.54, 0.72], [-2.14, -0.9]), one('front', strip([-1, 0.745], [1, 0.745], 0.007), GAP),
    ],
    cabinCuts: [
      ...screens(GLOSS, 0.94, 0.93),
      // three windows a side under one bright line, the last one over the load
      one('side', rounded([[-0.7, 0.962], [2.18, 0.998], [1.93, 1.32], [0.8, 1.385], [-0.12, 1.345], [-0.4, 1.21]], 0.035), CHROME), one('side', rounded([[-0.675, 0.978], [2.14, 1.012], [1.91, 1.305], [0.8, 1.37], [-0.11, 1.33], [-0.39, 1.198]], 0.03), GLOSS),
      ...pane([[-0.63, 0.99], [0.225, 1.0], [0.225, 1.342], [-0.1, 1.318], [-0.38, 1.188]], 0.02, []), ...pane([[0.31, 1.002], [1.04, 1.011], [1.04, 1.342], [0.31, 1.35]], 0.02, []), ...pane([[1.12, 1.013], [2.07, 1.026], [1.88, 1.292], [1.12, 1.336]], 0.03, []),
    ],
    steering: STEERING.estate_w8, trim: { accent: WOOD, automatic: true, lower: DARK_TRIM }, seats: seats(0x1f2023, 1.1),
    wheel: (side) => alloyWheel({ r: 0.318, rim: 0.222, width: 0.225, spokes: 5, arm: 0.04, pairs: true, side }),
    more: (s, { side }) => {
      handles(s, side, paint, [0.14, 0.97], 0.81);
      // two pairs of tail pipes: the only thing that gives the eight cylinders away
      for (const x of [-0.53, -0.45, 0.45, 0.53]) s.tube(CHROME, [x, 0.27, 2.1], [x, 0.27, 2.36], 0.03, 14).tube(GAP, [x, 0.27, 2.28], [x, 0.27, 2.364], 0.025, 12);
      for (const x of [-1, 1]) s.pipe(CHROME, [[x * 0.6, 1.385, -0.02], [x * 0.605, 1.445, 0.1], [x * 0.625, 1.47, 0.7], [x * 0.615, 1.455, 1.55], [x * 0.6, 1.385, 1.72]], 0.013, 8);
      s.tube(MAT.black, [0, 1.09, 2.35], [-0.32, 1.15, 2.31], 0.007, 6).tube(MAT.black, [0, 1.43, 1.55], [0, 1.52, 1.68], 0.004, 5).box(lamps.brake, [0.28, 0.016, 0.012], [0, 1.345, 2.02]);
      mirror(s, paint, 0.785, 0.985, -0.6, [0.18, 0.115, 0.1]);
      plates(s, [0, 0.42, -2.255], [0, 0.778, 2.41]);
      wipers(s, 0.975, -0.98, 0.49, 0.05);
    },
  });
}
