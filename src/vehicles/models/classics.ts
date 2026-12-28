// Five cars somebody keeps under a roof, made in code, no badge, no lettering, no race number: the flat coupé of the early
// seventies, the red mid-engined two-seater, the silver one with doors in the roof, the round small one with its engine in
// the tail, and a big American saloon that once was a patrol car. Only the kind of car is meant, never one from a film.
import * as THREE from 'three';
import { WOOD } from '../cabin';
import { CAR_PROFILES, STEERING } from '../car-profiles';
import { ALLOY, CHROME, GAP, alloyWheel, buildCar, bumper, cappedWheel } from '../coachwork';
import { CarMetal } from '../paint';
import { even, oval, rect, rounded, strip, type P2 } from '../shell';
import { MAT, type Sketch } from '../sketch';
import type { VehicleView } from '../view';
import { amber, both, colourOf, grow, lampSet, lens, mirror, one, pane, plates, redGlass, screens, wipers, type Colours } from './car-parts';
import { GLOSS, bars, bonnet, door, handles, pipes, seats } from './cars-2005';
import { DARK_TRIM } from './hatches';

type Options = { colour?: number };
export const COLOURS_CLASSIC = {
  coupe_70s: [[0xd8560f, false], [0xd9a514, false], [0x5b7f1f, true], [0x9c1c1c, false]],
  sport_italian: [[0xb00d10, false], [0xe0b400, false]],
  gullwing: [[0xb4b8ba, true]],
  small_sixties: [[0xe4dcc0, false]],
  patrol_70s: [[0x0c0d0f, false]],
} as const satisfies Record<string, Colours>;
const plastic = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.78 });
const WHITE = new CarMetal({ color: 0xe4e4df, roughness: 0.2, metalness: 0 });
const LEATHER_RED = 0x6d1a18;

/** A round lamp standing in the metal: bright ring, glass, the light behind it. */
function roundLamp(s: Sketch, light: THREE.Material, r: number, x: number, y: number, z: number): void {
  s.add(CHROME, new THREE.TorusGeometry(r, r * 0.1, 8, 26), [x, y, z]).ball(lens, [r * 0.97, r * 0.97, r * 0.36], [x, y, z + 0.008], undefined, 16).ball(light, [r * 0.55, r * 0.55, r * 0.37], [x, y, z + 0.004], undefined, 12);
}

export function coupe70sView(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.coupe_70s;
  const paint = colourOf(p.id, COLOURS_CLASSIC.coupe_70s, o.colour);
  const lamps = lampSet();
  const grille = rect(-0.69, 0.53, 0.69, 0.68, 0.03);
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -2.06, rear: 2.25,
      half: [[-2.06, 0.745], [-1.9, 0.775], [-1.5, 0.795], [-1.215, 0.805], [0, 0.812], [1.215, 0.812], [1.8, 0.785], [2.25, 0.725]],
      sill: [[-2.06, 0.31], [-1.7, 0.24], [0, 0.215], [1.6, 0.25], [2.25, 0.36]],
      belt: [[-2.06, 0.71], [-1.9, 0.745], [-1.4, 0.79], [-0.8, 0.825], [0, 0.85], [0.9, 0.868], [1.6, 0.855], [2.25, 0.78]],
      crown: [[-2.06, 0.01], [-1.5, 0.03], [-0.8, 0.035], [1.6, 0.02], [2.25, 0.015]], crownPower: 3.6,
      section: [[0, 0.9], [0.2, 0.955], [0.55, 1], [0.72, 0.995], [0.9, 0.965], [1, 0.925]],
      nose: [[0.3, 0.12], [0.45, 0.05], [0.6, 0.01], [0.72, 0]], tail: [[0.36, 0.09], [0.5, 0.03], [0.66, 0], [0.78, 0.02]], bow: [0.07, 0.07],
      arch: { radius: 0.335, flare: 0.016, lip: paint },
      edge: { at: 0.62, deep: [[-1.9, 0], [-1.4, 0.007], [0, 0.01], [1.6, 0.008], [2.1, 0]] },
    },
    cabin: {
      screen: [[0, -0.8], [0.5, -0.5], [1, -0.16]], back: [[0, 1.72], [0.4, 1.4], [0.75, 1.08], [1, 0.8]],
      roof: [[-0.16, 1.262], [0.2, 1.31], [0.5, 1.312], [0.8, 1.285]], crown: 0.03,
      low: [[-0.8, 0.7], [0, 0.745], [0.9, 0.74], [1.72, 0.64]], high: [[-0.16, 0.56], [0.3, 0.58], [0.8, 0.555]], bulge: 0.014, bow: [0.1, 0.1],
    },
    bodyCuts: [
      // four round lamps deep in a black band, the bonnet matt black against the sun
      one('front', grow(grille, 0.01), CHROME), one('front', grille, GAP), ...bars('front', [0.56, 0.585, 0.61, 0.635, 0.66], 0.33, 0.006, MAT.frame),
      one('top', [[-0.52, -1.92], [0.52, -1.92], [0.56, -0.9], [-0.56, -0.9]], plastic), ...bonnet([0.66, 0.7], [-1.99, -0.82]),
      one('front', rect(-1, 0.25, 1, 0.38), plastic), one('rear', rect(-1, 0.3, 1, 0.43), plastic),
      // four round tail lamps in a black panel
      one('rear', rect(-0.66, 0.565, 0.66, 0.725, 0.03), GAP), ...[0.545, 0.385].flatMap((x, i) => [...both('rear', oval(x, 0.645, 0.071), CHROME), ...both('rear', oval(x, 0.645, 0.063), redGlass), ...both('rear', oval(x, 0.645, i ? 0.036 : 0.05), i ? amber : lamps.tail), ...(i ? [] : both('rear', oval(x, 0.645, 0.024), lamps.brake))]),
      one('rear', strip([-0.7, 0.745], [0.7, 0.745], 0.009), GAP),
      ...door([-0.68, -0.71], [0.62, 0.68], 0.28, 0.86), one('side', strip([-1.95, 0.61], [2.15, 0.62], 0.009), CHROME), one('side', rect(-0.86, 0.2, 0.86, 0.265), plastic),
      one('side', rounded([[-1.74, 0.55], [-1.67, 0.55], [-1.67, 0.58], [-1.74, 0.58]], 0.008), amber), { ...one('side', oval(1.4, 0.74, 0.068), CHROME), only: 1 }, { ...one('side', oval(1.4, 0.74, 0.058), paint), only: 1 },
      ...both('top', strip([0.6, 1.72], [0.6, 2.2], 0.008), GAP),
    ],
    cabinCuts: [
      ...screens(MAT.black, 0.92, 0.9),
      // no posts between the side windows; the rear one tapers to a point
      ...pane([[-0.62, 0.885], [0.6, 0.905], [0.56, 1.245], [-0.09, 1.235]], 0.025, [[CHROME, 0.026], [MAT.black, 0.017]]),
      ...pane([[0.68, 0.907], [1.3, 0.93], [0.88, 1.2], [0.64, 1.242]], 0.03, [[CHROME, 0.026], [MAT.black, 0.017]]),
    ],
    steering: STEERING.coupe_70s, trim: { wheel: 'thin', accent: MAT.frame, lower: DARK_TRIM }, seats: seats(0x232326, 0.92, 0.6),
    wheel: (side) => alloyWheel({ r: 0.305, rim: 0.178, width: 0.19, spokes: 6, arm: 0.052, side, mat: ALLOY }),
    more: (s, { side }) => {
      for (const x of [-1, 1]) {
        roundLamp(s, lamps.head, 0.072, x * 0.585, 0.605, -2.035);
        roundLamp(s, lamps.head, 0.06, x * 0.42, 0.605, -2.045);
        s.box(amber, [0.17, 0.034, 0.05], [x * 0.56, 0.475, -2.1], [0, x * -0.13, 0], 0.01); // let into the bumper
      }
      handles(s, side, CHROME, [0.48], 0.755);
      pipes(s, [-0.42], 0.27, 2.12, 0.021);
      bumper(s, CHROME, { reach: -2.13, dir: -1, half: 0.81, y: 0.475, high: 0.075, wrap: 0.36, bow: 0.08, round: 0.03 });
      bumper(s, CHROME, { reach: 2.29, dir: 1, half: 0.79, y: 0.5, high: 0.075, wrap: 0.36, bow: 0.08, round: 0.03 });
      mirror(s, CHROME, 0.75, 0.905, -0.5, [0.13, 0.085, 0.07]);
      plates(s, [0, 0.4, -2.12], [0, 0.44, 2.27]);
      wipers(s, 0.865, -0.82, 0.44, 0.06);
      s.tube(MAT.steel, [0.66, 0.84, -1.1], [0.67, 1.35, -0.86], 0.004, 5);
    },
  });
}

export function sportItalianView(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.sport_italian;
  const paint = colourOf(p.id, COLOURS_CLASSIC.sport_italian, o.colour);
  const lamps = lampSet();
  const lampTop: P2[] = rounded([[0.55, -2.04], [0.74, -1.95], [0.79, -1.6], [0.72, -1.52], [0.6, -1.68]], 0.03);
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -2.2, rear: 2.12,
      half: [[-2.2, 0.74], [-2.02, 0.84], [-1.65, 0.905], [-1.3, 0.925], [-0.4, 0.89], [0.4, 0.9], [1.3, 0.95], [1.8, 0.925], [2.12, 0.86]],
      sill: [[-2.2, 0.15], [-1.7, 0.13], [0, 0.135], [1.6, 0.16], [2.12, 0.26]],
      belt: [[-2.2, 0.475], [-2.0, 0.555], [-1.65, 0.69], [-1.3, 0.768], [-0.95, 0.765], [0, 0.785], [0.7, 0.845], [1.3, 0.885], [1.8, 0.87], [2.12, 0.83]],
      crown: [[-2.2, 0], [-1.8, -0.015], [-1.3, -0.025], [-0.9, 0], [0.8, 0.01], [2.12, 0.02]], crownPower: 4,
      wings: { high: [[-2.2, 0], [-1.9, 0.01], [-1.4, 0.03], [-0.95, 0.012], [-0.6, 0], [2.12, 0]], at: 0.78, wide: 0.22 },
      section: [[0, 0.9], [0.22, 0.95], [0.5, 1], [0.72, 0.99], [0.9, 0.94], [1, 0.86]],
      nose: [[0.15, 0.05], [0.27, 0], [0.4, 0.02], [0.5, 0.1]], tail: [[0.26, 0.12], [0.42, 0.03], [0.62, 0], [0.86, 0.03]], bow: [0.26, 0.14],
      arch: { radius: 0.358, flare: 0.026, lip: paint },
    },
    cabin: {
      screen: [[0, -1.06], [0.5, -0.66], [1, -0.2]], back: [[0, 1.78], [0.4, 1.32], [0.75, 0.86], [1, 0.46]],
      roof: [[-0.2, 1.135], [0.1, 1.172], [0.46, 1.155]], crown: 0.034,
      low: [[-1.06, 0.7], [-0.4, 0.765], [0.5, 0.75], [1.78, 0.6]], high: [[-0.2, 0.53], [0.3, 0.535], [1.78, 0.46]], bulge: 0.022, bow: [0.24, 0.12],
    },
    bodyCuts: [
      // two oval mouths low in the corners, the number plate between them
      ...both('front', rounded([[0.26, 0.2], [0.66, 0.215], [0.7, 0.345], [0.3, 0.355]], 0.05), GAP), ...both('front', strip([0.29, 0.275], [0.68, 0.28], 0.01), MAT.frame),
      ...both('top', grow(lampTop, 0.008), GAP), ...both('top', lampTop, lens), ...both('top', oval(0.675, -1.86, 0.058), CHROME), ...both('top', oval(0.675, -1.86, 0.048), lamps.head), ...both('top', oval(0.715, -1.69, 0.05), CHROME), ...both('top', oval(0.715, -1.69, 0.041), lamps.head),
      ...both('front', rect(0.5, 0.385, 0.69, 0.425, 0.015), GAP), ...both('front', rect(0.506, 0.391, 0.684, 0.419, 0.012), amber),
      // four round tail lamps on the painted tail, a dark grille and the pipes below
      ...[0.655, 0.475].flatMap((x, i) => [...both('rear', oval(x, 0.705, 0.075), GAP), ...both('rear', oval(x, 0.705, 0.068), redGlass), ...both('rear', oval(x, 0.705, i ? 0.03 : 0.052), i ? amber : lamps.tail), ...(i ? [] : both('rear', oval(x, 0.705, 0.027), lamps.brake))]),
      one('rear', rounded([[-0.72, 0.29], [0.72, 0.29], [0.76, 0.43], [-0.76, 0.43]], 0.03), GAP), ...bars('rear', [0.325, 0.36, 0.395], 0.7, 0.007, MAT.frame), one('rear', rect(-0.3, 0.475, 0.3, 0.6, 0.012), GAP), one('rear', strip([-0.82, 0.8], [0.82, 0.8], 0.008), GAP),
      // air for the engine: a long hollow running back along the door
      one('side', rounded([[0.18, 0.5], [0.76, 0.47], [0.86, 0.63], [0.72, 0.69]], 0.03), GAP), one('side', rect(-0.88, 0.09, 0.88, 0.19), GLOSS),
      ...door([-0.7, -0.68], [0.47, 0.58], 0.215, 0.85), ...bonnet([0.42, 0.66], [-2.0, -1.06]),
    ],
    cabinCuts: [
      one('front', rect(-0.94, 0.01, 0.94, 0.965, 0.05), GLOSS, true), one('front', rect(-0.91, 0.04, 0.91, 0.945, 0.05), MAT.glass, true),
      // one looks through the long rear window at the engine
      one('rear', rect(-0.8, 0.06, 0.8, 0.94, 0.06), GLOSS, true), one('rear', rect(-0.75, 0.34, 0.75, 0.9, 0.06), MAT.glass, true), ...[0.1, 0.17, 0.24].map((v) => one('rear', rect(-0.7, v, 0.7, v + 0.035), paint, true)),
      ...pane([[-0.75, 0.8], [0.47, 0.85], [0.4, 1.085], [-0.08, 1.09]], 0.03, [[GLOSS, 0.018]]), ...pane([[0.55, 0.865], [1.02, 0.905], [0.6, 1.045], [0.49, 1.065]], 0.02, [[GLOSS, 0.014]]),
    ],
    steering: STEERING.sport_italian, trim: { board: 'sport', wheel: 'sport', accent: MAT.frame, lower: DARK_TRIM, cloth: DARK_TRIM }, seats: seats(0x9c7146, null, 0.62),
    wheel: (side, i) => alloyWheel({ r: 0.325, rim: 0.236, width: i > 1 ? 0.27 : 0.22, spokes: 5, arm: 0.075, side }),
    more: (s) => {
      for (const x of [-0.56, -0.46, 0.46, 0.56]) s.tube(CHROME, [x, 0.3, 1.8], [x, 0.3, 2.04], 0.036, 16).tube(GAP, [x, 0.3, 1.98], [x, 0.3, 2.044], 0.03, 14);
      for (const x of [-1, 1]) s.box(GAP, [0.3, 0.56, 0.012], [x * 0.68, 0.46, -0.87]); // or one sees the seats through the wheel arch
      mirror(s, paint, 0.755, 0.86, -0.62, [0.17, 0.1, 0.1]);
      plates(s, [0, 0.29, -2.215], [0, 0.54, 2.12]);
      wipers(s, 0.785, -1.08, 0.5, 0.09);
    },
  });
}

export function gullwingView(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.gullwing;
  const paint = colourOf(p.id, COLOURS_CLASSIC.gullwing, o.colour);
  const lamps = lampSet();
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -2.02, rear: 2.46,
      half: [[-2.02, 0.66], [-1.85, 0.77], [-1.5, 0.845], [-1.2, 0.86], [-0.3, 0.85], [0.6, 0.86], [1.2, 0.87], [1.8, 0.82], [2.2, 0.72], [2.46, 0.6]],
      sill: [[-2.02, 0.27], [-1.7, 0.2], [0, 0.19], [1.6, 0.23], [2.46, 0.38]],
      belt: [[-2.02, 0.68], [-1.85, 0.745], [-1.4, 0.825], [-0.8, 0.865], [0, 0.885], [0.9, 0.895], [1.6, 0.86], [2.1, 0.75], [2.46, 0.6]],
      crown: [[-2.02, 0.03], [-1.5, 0.075], [-0.7, 0.08], [0.9, 0.03], [1.7, 0.07], [2.46, 0.05]], crownPower: 2.4,
      section: [[0, 0.86], [0.18, 0.945], [0.45, 1], [0.66, 0.99], [0.86, 0.93], [1, 0.83]],
      nose: [[0.27, 0.12], [0.4, 0.03], [0.52, 0], [0.62, 0.03], [0.72, 0.12]], tail: [[0.38, 0.12], [0.5, 0.02], [0.58, 0.02], [0.66, 0.08]], bow: [0.22, 0.32],
      arch: { radius: 0.362, flare: 0.022, lip: paint },
    },
    cabin: {
      screen: [[0, -0.42], [0.5, -0.24], [1, 0.02]], back: [[0, 1.5], [0.4, 1.3], [0.75, 1.06], [1, 0.82]],
      roof: [[0.02, 1.225], [0.3, 1.27], [0.55, 1.272], [0.82, 1.245]], crown: 0.036,
      low: [[-0.42, 0.67], [0.3, 0.7], [1, 0.68], [1.5, 0.58]], high: [[0.02, 0.48], [0.4, 0.5], [0.82, 0.47]], bulge: 0.026, bow: [0.22, 0.2],
    },
    bodyCuts: [
      // a wide mouth with one bright bar across and nothing on it
      one('front', rounded([[-0.45, 0.405], [0.45, 0.405], [0.5, 0.5], [0.43, 0.6], [-0.43, 0.6], [-0.5, 0.5]], 0.06), CHROME), one('front', rounded([[-0.43, 0.42], [0.43, 0.42], [0.478, 0.5], [0.415, 0.585], [-0.415, 0.585], [-0.478, 0.5]], 0.055), GAP), one('front', strip([-0.47, 0.5], [0.47, 0.5], 0.022), CHROME),
      // gills behind the front wheel under two bright strips
      one('side', rounded([[-0.72, 0.5], [-0.32, 0.5], [-0.34, 0.7], [-0.7, 0.7]], 0.03), GAP), ...[0.545, 0.6, 0.655].map((y) => one('side', strip([-0.71, y], [-0.33, y], 0.014), paint)), ...[0.565, 0.635].map((y) => one('side', strip([-0.74, y], [-0.3, y], 0.012), CHROME)),
      one('side', strip([-0.72, 0.255], [0.78, 0.255], 0.02), CHROME),
      // the door is cut high over the sill and goes on in the roof
      one('side', strip([-0.24, 0.49], [-0.25, 0.9]), GAP), one('side', strip([-0.24, 0.49], [0.72, 0.49]), GAP), one('side', strip([0.72, 0.49], [0.8, 0.9]), GAP), one('side', rect(0.1, 0.675, 0.3, 0.69), CHROME),
      ...bonnet([0.44, 0.52], [-1.72, -0.5]), ...both('top', strip([0.5, 1.6], [0.36, 2.3], 0.008), GAP), one('top', strip([-0.5, 1.6], [0.5, 1.6], 0.008), GAP),
    ],
    cabinCuts: [
      ...screens(CHROME, 0.93, 0.92, 0.06),
      ...pane([[-0.2, 0.915], [0.66, 0.925], [0.58, 1.17], [0.1, 1.175]], 0.04, [[CHROME, 0.02]]), ...pane([[0.75, 0.93], [1.16, 0.93], [0.86, 1.14], [0.68, 1.165]], 0.03, [[CHROME, 0.02]]),
      ...both('top', strip([0.2, 0.08], [0.2, 0.74], 0.01), GAP), ...both('top', strip([0.2, 0.08], [0.6, 0.06], 0.01), GAP), ...both('top', strip([0.2, 0.74], [0.6, 0.76], 0.01), GAP),
    ],
    steering: STEERING.gullwing, trim: { wheel: 'thin', accent: MAT.steel, lower: DARK_TRIM }, seats: seats(LEATHER_RED, null, 0.55),
    wheel: (side) => cappedWheel({ r: 0.335, rim: 0.19, width: 0.165, plate: paint, ring: CHROME, holes: 12, side }),
    more: (s, { side, body }) => {
      for (const x of [-1, 1]) {
        roundLamp(s, lamps.head, 0.095, x * 0.625, 0.64, -1.84);
        s.ball(amber, [0.028, 0.028, 0.02], [x * 0.6, 0.49, -1.855]);
        // brows over the wheels: a rib that runs along the shoulder and thins out at both ends
        for (const [z, l] of [[-1.2, 0.46], [1.2, 0.46]] as const) {
          const rib = new THREE.SphereGeometry(1, 24, 10).scale(0.05, 0.018, l);
          s.add(paint, rib, [x * (side(z, 0.72) - 0.012), 0.725, z], [0, 0, x * -0.5]);
        }
        // two long bulges on the bonnet
        s.ball(paint, [0.07, 0.03, 0.62], [x * 0.2, body(0.25, 1, 0.2)[1] - 0.004, -1.08], [-0.1, 0, 0], 20);
        s.ball(redGlass, [0.045, 0.068, 0.03], [x * 0.5, 0.6, 2.22], undefined, 14).ball(lamps.tail, [0.03, 0.024, 0.03], [x * 0.5, 0.598, 2.227], undefined, 10).ball(lamps.brake, [0.018, 0.018, 0.03], [x * 0.5, 0.559, 2.225], undefined, 8).ball(amber, [0.03, 0.02, 0.03], [x * 0.5, 0.64, 2.225], undefined, 12);
      }
      bumper(s, CHROME, { reach: -2.09, dir: -1, half: 0.8, y: 0.36, high: 0.07, wrap: 0.3, bow: 0.2, round: 0.03 });
      bumper(s, CHROME, { reach: 2.49, dir: 1, half: 0.75, y: 0.44, high: 0.07, wrap: 0.34, bow: 0.28, round: 0.03 });
      pipes(s, [-0.42], 0.25, 2.18, 0.026, false);
      mirror(s, CHROME, 0.66, 0.95, -0.3, [0.11, 0.08, 0.06]);
      plates(s, [0, 0.31, -2.1], [0, 0.55, 2.47]);
      wipers(s, 0.945, -0.46, 0.38, 0.07);
    },
  });
}

/** A mudguard of its own over a wheel: `r` = its radius, from the body out to `out`, longer to one side by `long`. */
function guard(s: Sketch, mat: THREE.Material, x: number, y: number, z: number, o: { r: number; out: number; from: number; to: number; long: number }): void {
  const { r, out } = o;
  const across: P2[] = [[r * 1.02, -0.05], [r * 1.02, out * 0.3], [r * 1.0, out * 0.62], [r * 0.95, out * 0.86], [r * 0.87, out], [r * 0.855, out * 0.985]];
  const g = new THREE.LatheGeometry(across.map(([a, b]) => new THREE.Vector2(a, b)), 40, 0, o.to - o.from).rotateY(o.from).rotateZ(-Math.PI / 2);
  // the lathe's circle lies in y and z now; the outside goes to +x
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * Math.sign(x), -p.getY(i), p.getZ(i) * (p.getZ(i) * o.long > 0 ? 1 + Math.abs(o.long) : 1));
  if (x > 0) g.setIndex(Array.from(g.getIndex()!.array).reverse());
  g.computeVertexNormals();
  s.add(mat, g, [x, y, z]);
}

export function smallSixtiesView(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.small_sixties;
  const paint = colourOf(p.id, COLOURS_CLASSIC.small_sixties, o.colour);
  const lamps = lampSet();
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -1.86, rear: 1.98,
      half: [[-1.86, 0.36], [-1.7, 0.45], [-1.35, 0.545], [-0.9, 0.625], [-0.4, 0.69], [0.3, 0.705], [0.9, 0.655], [1.4, 0.56], [1.8, 0.45], [1.98, 0.36]],
      sill: [[-1.86, 0.36], [-1.4, 0.31], [-0.6, 0.27], [0.6, 0.27], [1.4, 0.32], [1.98, 0.36]],
      belt: [[-1.86, 0.62], [-1.7, 0.74], [-1.4, 0.845], [-1.0, 0.92], [-0.6, 0.955], [0, 0.965], [0.7, 0.965], [1.2, 0.9], [1.65, 0.745], [1.98, 0.52]],
      crown: [[-1.86, 0.06], [-1.4, 0.1], [-0.8, 0.07], [0.6, 0.03], [1.2, 0.1], [1.7, 0.12], [1.98, 0.08]], crownPower: 2.1,
      section: [[0, 0.92], [0.2, 0.975], [0.5, 1], [0.75, 0.985], [0.9, 0.94], [1, 0.87]],
      nose: [[0.36, 0.02], [0.5, 0], [0.6, 0.03], [0.68, 0.1]], tail: [[0.36, 0.04], [0.46, 0], [0.54, 0.03], [0.6, 0.08]], bow: [0.16, 0.2],
      arch: { radius: 0.36, flare: 0, lip: paint },
    },
    cabin: {
      screen: [[0, -0.72], [0.5, -0.58], [1, -0.36]], back: [[0, 1.42], [0.35, 1.25], [0.7, 0.98], [1, 0.62]],
      roof: [[-0.36, 1.4], [-0.1, 1.462], [0.2, 1.478], [0.62, 1.425]], crown: 0.05,
      low: [[-0.72, 0.565], [0, 0.61], [0.8, 0.565], [1.42, 0.38]], high: [[-0.36, 0.5], [0, 0.53], [0.62, 0.48]], bulge: 0.035, bow: [0.1, 0.24],
    },
    bodyCuts: [
      ...door([-0.61, -0.62], [0.42, 0.44], 0.33, 0.96), one('side', strip([-1.2, 0.8], [1.15, 0.8], 0.011), CHROME), one('side', rect(0.2, 0.745, 0.36, 0.76), CHROME),
      // bonnet and engine lid: two round shields
      ...both('top', strip([0.5, -0.86], [0.42, -1.3], 0.009), GAP), ...both('top', strip([0.42, -1.3], [0.2, -1.68], 0.009), GAP), one('top', strip([-0.2, -1.68], [0.2, -1.68], 0.009), GAP), one('top', strip([-0.5, -0.86], [0.5, -0.86], 0.009), GAP), one('top', strip([0, -0.9], [0, -1.62], 0.014), CHROME),
      ...both('top', strip([0.36, 1.46], [0.32, 1.74], 0.009), GAP), one('top', strip([-0.36, 1.46], [0.36, 1.46], 0.009), GAP), one('rear', rect(-0.28, 0.42, 0.28, 0.54, 0.02), GAP), one('rear', rect(-0.27, 0.428, 0.27, 0.532, 0.016), paint),
    ],
    cabinCuts: [
      ...screens(MAT.rubber, 0.9, 0.62, 0.1),
      ...pane([[-0.52, 0.985], [0.36, 0.985], [0.36, 1.345], [-0.29, 1.34]], 0.05, [[CHROME, 0.022], [MAT.rubber, 0.015]]), ...pane([[0.46, 0.985], [0.98, 0.98], [0.76, 1.24], [0.46, 1.335]], 0.06, [[CHROME, 0.022], [MAT.rubber, 0.015]]),
    ],
    steering: STEERING.small_sixties, trim: { board: 'small', wheel: 'thin', dash: paint, accent: MAT.cream, lower: DARK_TRIM }, seats: seats(0x6d5a42, 0.86, 0.5),
    wheel: (side) => cappedWheel({ r: 0.325, rim: 0.19, width: 0.15, plate: CHROME, ring: MAT.cream, holes: 10, side }),
    more: (s) => {
      for (const x of [-1, 1]) {
        guard(s, paint, x * 0.5, 0.345, -1.2, { r: 0.435, out: 0.265, from: -0.42, to: Math.PI + 0.28, long: -0.14 });
        guard(s, paint, x * 0.52, 0.345, 1.2, { r: 0.435, out: 0.245, from: -0.28, to: Math.PI + 0.42, long: 0.16 });
        // running board between them
        s.box(plastic, [0.17, 0.035, 1.5], [x * 0.7, 0.29, 0], undefined, 0.014).box(CHROME, [0.012, 0.016, 1.46], [x * 0.787, 0.295, 0], undefined, 0.005);
        // upright round lamps on the front guards, small ones on top of them
        roundLamp(s, lamps.head, 0.088, x * 0.625, 0.665, -1.6);
        s.ball(paint, [0.094, 0.096, 0.15], [x * 0.625, 0.66, -1.5], undefined, 18);
        s.ball(CHROME, [0.026, 0.02, 0.06], [x * 0.64, 0.8, -1.28], undefined, 12).ball(amber, [0.021, 0.018, 0.02], [x * 0.64, 0.8, -1.335], undefined, 10);
        s.ball(CHROME, [0.052, 0.082, 0.05], [x * 0.64, 0.62, 1.63], undefined, 16).ball(redGlass, [0.045, 0.074, 0.05], [x * 0.64, 0.62, 1.64], undefined, 16).ball(lamps.tail, [0.03, 0.022, 0.05], [x * 0.64, 0.584, 1.646], undefined, 10).ball(lamps.brake, [0.024, 0.015, 0.05], [x * 0.64, 0.624, 1.645], undefined, 10).ball(amber, [0.032, 0.02, 0.05], [x * 0.64, 0.662, 1.65], undefined, 12);
        for (const [z, d] of [[-1.97, -1], [2.06, 1]] as const) s.box(CHROME, [0.045, 0.17, 0.04], [x * 0.36, 0.42, z + d * 0.01], undefined, 0.018);
      }
      bumper(s, CHROME, { reach: -1.96, dir: -1, half: 0.74, y: 0.4, high: 0.075, wrap: 0.22, bow: 0.12, round: 0.03 });
      bumper(s, CHROME, { reach: 2.05, dir: 1, half: 0.74, y: 0.41, high: 0.075, wrap: 0.22, bow: 0.12, round: 0.03 });
      pipes(s, [-0.16], 0.27, 2.02, 0.016);
      mirror(s, CHROME, 0.66, 0.985, -0.5, [0.1, 0.08, 0.05]);
      plates(s, [0, 0.4, -1.995], [0, 0.55, 1.985]);
      wipers(s, 0.98, -0.77, 0.34, 0.04);
    },
  });
}

export function patrol70sView(o: Options = {}): VehicleView {
  const p = CAR_PROFILES.patrol_70s;
  const paint = colourOf(p.id, COLOURS_CLASSIC.patrol_70s, o.colour);
  const lamps = lampSet();
  const grille = rect(-0.42, 0.56, 0.42, 0.745, 0.015);
  return buildCar({
    profile: p, paint, lamps,
    body: {
      front: -2.62, rear: 2.82,
      half: [[-2.62, 0.92], [-2.45, 0.95], [-1.9, 0.975], [-1.55, 0.98], [0, 0.985], [1.55, 0.985], [2.4, 0.965], [2.82, 0.925]],
      sill: [[-2.62, 0.33], [-2.2, 0.26], [0, 0.235], [2.1, 0.27], [2.82, 0.38]],
      belt: [[-2.62, 0.8], [-2.4, 0.835], [-1.6, 0.875], [-0.85, 0.905], [0, 0.915], [1.3, 0.925], [2.1, 0.905], [2.82, 0.86]],
      crown: [[-2.62, 0.01], [-1.8, 0.03], [-0.85, 0.035], [2, 0.02], [2.82, 0.01]], crownPower: 4.4,
      section: [[0, 0.91], [0.18, 0.955], [0.5, 1], [0.64, 1], [0.7, 0.985], [0.92, 0.955], [1, 0.925]],
      nose: [[0.33, 0.09], [0.5, 0.02], [0.66, 0], [0.82, 0.02]], tail: [[0.38, 0.09], [0.52, 0.02], [0.7, 0], [0.86, 0.03]], bow: [0.06, 0.06],
      arch: { radius: 0.385, flare: 0.012, lip: paint },
      edge: { at: 0.66, deep: [[-2.5, 0], [-2.0, 0.012], [0, 0.016], [2.2, 0.012], [2.7, 0]] },
    },
    cabin: {
      screen: [[0, -0.95], [0.5, -0.64], [1, -0.26]], back: [[0, 1.75], [0.5, 1.5], [1, 1.22]],
      roof: [[-0.26, 1.352], [0.2, 1.395], [0.8, 1.395], [1.22, 1.36]], crown: 0.03,
      low: [[-0.95, 0.83], [0, 0.875], [1.1, 0.87], [1.75, 0.8]], high: [[-0.26, 0.64], [0.4, 0.67], [1.22, 0.645]], bulge: 0.014, bow: [0.14, 0.12],
    },
    bodyCuts: [
      // the doors white, everything before and behind them black: the paint of a patrol car with its signs taken off
      one('side', [[-0.77, 0.2], [1.02, 0.2], [1.2, 0.95], [-0.8, 0.95]], WHITE),
      one('front', grow(grille, 0.016), CHROME), one('front', grille, GAP), ...bars('front', [0.585, 0.61, 0.635, 0.66, 0.685, 0.71], 0.415, 0.008, MAT.steel),
      ...both('front', rect(0.45, 0.56, 0.9, 0.745, 0.015), CHROME), ...both('front', rect(0.465, 0.575, 0.885, 0.73, 0.012), GAP),
      one('side', rect(-2.52, 0.6, -2.36, 0.68, 0.01), amber),
      // long flat tail lamps, three fields each
      ...both('rear', rect(0.42, 0.63, 0.905, 0.775, 0.014), CHROME), ...both('rear', rect(0.434, 0.644, 0.891, 0.761, 0.01), redGlass), ...both('rear', rect(0.59, 0.655, 0.73, 0.75, 0.008), lamps.brake), ...both('rear', rect(0.745, 0.655, 0.88, 0.75, 0.008), lamps.tail), ...both('rear', rect(0.445, 0.655, 0.575, 0.697, 0.008), lens), ...both('rear', rect(0.445, 0.705, 0.575, 0.75, 0.008), amber),
      one('side', rect(2.56, 0.62, 2.72, 0.69, 0.01), redGlass), one('rear', rect(-0.36, 0.63, 0.36, 0.775, 0.01), GAP), one('rear', strip([-0.9, 0.79], [0.9, 0.79], 0.009), GAP),
      ...door([-0.8, -0.83], [0.2, 0.22], 0.28, 0.93), ...door([0.2, 0.22], [1.0, 1.2], 0.28, 0.6), one('side', strip([1.0, 0.6], [1.2, 0.93]), GAP), one('side', strip([-2.45, 0.255], [2.6, 0.255], 0.02), CHROME),
      ...bonnet([0.82, 0.84], [-2.54, -0.95]), ...both('top', strip([0.3, -2.5], [0.42, -1.0], 0.006), GAP), one('top', strip([-0.8, 1.8], [0.8, 1.8], 0.009), GAP), ...both('top', strip([0.8, 1.8], [0.8, 2.75], 0.009), GAP),
    ],
    cabinCuts: [
      one('top', rect(-0.9, -0.5, 0.9, 1.5), WHITE),
      ...screens(MAT.black, 0.93, 0.91),
      ...pane([[-0.72, 0.945], [0.155, 0.95], [0.155, 1.325], [-0.17, 1.318]], 0.02, [[CHROME, 0.03], [MAT.black, 0.02]]), ...pane([[0.255, 0.95], [1.12, 0.955], [1.36, 0.975], [1.13, 1.3], [0.255, 1.33]], 0.025, [[CHROME, 0.03], [MAT.black, 0.02]]),
    ],
    steering: STEERING.patrol_70s, trim: { automatic: true, wheel: 'thin', accent: WOOD, lower: DARK_TRIM }, seats: seats(0x2c2622, 1.0, 0.56),
    wheel: (side) => cappedWheel({ r: 0.352, rim: 0.198, width: 0.2, plate: CHROME, ring: GAP, holes: 8, side }),
    more: (s, { side }) => {
      for (const x of [-1, 1]) for (const [d, r] of [[0.785, 0.07], [0.575, 0.07]] as const) roundLamp(s, lamps.head, r, x * d, 0.652, -2.59);
      handles(s, side, CHROME, [0.08, 0.92], 0.8);
      pipes(s, [-0.6], 0.27, 2.62, 0.028);
      bumper(s, CHROME, { reach: -2.76, dir: -1, half: 0.99, y: 0.48, high: 0.14, wrap: 0.4, bow: 0.07, round: 0.04 });
      bumper(s, CHROME, { reach: 2.95, dir: 1, half: 0.98, y: 0.5, high: 0.14, wrap: 0.4, bow: 0.07, round: 0.04 });
      for (const x of [-1, 1]) s.box(amber, [0.2, 0.05, 0.05], [x * 0.66, 0.48, -2.735], [0, x * -0.09, 0], 0.012); // let into the bumper
      // steel frame before the grille, a search lamp at the driver's pillar, the bare feet of the light bar that was sold
      for (const x of [-0.3, 0.3]) s.box(MAT.black, [0.05, 0.36, 0.05], [x, 0.6, -2.81], undefined, 0.012);
      for (const y of [0.52, 0.72]) s.tube(MAT.black, [-0.42, y, -2.815], [0.42, y, -2.815], 0.022, 10);
      s.tube(CHROME, [-0.83, 0.97, -0.68], [-0.9, 1.04, -0.74], 0.012, 8).ball(CHROME, [0.065, 0.065, 0.06], [-0.92, 1.07, -0.75], undefined, 16).ball(lens, [0.056, 0.056, 0.03], [-0.92, 1.07, -0.8], undefined, 14);
      for (const x of [-0.42, 0.42]) s.box(MAT.dullSteel, [0.05, 0.02, 0.16], [x, 1.42, 0.3], undefined, 0.006);
      s.tube(MAT.black, [0.72, 0.89, 2.3], [0.72, 1.5, 2.5], 0.004, 5);
      for (const x of [-1, 1]) s.pipe(CHROME, even(-0.8, 1.0, 8).map((z) => [x * (side(z, 0.585) + 0.004), 0.585, z] as const), 0.009, 6);
      mirror(s, CHROME, 0.855, 0.985, -0.66, [0.16, 0.09, 0.07]);
      plates(s, null, [0, 0.703, 2.83]);
      wipers(s, 0.945, -0.98, 0.52, 0.06);
    },
  });
}
