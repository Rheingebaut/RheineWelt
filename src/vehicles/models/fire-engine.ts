// Fire engines of about 2005, made here: a turntable ladder and a pump engine. Red, white stripe, blue lamps, plain lettering, no crest.
// Both face −z like every vehicle; origin on the ground in the middle.
import * as THREE from 'three';
import { lightBar } from '../../game/blaulicht/view';
import { LOESCHFAHRZEUG } from '../profiles';
import { MAT, Sketch, groundShadow, truckWheel } from '../sketch';
import { drawn, type VehicleView } from '../view';

const RED = new THREE.MeshStandardMaterial({ name: 'livery', color: 0xb80f0a, roughness: 0.32 });
const WHITE = new THREE.MeshStandardMaterial({ name: 'livery', color: 0xe9e8e2, roughness: 0.4 });
const ALU = new THREE.MeshStandardMaterial({ color: 0xa9adb0, roughness: 0.42, metalness: 0.55 });
const RADIUS = 0.5;

/** The four parts of the ladder, metres each, and how much of it stays inside the next bigger one. */
const PART = 8.6;
const INSIDE = 1.1;
/** Where the turntable stands, and how high the foot of the ladder is. */
export const TURNTABLE = { y: 1.95, z: 3.05 };
const FOOT = 0.75;

let lettering: THREE.Material | null = null;
function word(): THREE.Material {
  if (lettering) return lettering;
  const m = new THREE.MeshStandardMaterial({ name: 'words', roughness: 0.5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (typeof document === 'undefined') m.opacity = 0;
  else {
    const c = document.createElement('canvas');
    [c.width, c.height] = [768, 128];
    const g = c.getContext('2d')!;
    g.font = '700 112px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.fillText('FEUERWEHR', 384, 70, 750);
    m.map = new THREE.CanvasTexture(c);
    m.map.colorSpace = THREE.SRGBColorSpace;
    m.map.anisotropy = 8;
  }
  return (lettering = m);
}

/** Cab and frame that both have. `z0` … `z1` the cab, `end` the tail. */
function truck(s: Sketch, z0: number, z1: number, end: number): void {
  const [w, floor, roof] = [1.24, 0.85, 2.72];
  const mid = (z0 + z1) / 2;
  s.slab(RED, [[z0 + 0.04, 0.62], [z0, 1.05], [z0 + 0.06, 1.72], [z0 + 0.34, roof], [z1, roof], [z1, 0.62]], w * 2, 0, 0.07)
    .box(WHITE, [w * 2 + 0.02, 0.3, z1 - z0 - 0.2], [0, 1.2, mid + 0.06])
    .box(MAT.black, [w * 2 + 0.03, 0.34, 0.5], [0, 0.6, z0 + 0.2], undefined, 0.06)
    .box(MAT.black, [1.5, 0.34, 0.03], [0, 1.22, z0 + 0.005], undefined, 0.02)
    .slab(MAT.darkGlass, [[z0 + 0.035, 1.72], [z0 + 0.3, 2.56], [z0 + 0.36, 2.56], [z0 + 0.1, 1.72]], w * 1.86)
    .box(MAT.plate, [0.52, 0.11, 0.01], [0, 0.55, z0 - 0.055]);
  const doors = z1 - z0 > 2.4 ? [[z0 + 0.42, z0 + 1.3], [z0 + 1.55, z1 - 0.2]] : [[z0 + 0.42, z1 - 0.25]];
  for (const x of [-1, 1]) {
    for (const [a, b] of doors) {
      s.slab(MAT.darkGlass, [[a!, 1.75], [a! + (a === doors[0]![0] ? 0.16 : 0), 2.5], [b!, 2.5], [b!, 1.75]], 0.02, x * (w + 0.002))
        .box(MAT.black, [0.012, 1.5, 0.014], [x * w, 1.5, b! + 0.06]).box(MAT.black, [0.03, 0.04, 0.17], [x * (w + 0.01), 1.55, b! - 0.12]);
    }
    s.box(MAT.lampWhite, [0.32, 0.18, 0.04], [x * 0.95, 0.82, z0 + 0.005], undefined, 0.03).box(MAT.lampAmber, [0.1, 0.18, 0.05], [x * 1.17, 0.82, z0 + 0.02], undefined, 0.02)
      .tube(MAT.black, [x * w, 2.4, z0 + 0.25], [x * (w + 0.24), 2.36, z0 + 0.02], 0.016).box(MAT.black, [0.2, 0.46, 0.07], [x * (w + 0.26), 2.12, z0], undefined, 0.03)
      .box(MAT.dullSteel, [0.36, 0.05, 0.9], [x * (w - 0.18), 0.5, mid])
      .box(MAT.lampRed, [0.14, 0.34, 0.03], [x * 1.1, 0.98, end + 0.01], undefined, 0.02).box(MAT.lampAmber, [0.14, 0.12, 0.035], [x * 1.1, 1.24, end + 0.01], undefined, 0.02);
  }
  for (const x of [-0.42, 0.42]) s.box(MAT.frame, [0.09, 0.24, end - z0 - 0.4], [x, floor - 0.1, (z0 + end) / 2]);
  s.box(MAT.dullSteel, [2.3, 0.12, 0.1], [0, 0.55, end]).box(MAT.plate, [0.52, 0.11, 0.01], [0, 0.72, end + 0.015]);
}

function wheelsAt(group: THREE.Group, axles: readonly number[]): void {
  axles.forEach((z, i) => {
    for (const side of [-1, 1]) {
      const w = truckWheel(RADIUS, 0.28, i > 0, side);
      w.position.set(side * (i > 0 ? 0.97 : 1.13), RADIUS, z);
      group.add(w);
    }
  });
}

/** One lattice part, from the origin along −z: two trusses, rungs between them. */
function lattice(wide: number, high: number): THREE.Group {
  const s = new Sketch();
  const [w, n] = [wide / 2, 13];
  for (const x of [-w, w]) {
    s.box(ALU, [0.07, 0.1, PART], [x, 0, -PART / 2]).box(ALU, [0.045, 0.055, PART], [x, high, -PART / 2]);
    for (let i = 0; i < n; i++) {
      const [a, b] = [-(i / n) * PART, -((i + 1) / n) * PART];
      s.tube(ALU, [x, i % 2 ? 0 : high, a], [x, i % 2 ? high : 0, b], 0.018, 5);
    }
  }
  for (let z = 0.15; z < PART; z += 0.3) s.tube(ALU, [-w, 0.03, -z], [w, 0.03, -z], 0.016, 5);
  return s.build('ladder part');
}

/** The glow round a lamp, for something this big seen by night: smaller and softer than on a patrol car. */
function soften(bars: readonly { group: THREE.Group }[]): void {
  for (const b of bars) b.group.traverse((o) => {
    if (!(o as THREE.Sprite).isSprite) return;
    o.scale.setScalar(1.1);
    (o as THREE.Sprite).material.opacity = 0.4;
  });
}

export interface Placed {
  root: THREE.Group;
  blink(on: boolean, time: number): void;
}

export interface LadderTruck extends Placed {
  /** Turns, raises (radians) and draws out (metres from the foot to the basket) the ladder. `turn` 0 = over the cab, positive = to the left. */
  set(turn: number, lift: number, out: number): void;
  /** Points the nozzle on the basket: heading in the truck's frame, pitch over the level. */
  aim(heading: number, pitch: number): void;
  /** The mouth of the nozzle; its −z is the way of the water. */
  readonly mouth: THREE.Object3D;
  readonly basket: THREE.Object3D;
}

export const LADDER = { length: 9.8, least: PART + 0.4, most: 4 * PART - 3 * INSIDE };

export function ladderTruck(): LadderTruck {
  const root = new THREE.Group();
  root.name = 'turntable ladder';
  const s = new Sketch();
  const [z0, end] = [-4.9, 4.9];
  truck(s, z0, -2.75, end);
  // low body with lockers under the ladder
  s.box(RED, [2.46, 0.72, 7.45], [0, 1.24, 1.15], undefined, 0.03).box(WHITE, [2.48, 0.2, 7.3], [0, 1.02, 1.15]).box(ALU, [2.4, 0.03, 7.4], [0, 1.62, 1.15]);
  for (const x of [-1, 1]) {
    for (let i = 0; i < 4; i++) s.box(ALU, [0.02, 0.4, 1.0], [x * 1.235, 1.36, -1.9 + i * 1.12], undefined, 0.01);
    s.print(word(), 1.75, 0.3, [x * 1.243, 1.36, 3.55], [0, (-x * Math.PI) / 2, 0]);
    // out-riggers, down on their plates
    for (const z of [0.55, 4.35]) s.box(MAT.dullSteel, [1.3, 0.2, 0.22], [x * 1.55, 0.72, z]).tube(MAT.steel, [x * 2.15, 0.72, z], [x * 2.15, 0.1, z], 0.075, 12).box(MAT.wood, [0.55, 0.08, 0.55], [x * 2.15, 0.05, z]);
    for (const z of [-3.6, 1.95]) s.ring(MAT.black, RADIUS + 0.09, 0.035, [x * 1.24, RADIUS, z], Math.PI, 0, 28, 0.05);
    s.drum(MAT.rubber, RADIUS + 0.08, 0.012, [x * 1.243, RADIUS, -3.6], 28);
  }
  s.print(word(), 1.5, 0.25, [0, 1.62, z0 - 0.0], [0, 0, 0]);
  const body = s.build('ladder truck');
  root.add(body);
  wheelsAt(root, [-3.6, 1.95]);
  root.add(groundShadow(3.3, 10.4, [-3.6, 1.95]));

  const table = new THREE.Group();
  table.position.set(0, TURNTABLE.y - 0.3, TURNTABLE.z);
  const t = new Sketch().add(ALU, new THREE.CylinderGeometry(1.02, 1.08, 0.26, 32), [0, 0.13, 0]).box(RED, [0.2, 1.15, 1.5], [-0.72, 0.8, 0.15], undefined, 0.05).box(RED, [0.2, 1.15, 1.5], [0.72, 0.8, 0.15], undefined, 0.05)
    // the seat of the man who drives the ladder
    .box(MAT.seat, [0.42, 0.1, 0.42], [-1.05, 0.72, 0.1], undefined, 0.03).box(MAT.seat, [0.42, 0.55, 0.1], [-1.05, 1.0, 0.36], undefined, 0.03).box(MAT.black, [0.4, 0.35, 0.1], [-1.05, 1.0, -0.42], [-0.4, 0, 0], 0.02)
    .box(MAT.engine, [0.9, 0.5, 0.5], [0, 0.55, 0.75], undefined, 0.05);
  table.add(t.build('turntable'));
  root.add(table);
  const boom = new THREE.Group();
  boom.position.y = FOOT + 0.3;
  table.add(boom);
  const parts = [0, 1, 2, 3].map((i) => {
    const p = lattice(1.12 - i * 0.17, 0.62 - i * 0.09);
    p.position.y = i * 0.035;
    boom.add(p);
    return p;
  });
  const back = new Sketch().tube(MAT.steel, [-0.5, -0.65, 0.1], [-0.5, 0, -1.5], 0.08, 10).tube(MAT.steel, [0.5, -0.65, 0.1], [0.5, 0, -1.5], 0.08, 10).build('rams');
  boom.add(back);

  const basket = new THREE.Group();
  basket.name = 'basket';
  const b = new Sketch().box(ALU, [1.9, 0.05, 1.05], [0, 0, -0.55]).box(RED, [1.92, 0.34, 0.03], [0, 0.3, -1.08]).box(WHITE, [1.94, 0.1, 0.04], [0, 0.3, -1.08]);
  for (const x of [-0.95, 0.95]) b.box(RED, [0.03, 0.34, 1.0], [x, 0.3, -0.56]).box(ALU, [0.04, 0.04, 1.05], [x, 1.08, -0.55]);
  for (const x of [-0.95, 0, 0.95]) b.tube(ALU, [x, 0, -1.07], [x, 1.1, -1.07], 0.022);
  for (const x of [-0.95, 0.95]) b.tube(ALU, [x, 0, -0.04], [x, 1.1, -0.04], 0.022);
  b.box(ALU, [1.9, 0.04, 0.04], [0, 1.08, -1.07]).box(ALU, [1.9, 0.04, 0.04], [0, 1.08, -0.04]).tube(MAT.red, [0, 0.1, -1.2], [0, 1.18, -1.2], 0.05, 12);
  for (const x of [-0.8, 0.8]) b.box(MAT.lampWhite, [0.24, 0.17, 0.12], [x, 1.2, -1.1], undefined, 0.02);
  basket.add(b.build('basket'));
  boom.add(basket);
  const nozzle = new THREE.Group();
  nozzle.position.set(0, 1.28, -1.2);
  nozzle.rotation.order = 'YXZ';
  nozzle.add(new Sketch().ball(MAT.red, [0.1, 0.1, 0.1], [0, 0, 0]).tube(MAT.red, [0, 0, 0.12], [0, 0, -0.62], 0.07, 14, 0.045).tube(MAT.black, [0, 0, -0.6], [0, 0, -0.8], 0.055, 14, 0.06).build('nozzle'));
  const mouth = new THREE.Object3D();
  mouth.position.z = -0.82;
  nozzle.add(mouth);
  basket.add(nozzle);

  const bars = [lightBar(1.7), lightBar(1.5)] as const;
  bars[0].group.position.set(0, 2.72, z0 + 0.62);
  bars[1].group.position.set(0, 1.66, end - 0.25);
  soften(bars);
  root.add(bars[0].group, bars[1].group);
  let [turned, lifted] = [0, 0];
  return {
    root, mouth, basket,
    set(turn, lift, out) {
      [turned, lifted] = [turn, lift];
      table.rotation.y = turn;
      boom.rotation.x = lift;
      const each = (Math.min(LADDER.most, Math.max(PART, out)) - PART) / 3;
      parts.forEach((p, i) => (p.position.z = -i * each));
      basket.position.set(0, 0.1, -(PART + 3 * each));
      basket.rotation.x = -lift;
    },
    aim(heading, pitch) {
      nozzle.rotation.set(pitch, heading - turned, 0);
      void lifted;
    },
    blink: (on, time) => bars.forEach((x, i) => x.blink(on, time + i * 0.17)),
  };
}

/** `open`: the roller doors are up and one looks into the lockers. */
export function pumpEngine(/** The one that drives has wheels that turn (`pumpView`). */ rolls = false): Placed & { open(on: boolean): void } {
  const root = new THREE.Group();
  root.name = 'pump engine';
  const [s, doors] = [new Sketch(), new Sketch()];
  const [z0, end] = [-3.9, 3.9];
  truck(s, z0, -0.75, end);
  s.box(RED, [2.48, 2.0, 4.6], [0, 1.85, 1.58], undefined, 0.04).box(WHITE, [2.5, 0.3, 4.5], [0, 1.2, 1.58]).box(ALU, [2.3, 0.05, 4.4], [0, 2.87, 1.58]);
  for (const x of [-1, 1]) {
    // roller doors
    for (let i = 0; i < 3; i++) {
      doors.box(ALU, [0.02, 1.15, 1.32], [x * 1.243, 2.02, 0.1 + i * 1.46], undefined, 0.01);
      for (let y = 1.5; y < 2.6; y += 0.09) doors.box(MAT.dullSteel, [0.012, 0.012, 1.3], [x * 1.254, y, 0.1 + i * 1.46]);
    }
    s.print(word(), 2.0, 0.27, [x * 1.243, 2.725, 1.58], [0, (-x * Math.PI) / 2, 0]).print(word(), 1.5, 0.22, [x * 1.243, 0.96, -2.2], [0, (-x * Math.PI) / 2, 0]);
    s.box(ALU, [0.05, 0.05, 4], [x * 0.35, 2.98, 1.5]);
    for (const z of [-2.55, 1.6]) s.ring(MAT.black, RADIUS + 0.09, 0.035, [x * 1.24, RADIUS, z], Math.PI, 0, 28, 0.05);
    if (!rolls) s.drum(MAT.rubber, RADIUS + 0.08, 0.012, [x * 1.243, RADIUS, -2.55], 28);
  }
  for (let z = -0.3; z < 3.4; z += 0.32) s.tube(ALU, [-0.35, 2.98, z], [0.35, 2.98, z], 0.015, 5);
  s.box(ALU, [1.3, 1.5, 0.02], [0, 1.95, end - 0.0]).print(word(), 1.5, 0.25, [0, 1.62, z0], [0, 0, 0]);
  const shut = doors.build('roller doors');
  root.add(s.build('pump engine'), shut);
  if (!rolls) root.add(groundShadow(3.3, 8.4, [-2.55, 1.6]));
  let inside: THREE.Group | null = null;
  if (!rolls) wheelsAt(root, [-2.55, 1.6]);
  let bars: readonly ReturnType<typeof lightBar>[] = [];
  const mount = (): void => {
    bars = [lightBar(1.8), lightBar(1.8)];
    bars[0]!.group.position.set(0, 2.72, z0 + 0.62);
    bars[1]!.group.position.set(0, 2.88, end - 0.25);
    soften(bars);
    root.add(...bars.map((x) => x.group));
  };
  if (!rolls) mount(); // the one that drives gets them when it is first drawn: tests measure its body without a picture
  return {
    root,
    blink(on, time) {
      if (!bars.length) mount();
      bars.forEach((x, i) => x.blink(on, time + i * 0.17));
    },
    open(on) {
      if (on && !inside) root.add((inside = lockers()));
      if (inside) inside.visible = on;
      shut.visible = !on;
    },
  };
}

/** The pump engine as a vehicle one drives. */
export function pumpView(): VehicleView {
  const p = LOESCHFAHRZEUG;
  const { root, blink } = pumpEngine(true);
  let time = 0;
  // the front ones stand out to the edge of the cab, the twins behind stay inside the body
  const wheels = p.wheels.map((w, i) => {
    const [side, group] = [Math.sign(w.x), new THREE.Group()];
    const wheel = truckWheel(p.wheelRadius, 0.27, i > 1, side);
    wheel.position.x = side * (i > 1 ? -0.09 : 0.06);
    return group.add(wheel);
  });
  return drawn({ body: root, wheels, shadow: groundShadow(3.3, 8.4, [-2.55, 1.6]) }, { leanHeight: 0.8, animate: (car, dt) => blink(car.beacon, (time += dt)) });
}

/** What one sees when the doors are up, laid on the side of the body: lit shelves with couplings, rolled hoses, bottles, tools. */
function lockers(): THREE.Group {
  const s = new Sketch();
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 3 });
  for (const x of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = 0.1 + i * 1.46;
      const at = (y: number, dz: number, out = 0.05): readonly [number, number, number] => [x * (1.243 + out), y, z + dz];
      s.box(MAT.black, [0.015, 1.15, 1.32], at(2.02, 0, 0.002)).box(MAT.dullSteel, [0.12, 0.13, 1.32], at(2.6, 0, 0.03), undefined, 0.05).box(lamp, [0.03, 0.03, 1.1], at(2.51, 0, 0.05));
      for (const y of [1.46, 1.95]) s.box(ALU, [0.12, 0.025, 1.3], at(y, 0, 0.05));
      for (const dz of [-0.66, 0.66]) s.box(ALU, [0.12, 1.15, 0.025], at(2.02, dz, 0.05));
      if (i === 0) for (const y of [1.66, 2.15]) for (const dz of [-0.42, 0, 0.42]) for (const r of [0.05, 0.095, 0.14]) s.ring(dz ? MAT.cream : MAT.red, r, 0.02, at(y, dz, 0.06), undefined, undefined, 22, 0.05);
      if (i === 1) {
        for (const dz of [-0.45, -0.2, 0.05, 0.3]) s.tube(dz < 0 ? MAT.lampAmber : MAT.dullSteel, at(1.5, dz, 0.07), at(1.9, dz, 0.07), 0.075, 14);
        s.box(MAT.red, [0.11, 0.34, 0.5], at(2.14, -0.32, 0.06), undefined, 0.03).box(MAT.engine, [0.11, 0.3, 0.45], at(2.12, 0.3, 0.06), undefined, 0.03);
      }
      if (i === 2) {
        for (const dz of [-0.4, -0.13, 0.14, 0.41]) s.drum(MAT.steel, 0.09, 0.09, at(2.12, dz, 0.06), 18).drum(MAT.black, 0.045, 0.1, at(2.12, dz, 0.062), 14);
        s.box(MAT.dullSteel, [0.1, 0.36, 0.9], at(1.68, 0, 0.05), undefined, 0.03);
        for (const dz of [-0.3, 0, 0.3]) s.drum(MAT.black, 0.1, 0.02, at(1.7, dz, 0.105), 20).drum(MAT.white, 0.085, 0.022, at(1.7, dz, 0.107), 20);
      }
    }
  }
  return s.build('lockers');
}
