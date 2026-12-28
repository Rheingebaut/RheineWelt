// Two hatchbacks of the eighties and nineties, made in code like the other cars, no badge, no lettering: the quick angular
// one with four round lamps in a black grille with a thin red line, and the small round-edged one everybody learned to drive in.
import * as THREE from 'three';
import { CAR_PROFILES, STEERING } from '../car-profiles';
import { ALLOY, GAP, alloyWheel, buildCar, bumper, cappedWheel } from '../coachwork';
import { roomLight } from '../room-light';
import { even, rect, rounded, strip, type Cut, type P2 } from '../shell';
import { MAT } from '../sketch';
import type { VehicleView } from '../view';
import { amber, both, colourOf, grow, housing, lampEye, lampSet, lens, mirror, one, pane, plates, redGlass, screens, wipers, type Colours } from './car-parts';
import { bars, bonnet, door, handles, pipes, seats } from './cars-2005';

type Options = { colour?: number };
export const COLOURS_HATCH = {
  hatch_gti: [[0x9b1216, false], [0x0d0e10, false], [0xe9eae6, false], [0x16324f, true]],
  hatch_small: [[0x2f6b52, true], [0xb51a1d, false], [0x233f7d, true], [0xe3e4df, false], [0x7d2a4d, true]],
} as const satisfies Record<string, Colours>;

const plastic = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.78 });
/** Lower half of the dashboard and the door cards. */
export const DARK_TRIM = roomLight(new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.85 }), 'plastic');
const RED_LINE = new THREE.MeshStandardMaterial({ color: 0xb0141a, roughness: 0.5 });
/** The filler flap on the right. */
export const flap = (z: number, y: number, paint: THREE.Material): Cut[] => [{ ...one('side', rect(z - 0.075, y - 0.075, z + 0.075, y + 0.075, 0.02), GAP), only: 1 }, { ...one('side', rect(z - 0.069, y - 0.069, z + 0.069, y + 0.069, 0.016), paint), only: 1 }];

export function hatchGtiView(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.hatch_gti;
  const paint = colourOf(p.id, COLOURS_HATCH.hatch_gti, o.colour);
  const lamps = lampSet();
  const grille = rect(-0.735, 0.585, 0.735, 0.76, 0.025);
  const tail: P2[] = rect(0.5, 0.64, 0.95, 0.83, 0.018);
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -2.0, rear: 1.93,
      half: [[-2.0, 0.765], [-1.88, 0.8], [-1.55, 0.822], [-1.237, 0.83], [0, 0.832], [1.237, 0.832], [1.7, 0.815], [1.93, 0.775]],
      sill: [[-2.0, 0.29], [-1.65, 0.225], [0, 0.215], [1.5, 0.235], [1.93, 0.33]],
      belt: [[-2.0, 0.775], [-1.9, 0.81], [-1.55, 0.85], [-1.0, 0.895], [0, 0.915], [1.3, 0.925], [1.93, 0.92]],
      crown: [[-2.0, 0.012], [-1.5, 0.03], [-0.9, 0.034], [1.93, 0.015]], crownPower: 3.6,
      section: [[0, 0.935], [0.18, 0.975], [0.5, 1], [0.7, 0.996], [0.76, 0.985], [0.93, 0.96], [1, 0.93]],
      nose: [[0.28, 0.08], [0.42, 0.015], [0.57, 0], [0.76, 0.03], [0.81, 0.08]], tail: [[0.33, 0.07], [0.5, 0.01], [0.62, 0], [0.92, 0.035]], bow: [0.09, 0.07],
      arch: { radius: 0.335, flare: 0.034, lip: plastic },
      edge: { at: 0.72, deep: [[-1.9, 0], [-1.5, 0.008], [0, 0.01], [1.6, 0.008], [1.9, 0]] },
    },
    cabin: {
      screen: [[0, -0.86], [0.5, -0.6], [1, -0.28]], back: [[0, 1.87], [0.5, 1.76], [1, 1.58]],
      roof: [[-0.28, 1.34], [0.2, 1.392], [0.9, 1.39], [1.58, 1.335]], crown: 0.032,
      low: [[-0.86, 0.73], [0, 0.765], [1.2, 0.77], [1.87, 0.725]], high: [[-0.28, 0.585], [0.4, 0.61], [1.58, 0.58]], bulge: 0.014, bow: [0.09, 0.07],
    },
    bodyCuts: [
      // four round lamps in one black band, a thin red line round it
      one('front', grow(grille, 0.011), RED_LINE), one('front', grille, GAP), ...bars('front', [0.612, 0.638, 0.664, 0.69, 0.716, 0.74], 0.38, 0.007, plastic),
      ...lampEye(0.638, 0.672, 0.079, lamps.head), ...lampEye(0.462, 0.672, 0.062, lamps.head),
      ...both('front', rect(0.62, 0.5, 0.84, 0.545, 0.01), amber), one('side', rounded([[-1.72, 0.625], [-1.63, 0.625], [-1.63, 0.66], [-1.72, 0.66]], 0.008), amber),
      one('side', rect(-0.88, 0.2, 0.88, 0.29), plastic), one('side', rect(-2.2, 0.2, -1.57, 0.42), plastic), one('side', rect(1.57, 0.2, 2.2, 0.42), plastic), one('side', rect(-0.9, 0.485, 0.86, 0.535), plastic), one('side', strip([-0.9, 0.51], [0.86, 0.51], 0.008), RED_LINE),
      one('front', rect(-1, 0.2, 1, 0.4), plastic), one('rear', rect(-1, 0.2, 1, 0.42), plastic),
      // three plain fields in each tail lamp, the hollow of the plate between them
      ...both('rear', grow(tail, 0.008), GAP), ...both('rear', tail, redGlass), ...both('rear', rect(0.51, 0.652, 0.66, 0.725, 0.01), lens), ...both('rear', rect(0.68, 0.652, 0.94, 0.725, 0.01), lamps.brake),
      ...both('rear', rect(0.74, 0.745, 0.94, 0.818, 0.01), amber), ...both('rear', rect(0.51, 0.745, 0.72, 0.818, 0.01), lamps.tail),
      one('side', rect(1.8, 0.64, 2.2, 0.83, 0.015), GAP), one('side', rect(1.81, 0.65, 2.2, 0.82, 0.012), redGlass),
      one('rear', rect(-0.36, 0.64, 0.36, 0.79, 0.012), GAP), one('rear', strip([-0.93, 0.605], [0.93, 0.605], 0.009), GAP),
      ...door([-0.7, -0.74], [0.6, 0.62], 0.3, 0.91), ...flap(1.42, 0.74, paint),
      ...bonnet([0.66, 0.7], [-1.93, -0.82]), one('front', strip([-0.95, 0.785], [0.95, 0.785], 0.007), GAP),
    ],
    cabinCuts: [
      ...screens(MAT.black, 0.93, 0.92),
      ...pane([[-0.68, 0.945], [0.53, 0.95], [0.53, 1.322], [-0.2, 1.31]], 0.022, [[MAT.black, 0.024]]),
      // a small window, then the broad slanting pillar
      ...pane([[0.63, 0.95], [1.36, 0.96], [1.2, 1.31], [0.63, 1.322]], 0.03, [[MAT.black, 0.024]]),
      ...both('top', strip([0.54, -0.2], [0.54, 1.5], 0.014), GAP),
    ],
    steering: STEERING.hatch_gti, trim: { board: 'small', wheel: 'sport', accent: MAT.frame, lower: DARK_TRIM }, seats: seats(0x3b3d42, 1.0),
    wheel: (side) => alloyWheel({ r: 0.297, rim: 0.198, width: 0.195, spokes: 8, arm: 0.04, side, mat: ALLOY }),
    more: (s, { side }) => {
      handles(s, side, plastic, [0.46], 0.755);
      pipes(s, [-0.46], 0.255, 1.79, 0.021);
      for (const [mat, y, high, more] of [[plastic, 0.475, 0.15, 0], [RED_LINE, 0.53, 0.009, 0.004]] as const) {
        bumper(s, mat, { reach: -2.055 - more, dir: -1, half: 0.838 + more, y, high, wrap: 0.42, bow: 0.09 });
        bumper(s, mat, { reach: 1.99 + more, dir: 1, half: 0.838 + more, y, high, wrap: 0.42, bow: 0.07 });
      }
      // lip over the rear window, wiper, aerial
      s.box(plastic, [1.04, 0.022, 0.13], [0, 1.352, 1.6], [0.2, 0, 0], 0.01);
      s.tube(MAT.black, [0, 1.0, 1.845], [-0.31, 1.06, 1.815], 0.007, 6).tube(MAT.black, [0, 1.41, 0.0], [0, 1.6, 0.2], 0.004, 5);
      mirror(s, plastic, 0.765, 0.965, -0.56, [0.15, 0.1, 0.09]);
      plates(s, [0, 0.47, -2.155], [0, 0.71, 1.942]);
      wipers(s, 0.93, -0.88, 0.48, 0.05);
    },
  });
}

export function hatchSmallView(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.hatch_small;
  const paint = colourOf(p.id, COLOURS_HATCH.hatch_small, o.colour);
  const lamps = lampSet();
  const grille: P2[] = rounded([[-0.3, 0.61], [0.3, 0.61], [0.325, 0.7], [-0.325, 0.7]], 0.02);
  const lamp: P2[] = rounded([[0.38, 0.59], [1, 0.58], [1, 0.72], [0.42, 0.715]], 0.04);
  const lampSide: P2[] = rounded([[-2.2, 0.58], [-1.63, 0.61], [-1.6, 0.705], [-2.2, 0.715]], 0.025);
  const tail: P2[] = rounded([[0.56, 0.68], [1, 0.67], [1, 0.905], [0.6, 0.91]], 0.03);
  const tailSide: P2[] = rounded([[1.6, 0.68], [2.1, 0.67], [2.1, 0.905], [1.64, 0.91]], 0.03);
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -1.9, rear: 1.815,
      half: [[-1.9, 0.7], [-1.78, 0.76], [-1.5, 0.805], [-1.2, 0.822], [0, 0.826], [1.2, 0.826], [1.55, 0.81], [1.815, 0.75]],
      sill: [[-1.9, 0.25], [-1.55, 0.21], [0, 0.205], [1.4, 0.225], [1.815, 0.31]],
      belt: [[-1.9, 0.755], [-1.8, 0.81], [-1.45, 0.872], [-1.0, 0.915], [0, 0.93], [1.2, 0.955], [1.815, 0.955]],
      crown: [[-1.9, 0.02], [-1.4, 0.045], [-0.9, 0.045], [1.815, 0.02]], crownPower: 3,
      section: [[0, 0.92], [0.16, 0.968], [0.42, 1], [0.64, 0.998], [0.86, 0.968], [1, 0.91]],
      nose: [[0.24, 0.06], [0.36, 0.005], [0.5, 0], [0.56, 0.008], [0.6, 0.03], [0.72, 0.055], [0.8, 0.1]], tail: [[0.3, 0.06], [0.42, 0.004], [0.58, 0], [0.64, 0.01], [0.67, 0.035], [0.97, 0.07]], bow: [0.18, 0.14],
      arch: { radius: 0.318, flare: 0.022, lip: paint },
      edge: { at: 0.88, deep: [[-1.75, 0], [-1.4, 0.008], [0, 0.011], [1.4, 0.009], [1.7, 0]] },
    },
    cabin: {
      screen: [[0, -0.92], [0.5, -0.63], [1, -0.26]], back: [[0, 1.745], [0.5, 1.63], [1, 1.45]],
      roof: [[-0.26, 1.34], [0.15, 1.396], [0.8, 1.4], [1.45, 1.35]], crown: 0.036,
      low: [[-0.92, 0.715], [0, 0.758], [1.1, 0.765], [1.745, 0.705]], high: [[-0.26, 0.58], [0.4, 0.61], [1.45, 0.575]], bulge: 0.02, bow: [0.16, 0.13],
    },
    bodyCuts: [
      one('front', grow(grille, 0.005), GAP), one('front', grille, GAP), ...bars('front', [0.632, 0.655, 0.678], 0.3, 0.009, plastic),
      ...both('front', grow(lamp, 0.007), GAP), ...both('front', lamp, housing), ...lampEye(0.475, 0.65, 0.059, lamps.head),
      ...both('front', rounded([[0.575, 0.6], [1, 0.595], [1, 0.707], [0.59, 0.706]], 0.012), amber), one('side', grow(lampSide, 0.007), GAP), one('side', lampSide, amber),
      // the lower half of the bumpers and a strip along the doors are left in black
      ...both('front', strip([0.33, 0.565], [1, 0.567], 0.007), GAP), one('front', rect(-1, 0, 1, 0.41), plastic), one('side', rect(-2.2, 0, -1.5, 0.41), plastic),
      one('front', rounded([[-0.5, 0.27], [0.5, 0.27], [0.52, 0.355], [-0.52, 0.355]], 0.02), GAP), ...bars('front', [0.297, 0.327], 0.49, 0.008, plastic),
      one('rear', rect(-1, 0, 1, 0.43), plastic), one('side', rect(1.5, 0, 2.1, 0.43), plastic), one('side', rect(-0.87, 0.15, 0.87, 0.255), plastic), one('side', rect(-0.86, 0.47, 0.86, 0.525, 0.01), plastic),
      ...both('rear', grow(tail, 0.007), GAP), ...both('rear', tail, redGlass), ...both('rear', rect(0.61, 0.845, 1, 0.895, 0.012), lamps.tail), ...both('rear', rect(0.6, 0.775, 1, 0.832, 0.01), amber), ...both('rear', rect(0.78, 0.685, 1, 0.76, 0.01), lamps.brake), ...both('rear', rect(0.59, 0.685, 0.765, 0.76, 0.01), lens),
      one('side', grow(tailSide, 0.007), GAP), one('side', tailSide, redGlass),
      one('rear', rect(-0.33, 0.67, 0.33, 0.82, 0.02), GAP), one('rear', rect(-0.322, 0.678, 0.322, 0.812, 0.016), paint), one('rear', strip([-1, 0.64], [1, 0.64], 0.009), GAP),
      ...door([-0.7, -0.75], [0.62, 0.64], 0.27, 0.93), ...flap(1.36, 0.79, paint),
      one('side', rounded([[-0.93, 0.72], [-0.86, 0.72], [-0.86, 0.75], [-0.93, 0.75]], 0.008), amber),
      ...bonnet([0.56, 0.68], [-2.0, -0.88]), one('front', strip([-1, 0.73], [1, 0.73], 0.007), GAP),
    ],
    cabinCuts: [
      ...screens(MAT.black, 0.93, 0.92),
      ...pane([[-0.72, 0.96], [0.55, 0.972], [0.55, 1.325], [-0.16, 1.312]], 0.03, [[MAT.black, 0.024]]),
      ...pane([[0.65, 0.974], [1.35, 0.985], [1.2, 1.3], [0.65, 1.325]], 0.04, [[MAT.black, 0.024]]),
      ...both('top', strip([0.53, -0.18], [0.53, 1.36], 0.012), GAP),
    ],
    steering: STEERING.hatch_small, trim: { board: 'small', lower: DARK_TRIM }, seats: seats(0x46505f, 0.98),
    wheel: (side) => cappedWheel({ r: 0.282, rim: 0.176, width: 0.165, plate: ALLOY, ring: MAT.dullSteel, holes: 9, side }),
    more: (s, { side }) => {
      handles(s, side, plastic, [0.47], 0.795);
      pipes(s, [-0.44], 0.24, 1.66, 0.018, false);
      for (const x of [-1, 1]) s.pipe(plastic, even(-0.72, 0.6, 6).map((z) => [x * (side(z, 0.497) - 0.003), 0.497, z] as const), 0.016, 8);
      s.tube(MAT.black, [0, 1.03, 1.735], [-0.28, 1.09, 1.7], 0.007, 6).tube(MAT.black, [0, 1.425, -0.05], [0, 1.6, 0.15], 0.004, 5);
      mirror(s, plastic, 0.755, 0.985, -0.58, [0.15, 0.105, 0.09]);
      plates(s, [0, 0.47, -1.912], [0, 0.745, 1.8]);
      wipers(s, 0.955, -0.94, 0.48, 0.05);
      s.box(lamps.brake, [0.22, 0.014, 0.012], [0, 1.325, 1.475]);
    },
  });
}
