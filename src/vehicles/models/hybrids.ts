// Three hybrid prototypes of the 2010s and after, made in code like the older racing cars (racers.ts): the shapes, fins, lamps and
// plain colours one knows them by, but no badge, no sponsor and no lettering. Their drive is in ../hybrid/.
import * as THREE from 'three';
import { CAR_PROFILES, STEERING } from '../car-profiles';
import { ALLOY, GAP, buildCar, bumper, lacquer, type BodyShape, type CabinShape } from '../coachwork';
import { HybridRacer } from '../hybrid';
import { oval, rect, rounded, strip, type Cut, type P2 } from '../shell';
import { MAT, type Sketch } from '../sketch';
import type { VehicleView } from '../view';
import { amber, both, colourOf, darkHousing, grow, lampSet, mirror, one, redGlass, type Colours } from './car-parts';
import { CARBON, GUNMETAL, SUEDE, centreLock, hump, lyingDriver, metal, wing } from './racers';

type Options = { colour?: number };
type Id = 'proto_hybrid_v4' | 'proto_hybrid_v6' | 'proto_hybrid_v8';
export const HYBRID_COLOURS = {
  proto_hybrid_v4: [[0xeceded, false], [0x1b1d20, false]],
  proto_hybrid_v6: [[0xf0f1f0, false], [0x1f4fa8, false]],
  proto_hybrid_v8: [[0xe9eaec, false], [0x202226, false]],
} as const satisfies Record<Id, Colours>;

const [BLACK, RED, GREY, BLUE, NAVY] = [0x101114, 0xc4141c, 0x8b9096, 0x1f56b8, 0x18285e].map((c) => metal(c, 0.18, 0));

interface Shape {
  id: Id;
  o: Options;
  body: BodyShape;
  cabin: CabinShape;
  /** Side window, [z, y]. */
  window: readonly P2[];
  /** Coloured fields of the coat, under everything else. */
  coat: { body: readonly Cut[]; cabin: readonly Cut[] };
  /** Lamps, given their materials. */
  lights: (l: ReturnType<typeof lampSet>) => Cut[];
  /** The light behind that flashes while the motor recovers. */
  flash: readonly [y: number, z: number];
  spine: Parameters<typeof hump>[2] & { mat: THREE.Material | null };
  /** Outline of the fin on the spine, [z, y], and its colour. */
  fin: { shape: readonly P2[]; mat: THREE.Material | null };
  wing: { z: number; y: number; deep: number; wide: number; plate: readonly P2[]; colour: THREE.Material | null; plateColour: THREE.Material };
  wheels: { spokes: number; arm: number; mat: THREE.Material; pairs?: boolean };
  mirrors: { x: number; y: number; z: number; mat: THREE.Material };
  cuts: readonly Cut[];
  more?: (s: Sketch, paint: THREE.Material) => void;
}

/** Flashes a second of the lamp behind while energy is recovered. */
const FLASHES = 4;

function build(c: Shape): VehicleView {
  const p = CAR_PROFILES[c.id];
  const paint = colourOf(c.id, HYBRID_COLOURS[c.id], c.o.colour);
  const lamps = lampSet();
  const flash = MAT.lampRed.clone();
  const [sx, sy] = STEERING[c.id];
  const { rear, front } = c.body;
  const view = lyingDriver(buildCar({
    profile: p, paint, lamps, dash: 0.16, body: c.body, cabin: c.cabin,
    bodyCuts: [
      ...c.coat.body,
      one('side', rect(p.wheels[0]!.z + 0.4, 0.03, p.wheels[2]!.z - 0.4, 0.13), CARBON),
      // the tail is open: air from under the floor, and the hot side of the engine
      one('rear', rounded([[-0.84, 0.1], [0.84, 0.1], [0.84, 0.44], [-0.84, 0.44]], 0.04), GAP),
      // slots over the wheels: what they churn has to get out
      ...[-0.1, -0.03, 0.04].flatMap((d) => both('top', strip([0.62, p.wheels[0]!.z + d], [0.8, p.wheels[0]!.z + d], 0.032), GAP)),
      ...c.cuts, ...c.lights(lamps),
    ],
    cabinCuts: [
      ...c.coat.cabin,
      one('front', rect(-0.97, 0.01, 0.97, 0.95, 0.05), GAP, true), one('front', rect(-0.94, 0.05, 0.94, 0.9, 0.05), MAT.glass, true),
      one('side', rounded(grow(c.window, 0.014), 0.05), GAP), one('side', rounded(c.window, 0.04), MAT.glass),
    ],
    steering: STEERING[c.id], trim: { kind: 'race' }, seats: { mat: SUEDE, rear: null, high: 0.5 },
    wheel: (side, i) => centreLock({ r: p.wheelRadius, rim: 0.232, width: i > 1 ? 0.33 : 0.31, ...c.wheels, side }, side > 0 ? RED : BLUE),
    more: (s) => {
      hump(s, c.spine.mat ?? paint, c.spine);
      s.slab(c.fin.mat ?? paint, c.fin.shape, 0.02);
      // the box over the roof that feeds the engine
      const top = c.spine.top[0]![1];
      const z = c.spine.z[0];
      s.box(GAP, [0.24, 0.07, 0.02], [0, top + 0.012, z + 0.06], [-0.2, 0, 0], 0.008);
      // floor, splitter, diffuser
      bumper(s, CARBON, { reach: front - 0.03, dir: -1, half: 0.88, y: 0.075, high: 0.024, wrap: 0.32, bow: 0.16, round: 0.16 });
      for (const x of [-0.62, -0.31, 0, 0.31, 0.62]) s.box(CARBON, [0.014, 0.26, 0.4], [x, 0.22, rear - 0.16]);
      s.box(CARBON, [1.7, 0.014, 0.5], [0, 0.15, rear - 0.24], [-0.3, 0, 0]).box(MAT.engine, [0.5, 0.18, 0.3], [0, 0.34, rear - 0.24], undefined, 0.05);
      s.box(flash, [0.1, 0.05, 0.02], [0, c.flash[0], c.flash[1]], undefined, 0.006);
      // the wing between its end plates, on two swan necks
      const w = c.wing;
      wing(s, CARBON, w.z, w.y, w.deep, w.wide);
      wing(s, w.colour ?? paint, w.z + w.deep * 0.86, w.y + w.deep * 0.33, w.deep * 0.38, w.wide);
      for (const x of [-1, 1]) {
        s.slab(w.plateColour, rounded(w.plate, 0.035), 0.018, (x * w.wide) / 2);
        s.slab(CARBON, [[w.z - 0.3, w.y - 0.36], [w.z - 0.08, w.y - 0.36], [w.z + 0.02, w.y - 0.02], [w.z + 0.16, w.y + 0.07], [w.z + 0.13, w.y + 0.12], [w.z - 0.08, w.y + 0.08]], 0.014, x * 0.2);
        s.tube(CARBON, [x * (c.mirrors.x - 0.02), c.mirrors.y - 0.16, c.mirrors.z + 0.06], [x * (c.mirrors.x + 0.06), c.mirrors.y, c.mirrors.z], 0.011, 6);
      }
      mirror(s, c.mirrors.mat, c.mirrors.x, c.mirrors.y, c.mirrors.z, [0.15, 0.085, 0.1]);
      // one long wiper, standing upright in the middle of the round screen
      s.tube(MAT.black, [sx * 0.2, sy + 0.12, c.cabin.screen[0]![1] - 0.02], [sx * 0.2, c.cabin.roof[0]![1] - 0.1, c.cabin.screen[2]![1] - 0.17], 0.007, 5);
      c.more?.(s, paint);
    },
  }));
  let time = 0;
  view.animate = (car, dt) => {
    const recovers = car instanceof HybridRacer && (car.hybrid?.power ?? 0) < -5000;
    time = recovers ? time + (Number.isFinite(dt) ? dt : 0) : 0;
    flash.emissiveIntensity = recovers && (time * FLASHES) % 1 < 0.5 ? 2.6 : 0.12;
  };
  return view;
}

/** The three of them have the same rules to obey: a long low body between tall wings, side pods that are drawn in, a round cabin in the middle. */
const SECTION: readonly P2[] = [[0, 0.93], [0.12, 0.975], [0.5, 1], [0.8, 0.985], [0.94, 0.94], [1, 0.86]];
/** Dark hollows: under the nose beside its keel, behind the front wheels, and the mouth of the side pod. */
const hollows = (nose: number): Cut[] => [
  ...both('front', rounded([[nose, 0.11], [0.88, 0.12], [0.86, 0.25], [nose + 0.02, 0.27]], 0.03), GAP),
  one('side', rounded([[-1.06, 0.14], [-0.66, 0.16], [-0.42, 0.44], [-0.62, 0.56], [-1.06, 0.6]], 0.05), GAP), ...[0.25, 0.34, 0.43].map((y) => one('side', strip([-1.04, y], [-0.56, y + 0.03], 0.012), CARBON)),
];

// ------------------------------------------------------------------ white, black and red: the one with four cylinders
export function protoHybridV4View(o: Options = {}): VehicleView {
  const LAMP: P2[] = [[0.54, -2.13], [0.72, -2.1], [0.795, -1.98], [0.8, -1.7], [0.64, -1.74]];
  return build({
    id: 'proto_hybrid_v4', o,
    body: {
      front: -2.36, rear: 2.18,
      half: [[-2.36, 0.88], [-2.1, 0.94], [-1.475, 0.95], [-0.8, 0.9], [0.3, 0.9], [1.475, 0.95], [2.18, 0.92]],
      sill: [[-2.36, 0.1], [-1.9, 0.07], [0, 0.07], [1.7, 0.09], [2.18, 0.18]],
      belt: [[-2.36, 0.3], [-2.15, 0.46], [-1.85, 0.66], [-1.475, 0.76], [-1.1, 0.7], [-0.6, 0.57], [0, 0.55], [0.7, 0.62], [1.2, 0.76], [1.6, 0.77], [2.18, 0.7]],
      crown: [[-2.36, 0.02], [-2.1, -0.06], [-1.475, -0.2], [-1.0, -0.08], [-0.6, 0.03], [0.4, 0.04], [0.8, -0.02], [1.475, -0.13], [2.18, -0.07]], crownPower: 6, section: SECTION,
      nose: [[0.1, 0.08], [0.2, 0], [0.32, 0.12]], tail: [[0.18, 0.08], [0.5, 0], [0.75, 0.02]], bow: [0.26, 0.04],
      arch: { radius: 0.378, flare: 0.004, lip: lacquer(0x101114, false) },
      wings: { high: [[-2.36, 0], [-2.1, 0.1], [-1.7, 0.21], [-1.4, 0.23], [-1.05, 0.14], [-0.65, 0.01], [0.6, 0.01], [1.1, 0.09], [1.475, 0.12], [2.18, 0.03]], at: 0.74, wide: 0.27, valley: 0.44 },
    },
    cabin: {
      screen: [[0, -1.02], [0.5, -0.78], [1, -0.36]], back: [[0, 1.0], [0.5, 0.9], [1, 0.5]], roof: [[-0.36, 0.985], [0.0, 1.005], [0.5, 0.97]], crown: 0.045,
      low: [[-1.02, 0.55], [-0.3, 0.58], [0.52, 0.555], [1.0, 0.34]], high: [[-0.36, 0.38], [0.5, 0.34], [1.0, 0.16]], bulge: 0.03, bow: [0.38, 0.12],
    },
    window: [[-0.62, 0.68], [0.16, 0.68], [0.06, 0.9], [-0.28, 0.93]],
    coat: {
      // black from the roof back over the spine, a red line that divides it from the white
      body: [one('side', [[-0.5, 0.05], [0.75, 0.05], [1.12, 0.8], [0.72, 0.8]], BLACK), one('side', [[0.72, 0.05], [0.82, 0.05], [1.17, 0.8], [1.1, 0.8]], RED), one('top', rect(-0.34, -2.5, -0.06, -0.9), BLACK), one('top', rect(-0.05, -2.5, 0.02, -0.9), RED), ...both('top', rect(0.42, 0.5, 0.52, 2.3), GREY)],
      cabin: [one('top', rect(-1, -1, 1, 1.2), BLACK), one('side', [[-0.9, 0.93], [1, 0.8], [1, 1.2], [-0.9, 1.2]], BLACK), one('rear', rect(-1, 0, 1, 1), BLACK, true)],
    },
    // four points of light in each front wing
    lights: (l) => [
      ...both('top', rounded(LAMP, 0.05), GAP), ...both('top', rounded(grow(LAMP, -0.012), 0.04), darkHousing),
      ...([[0.635, -2.05], [0.715, -2.01], [0.665, -1.91], [0.745, -1.87]] as const).flatMap(([x, z]) => [...both('top', oval(x, z, 0.034, 0.04), ALLOY), ...both('top', oval(x, z, 0.026, 0.031), l.head)]),
      ...both('front', rounded([[0.68, 0.275], [0.85, 0.275], [0.85, 0.315], [0.68, 0.315]], 0.008), amber),
      ...both('rear', rounded([[0.6, 0.5], [0.89, 0.5], [0.89, 0.62], [0.6, 0.62]], 0.03), redGlass), ...both('rear', rect(0.62, 0.515, 0.76, 0.545, 0.005), l.tail), ...both('rear', rect(0.62, 0.565, 0.87, 0.605, 0.005), l.brake), ...both('rear', rect(0.785, 0.51, 0.875, 0.555, 0.005), amber),
    ],
    flash: [0.52, 2.15],
    spine: { z: [0.44, 2.1], half: [[0.44, 0.37], [0.7, 0.38], [1.4, 0.26], [2.1, 0.12]], top: [[0.44, 1.0], [0.6, 1.0], [1.3, 0.84], [2.1, 0.64]], foot: 0.5, mat: null },
    fin: { shape: [[0.62, 0.96], [0.95, 1.0], [1.75, 1.0], [2.12, 0.97], [2.12, 0.58], [1.3, 0.72]], mat: null },
    wing: { z: 1.98, y: 0.9, deep: 0.26, wide: 1.8, plate: [[1.9, 0.6], [2.26, 0.6], [2.33, 0.72], [2.33, 1.02], [1.98, 1.02], [1.9, 0.94]], colour: BLACK, plateColour: BLACK },
    wheels: { spokes: 10, arm: 0.026, mat: metal(0x1c1d20, 0.3, 0.6) },
    mirrors: { x: 0.62, y: 0.86, z: -0.86, mat: BLACK },
    cuts: [...hollows(0.5), one('front', rounded([[-0.4, 0.12], [0.4, 0.12], [0.36, 0.2], [-0.36, 0.2]], 0.03), GAP), one('side', rounded([[0.5, 0.3], [0.86, 0.3], [0.9, 0.46], [0.62, 0.48]], 0.04), GAP)],
  });
}

// ------------------------------------------------------------------ white in front, blue behind: the one with six
export function protoHybridV6View(o: Options = {}): VehicleView {
  const LAMP: P2[] = [[0.62, -2.18], [0.74, -2.15], [0.8, -2.0], [0.81, -1.62], [0.72, -1.66]];
  const back = o.colour === 1 ? NAVY : BLUE;
  return build({
    id: 'proto_hybrid_v6', o,
    body: {
      front: -2.4, rear: 2.16,
      half: [[-2.4, 0.84], [-2.15, 0.93], [-1.475, 0.95], [-0.8, 0.86], [0.3, 0.88], [1.475, 0.95], [2.16, 0.93]],
      sill: [[-2.4, 0.12], [-1.9, 0.07], [0, 0.07], [1.7, 0.09], [2.16, 0.18]],
      belt: [[-2.4, 0.34], [-2.2, 0.52], [-1.9, 0.7], [-1.475, 0.77], [-1.15, 0.7], [-0.7, 0.52], [0, 0.5], [0.6, 0.58], [1.15, 0.76], [1.6, 0.78], [2.16, 0.74]],
      crown: [[-2.4, 0.06], [-2.1, 0], [-1.475, -0.14], [-1.0, -0.01], [-0.6, 0.09], [0.4, 0.09], [0.8, 0.02], [1.475, -0.14], [2.16, -0.1]], crownPower: 5, section: SECTION,
      nose: [[0.12, 0.12], [0.26, 0], [0.4, 0.08]], tail: [[0.18, 0.08], [0.5, 0], [0.75, 0.0]], bow: [0.12, 0.02],
      arch: { radius: 0.378, flare: 0.004, lip: lacquer(0x101114, false) },
      wings: { high: [[-2.4, 0], [-2.15, 0.08], [-1.8, 0.17], [-1.4, 0.21], [-1.1, 0.12], [-0.7, 0.0], [0.6, 0.0], [1.1, 0.1], [1.475, 0.13], [2.16, 0.07]], at: 0.77, wide: 0.24, valley: 0.46 },
    },
    cabin: {
      screen: [[0, -1.12], [0.5, -0.84], [1, -0.4]], back: [[0, 1.0], [0.5, 0.9], [1, 0.46]], roof: [[-0.4, 0.98], [-0.05, 1.005], [0.46, 0.98]], crown: 0.045,
      low: [[-1.12, 0.52], [-0.35, 0.55], [0.52, 0.53], [1.0, 0.34]], high: [[-0.4, 0.4], [0.46, 0.36], [1.0, 0.16]], bulge: 0.02, bow: [0.36, 0.12],
    },
    window: [[-0.7, 0.67], [0.2, 0.67], [0.2, 0.9], [-0.32, 0.92]],
    coat: {
      // the colour comes in from behind in one sweep, with a red edge
      body: [
        one('side', [[-0.35, 0.05], [2.5, 0.05], [2.5, 1.2], [0.95, 1.2]], back), one('side', [[-0.47, 0.05], [-0.35, 0.05], [0.95, 1.2], [0.83, 1.2]], RED),
        one('top', rect(-1.2, 0.42, 1.2, 2.5), back), one('rear', rect(-1.2, 0, 1.2, 1), back),
        ...both('top', [[0.3, -2.6], [0.42, -2.6], [0.62, -0.9], [0.5, -0.9]], back), ...both('top', [[0.42, -2.6], [0.47, -2.6], [0.67, -0.9], [0.62, -0.9]], RED), ...both('front', rect(0.3, 0, 0.42, 0.6), back), ...both('front', rect(0.42, 0, 0.47, 0.6), RED),
      ],
      cabin: [one('side', [[0.3, 0.4], [1.3, 0.4], [1.3, 1.2], [0.52, 1.2]], back), one('top', rect(-1, 0.36, 1, 1.3), back), one('rear', rect(-1, 0, 1, 1), back, true), one('top', rect(-0.6, -0.6, 0.6, -0.12), BLACK)],
    },
    // three tall bars one behind the other at the outer edge of each wing
    lights: (l) => [
      ...both('top', rounded(LAMP, 0.04), GAP), ...both('top', rounded(grow(LAMP, -0.011), 0.035), darkHousing),
      ...([[-2.09, 0.665], [-1.97, 0.69], [-1.85, 0.705]] as const).flatMap(([z, x]) => [...both('top', rounded([[x, z], [x + 0.065, z + 0.015], [x + 0.065, z + 0.085], [x, z + 0.07]], 0.015), l.head)]),
      ...both('front', rounded([[0.62, 0.29], [0.8, 0.29], [0.8, 0.33], [0.62, 0.33]], 0.008), amber),
      ...both('rear', rounded([[0.76, 0.46], [0.9, 0.46], [0.9, 0.7], [0.76, 0.7]], 0.02), redGlass), ...both('rear', rect(0.775, 0.475, 0.815, 0.685, 0.004), l.tail), ...both('rear', rect(0.83, 0.565, 0.888, 0.685, 0.004), l.brake), ...both('rear', rect(0.83, 0.475, 0.888, 0.548, 0.004), amber),
    ],
    flash: [0.5, 2.14],
    spine: { z: [0.42, 2.06], half: [[0.42, 0.38], [0.6, 0.39], [1.3, 0.2], [2.06, 0.07]], top: [[0.42, 1.0], [0.55, 1.0], [1.2, 0.86], [2.06, 0.6]], foot: 0.48, mat: back },
    fin: { shape: [[0.55, 0.96], [1.3, 0.985], [2.1, 0.985], [2.1, 0.62], [1.9, 0.56], [1.2, 0.7]], mat: back },
    wing: { z: 1.94, y: 0.895, deep: 0.28, wide: 1.8, plate: [[1.82, 0.66], [2.3, 0.56], [2.34, 0.64], [2.34, 1.03], [1.9, 1.03], [1.82, 0.96]], colour: RED, plateColour: metal(0xf0f1f0, 0.18, 0) },
    wheels: { spokes: 12, arm: 0.024, mat: metal(0x26282b, 0.3, 0.6) },
    mirrors: { x: 0.6, y: 0.85, z: -0.92, mat: BLACK },
    cuts: [...hollows(0.34), one('side', rounded([[0.56, 0.28], [0.9, 0.28], [0.9, 0.4], [0.66, 0.42]], 0.04), GAP), ...both('top', rounded([[0.6, 0.72], [0.72, 0.72], [0.72, 0.98], [0.64, 0.98]], 0.02), GAP)],
  });
}

// ------------------------------------------------------------------ long, square and broad-shouldered: the one with eight
export function protoHybridV8View(o: Options = {}): VehicleView {
  /** Bars that lean, as if cut by the wind. */
  const slash = (z: number, wide: number, mat: THREE.Material): Cut => one('side', [[z, 0.05], [z + wide, 0.05], [z + wide + 0.5, 1], [z + 0.5, 1]], mat);
  return build({
    id: 'proto_hybrid_v8', o,
    body: {
      front: -2.5, rear: 2.38,
      half: [[-2.5, 0.92], [-2.2, 0.98], [-1.575, 0.99], [-0.9, 0.94], [0.4, 0.95], [1.575, 0.99], [2.38, 0.97]],
      sill: [[-2.5, 0.13], [-2.0, 0.08], [0, 0.08], [1.8, 0.1], [2.38, 0.2]],
      belt: [[-2.5, 0.43], [-2.25, 0.57], [-1.95, 0.72], [-1.575, 0.8], [-1.2, 0.74], [-0.8, 0.64], [0, 0.62], [0.7, 0.68], [1.25, 0.81], [1.8, 0.82], [2.38, 0.8]],
      crown: [[-2.5, 0.05], [-2.2, 0.01], [-1.575, -0.12], [-1.1, -0.02], [-0.7, 0.05], [0.5, 0.05], [0.9, -0.02], [1.575, -0.13], [2.38, -0.07]], crownPower: 6,
      section: [[0, 0.95], [0.1, 0.985], [0.5, 1], [0.84, 0.99], [0.95, 0.955], [1, 0.9]],
      nose: [[0.12, 0.1], [0.24, 0.0], [0.48, 0.06]], tail: [[0.2, 0.08], [0.5, 0.02], [0.82, 0]], bow: [0.18, 0.02],
      arch: { radius: 0.394, flare: 0.004, lip: lacquer(0x101114, false) },
      wings: { high: [[-2.5, 0], [-2.2, 0.06], [-1.85, 0.13], [-1.5, 0.16], [-1.15, 0.09], [-0.75, 0.0], [0.6, 0.0], [1.15, 0.07], [1.575, 0.1], [2.38, 0.05]], at: 0.77, wide: 0.27, valley: 0.46 },
      edge: { at: 0.6, deep: [[-2.5, 0], [-1.0, 0.0], [-0.5, 0.016], [0.6, 0.02], [1.1, 0]] },
    },
    cabin: {
      screen: [[0, -1.12], [0.5, -0.84], [1, -0.42]], back: [[0, 1.05], [0.5, 0.95], [1, 0.54]], roof: [[-0.42, 1.07], [0.0, 1.095], [0.54, 1.06]], crown: 0.04,
      low: [[-1.12, 0.61], [-0.3, 0.62], [0.52, 0.59], [1.05, 0.38]], high: [[-0.42, 0.44], [0.54, 0.4], [1.05, 0.2]], bulge: 0.02, bow: [0.38, 0.1],
    },
    window: [[-0.68, 0.76], [0.22, 0.76], [0.14, 0.99], [-0.32, 1.02]],
    coat: {
      body: [slash(-0.62, 0.42, NAVY), slash(-0.2, 3, BLACK), slash(0.62, 0.05, RED), one('side', strip([-1.1, 0.16], [1.1, 0.16], 0.03), RED), one('top', rect(-1.2, 0.42, 1.2, 2.6), BLACK), one('rear', rect(-1.2, 0, 1.2, 1), BLACK), ...both('top', [[0.34, -2.7], [0.48, -2.7], [0.6, -1.0], [0.52, -1.0]], NAVY)],
      cabin: [one('top', rect(-1, -1, 1, 1.4), BLACK), one('side', [[0.32, 0.5], [1.4, 0.5], [1.4, 1.3], [0.24, 1.3]], BLACK), one('rear', rect(-1, 0, 1, 1), BLACK, true)],
    },
    // two flat strokes in front; behind, an upright on each shoulder with a long arm inwards
    lights: (l) => [
      ...both('top', rounded([[0.56, -2.26], [0.92, -2.18], [0.92, -1.92], [0.62, -2.06]], 0.03), darkHousing),
      ...([-2.17, -2.08] as const).flatMap((z) => both('top', [[0.64, z - 0.02], [0.88, z + 0.05], [0.88, z + 0.085], [0.64, z + 0.015]], l.head)),
      ...both('front', rect(0.62, 0.41, 0.84, 0.44, 0.005), amber),
      ...both('rear', rect(0.5, 0.66, 0.95, 0.74, 0.008), redGlass), ...both('rear', rect(0.85, 0.42, 0.95, 0.74, 0.008), redGlass),
      ...both('rear', rect(0.515, 0.675, 0.84, 0.725, 0.004), l.tail), ...both('rear', rect(0.865, 0.54, 0.938, 0.725, 0.004), l.brake), ...both('rear', rect(0.865, 0.435, 0.938, 0.525, 0.004), amber),
    ],
    flash: [0.52, 2.36],
    spine: { z: [0.48, 2.28], half: [[0.48, 0.42], [0.7, 0.44], [1.5, 0.26], [2.28, 0.1]], top: [[0.48, 1.09], [0.65, 1.09], [1.4, 0.92], [2.28, 0.68]], foot: 0.56, mat: BLACK },
    fin: { shape: [[0.7, 1.05], [1.2, 1.08], [2.32, 1.08], [2.32, 0.62], [1.4, 0.76]], mat: BLACK },
    wing: { z: 2.12, y: 0.98, deep: 0.27, wide: 1.86, plate: [[2.0, 0.7], [2.4, 0.7], [2.5, 0.8], [2.5, 1.12], [2.08, 1.12], [2.0, 1.04]], colour: BLACK, plateColour: BLACK },
    wheels: { spokes: 5, arm: 0.034, pairs: true, mat: GUNMETAL },
    mirrors: { x: 0.68, y: 0.94, z: -0.94, mat: BLACK },
    cuts: [
      ...hollows(0.56),
      // one low, wide mouth
      one('front', rounded([[-0.44, 0.21], [0.44, 0.21], [0.36, 0.33], [-0.36, 0.33]], 0.03), GAP),
      one('side', rounded([[0.6, 0.34], [0.98, 0.34], [0.98, 0.48], [0.7, 0.5]], 0.03), GAP), ...both('top', strip([0.66, 0.6], [0.7, 1.0], 0.05), GAP),
    ],
  });
}
