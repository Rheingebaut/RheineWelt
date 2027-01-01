// A measuring bench for driving: an endless level plate, the game's own vehicles, scripted keys, a fixed step.
// It measures what a player gets: the helping hand at the wheel (EASY) and long slides (LONG) are on, as in the free-roam game.
import { EASY, LONG, type Car, type CarControls } from '../../../src/player/car';
import { FIXED_DT, G_ALL, G_GROUND, Physics, RAPIER, groups } from '../../../src/player/physics';
import { ROAD } from '../../../src/vehicles/road-feel/tyres';
import { BITE } from '../../../src/vehicles/road-feel/kerbs';
import { kindOf } from '../../../src/vehicles/kinds';
import { ArticulatedBus } from '../../../src/vehicles/truck';
import { Water } from '../../../src/vehicles/water';
import { gripFactor } from '../../../src/world/weather/states';

export const DEG = 180 / Math.PI;
const G = 9.81;
const TILE = 'bench';
const BOUNDS = { x0: -9000, x1: 9000, z0: -9000, z1: 9000 };
/** What steady rain leaves of the grip: a wet film, some water standing. */
export const RAIN = { asphalt: gripFactor('asphalt', { wet: 1, puddles: 0.5, snowCover: 0, rain: 0.6 }), setts: gripFactor('paved', { wet: 1, puddles: 0.5, snowCover: 0, rain: 0.6 }) };
/** Grip of dry setts (SURFACE_LOOK.paved in src/world/surfaces.ts, which node cannot load without three.js). */
export const SETTS = 0.95;

export interface Setting {
  /** Seconds of a physics step; the game always uses 1/60. */
  dt?: number;
  /** Pictures per second. Set, it runs steps as src/main.ts does: at most six a picture, then time is dropped. */
  pictures?: number;
  grip?: number;
  sky?: number;
  heading?: number;
  /** The helping hand at the wheel; default on. */
  easy?: boolean;
}
/** The parts under test, for all vehicles made from now on; BENCH_ON=tyres in the environment turns them on. */
export const UNDER_TEST = new Set((process.env.BENCH_ON ?? '').split(','));

export class Rig {
  readonly physics = new Physics();
  readonly car: Car;
  readonly dt: number;
  /** Seconds that have passed for the player at the screen. */
  clock = 0;
  private acc = 0;
  private heights: (x: number, z: number) => number = () => 0;

  constructor(kind: string, private o: Setting = {}, build?: (r: Rig) => void) {
    this.dt = o.dt ?? FIXED_DT;
    EASY.on = o.easy ?? true;
    LONG.on = true;
    ROAD.on = UNDER_TEST.has('tyres');
    BITE.on = UNDER_TEST.has('kerbs');
    this.physics.world.timestep = this.dt;
    this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(30000, 1, 30000).setTranslation(0, -1, 0).setFriction(1).setCollisionGroups(groups(G_GROUND, G_ALL)));
    this.physics.openTile(TILE);
    build?.(this);
    this.physics.step();
    this.car = kindOf(kind).make({ physics: this.physics, groundAt: (x, z) => this.heights(x, z), water: () => new Water([]), bounds: () => BOUNDS }, 0, 0, o.heading ?? 0);
    this.car.gripAt = () => o.grip ?? 1;
    this.car.weatherAt = () => o.sky ?? 1;
    for (let t = 0; t < 1.5; t += this.dt) this.step(null);
  }

  /** A pavement from `z` on (ahead of the car), `h` high, its edge a face of 45° as the baked kerbs have it. */
  kerb(z: number, h: number): void {
    const [w, far] = [200, 200];
    this.physics.addMesh(TILE, { kind: 'kerb', vertices: new Float32Array([-w, h, z - h, w, h, z - h, w, h, z - far, -w, h, z - far]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
    this.physics.addMesh(TILE, { kind: 'kerbFace', vertices: new Float32Array([-w, 0, z, w, 0, z, w, h, z - h, -w, h, z - h]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
    this.heights = (_x, at) => (at < z ? h : 0);
  }

  /** A hump across the road: part of a circle, `h` high and `long` metres long. */
  hump(z: number, h: number, long: number): void {
    const n = 12;
    const v: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1;
      for (const x of [-50, 50]) v.push(x, h * (1 - u * u), z - (i / n) * long);
      if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2);
    }
    this.physics.addMesh(TILE, { kind: 'kerb', vertices: new Float32Array(v), indices: new Uint32Array(index) });
    this.heights = (_x, at) => {
      const u = ((z - at) / long) * 2 - 1;
      return Math.abs(u) < 1 ? h * (1 - u * u) : 0;
    };
  }

  /** A bollard as the street kit sets them. */
  bollard(x: number, z: number, radius = 0.06, height = 0.95): void {
    this.physics.addObjects(TILE, [{ x, z, radius, y0: 0, y1: height }], []);
  }

  private step(c: CarControls | null): void {
    this.car.fixedUpdate(c, this.dt);
    this.physics.step();
    this.car.afterStep(this.dt);
  }

  /** `keys` is asked once a picture (once a step without pictures); `each` sees every step and ends the run with true. */
  run(seconds: number, keys: () => Partial<CarControls>, each?: () => boolean | void): void {
    const end = this.clock + seconds;
    const frame = this.o.pictures ? 1 / this.o.pictures : this.dt;
    while (this.clock < end - 1e-9) {
      this.clock += frame;
      const c: CarControls = { throttle: 0, steer: 0, handbrake: false, ...keys() };
      if (!this.o.pictures) {
        this.step(c);
        if (each?.()) return;
        continue;
      }
      // the loop of src/main.ts, `picture`
      this.acc += frame;
      let n = 0;
      while (this.acc >= this.dt && n < 6) {
        this.step(c);
        this.acc -= this.dt;
        n++;
        if (each?.()) return;
      }
      if (n === 6) this.acc = 0;
    }
  }

  push(kmh: number): void {
    const f = this.car.forward();
    const v = { x: (f.x * kmh) / 3.6, y: 0, z: (f.z * kmh) / 3.6 };
    this.car.body.setLinvel(v, true);
    if (this.car instanceof ArticulatedBus) this.car.rear.setLinvel(v, true);
  }

  kmh(): number {
    return this.car.forwardSpeed() * 3.6;
  }

  /** Nose up and right side down, radians: of the solid body, without what is only drawn. */
  tilt(): { pitch: number; roll: number } {
    const q = this.car.body.rotation();
    const right = 2 * (q.x * q.y + q.w * q.z);
    return { pitch: Math.asin(this.car.forward().y), roll: -Math.asin(right) };
  }

  free(): void {
    this.physics.free();
    EASY.on = false;
    LONG.on = false;
    ROAD.on = false;
    BITE.on = false;
  }
}

function on<T>(kind: string, o: Setting, f: (r: Rig) => T, build?: (r: Rig) => void): T {
  const r = new Rig(kind, o, build);
  try {
    return f(r);
  } finally {
    r.free();
  }
}
const ahead = (r: Rig): number => Math.hypot(r.car.position().x, r.car.position().z);

/** Seconds to 50 and 100 km/h, km/h after three minutes of full gas (or as soon as it grows no more). */
export function pulls(kind: string, o: Setting = {}, top = true): { to50: number; to100: number; top: number } {
  return on(kind, o, (r) => {
    const out = { to50: NaN, to100: NaN, top: 0 };
    const start = r.clock;
    let [last, next] = [0, start + 5];
    r.run(180, () => ({ throttle: 1 }), () => {
      const v = r.kmh();
      if (Number.isNaN(out.to50) && v >= 50) out.to50 = r.clock - start;
      if (Number.isNaN(out.to100) && v >= 100) out.to100 = r.clock - start;
      out.top = v;
      if (!top && v >= 100) return true;
      if (r.clock < next) return;
      if (v - last < 0.1) return true;
      [last, next] = [v, r.clock + 5];
    });
    return out;
  });
}

/** Degrees turned and seconds until it stands, braking hard with the key held into a bend. */
export function brakesInBend(kind: string, kmh: number, o: Setting = {}): { turned: number; tail: number; metres: number } {
  return on(kind, o, (r) => {
    r.push(kmh);
    let [turned, tail, metres, last] = [0, 0, 0, r.car.heading()];
    r.run(20, () => ({ throttle: -1, steer: 1 }), () => {
      const h = r.car.heading();
      turned += Math.atan2(Math.sin(h - last), Math.cos(h - last)) * DEG;
      last = h;
      metres += r.car.speed() * r.dt;
      tail = Math.max(tail, Math.abs(r.car.slipAngle()) * DEG);
      return r.car.forwardSpeed() < 0.8;
    });
    return { turned, tail, metres };
  });
}

/** Metres to stand still with the brake held, and the most the nose dips on the way (degrees: solid body, drawn on top). */
export function stops(kind: string, kmh: number, o: Setting = {}): { metres: number; dive: number; drawn: number } {
  return on(kind, o, (r) => {
    r.push(kmh);
    r.run(0.1, () => ({ throttle: 0.2 }));
    r.push(kmh);
    const from = ahead(r);
    let [dive, drawn] = [0, 0];
    // below 0.8 m/s the same key is the reverse gear
    r.run(60, () => ({ throttle: -1 }), () => {
      dive = Math.max(dive, -r.tilt().pitch * DEG);
      drawn = Math.max(drawn, -r.car.lean.pitch * DEG);
      return r.car.forwardSpeed() < 0.8;
    });
    return { metres: ahead(r) - from, dive, drawn };
  });
}

export interface Bend {
  /** Sideways pull in g, metres of radius, degrees: the nose off the way of the rear axle (+ = tail out), front wheels beyond what the radius needs, roll of the body and what is drawn on top. */
  g: number;
  radius: number;
  tail: number;
  more: number;
  roll: number;
  drawn: number;
  kmh: number;
  /** Seconds from the key until it turns at nine tenths of the steady rate. */
  answer: number;
  up: number;
  wheels: number;
}
/** A steering key held at a held speed. The last second counts. */
export function bends(kind: string, kmh: number, o: Setting = {}, seconds = 5): Bend {
  return on(kind, o, (r) => {
    const { car } = r;
    r.push(kmh);
    r.run(0.2, () => ({ throttle: 0.3 }));
    r.push(kmh);
    const start = r.clock;
    const rates: [number, number][] = [];
    const sum = { yaw: 0, v: 0, tail: 0, steer: 0, roll: 0, drawn: 0, n: 0 };
    let [up, wheels] = [1, 4];
    const p = car.profile;
    r.run(seconds, () => ({ steer: 1, throttle: Math.max(0, Math.min(1, (kmh - r.kmh()) / 4)) }), () => {
      const yaw = car.body.angvel().y;
      rates.push([r.clock - start, yaw]);
      up = Math.min(up, car.upY());
      wheels = Math.min(wheels, car.wheelsOnGround());
      if (r.clock - start < seconds - 1) return;
      sum.yaw += yaw;
      sum.v += car.speed();
      sum.tail += -car.slipAngle();
      sum.steer += car.steer;
      sum.roll += r.tilt().roll;
      sum.drawn += car.lean.roll;
      sum.n++;
    });
    const [yaw, v] = [sum.yaw / sum.n, sum.v / sum.n];
    const radius = v / Math.max(1e-6, Math.abs(yaw));
    return {
      g: (v * yaw) / G, radius, tail: (sum.tail / sum.n) * DEG, more: (sum.steer / sum.n - Math.atan((p.wheels[2]!.z - p.wheels[0]!.z) / radius)) * DEG,
      roll: (sum.roll / sum.n) * DEG, drawn: (sum.drawn / sum.n) * DEG, kmh: v * 3.6, answer: rates.find(([, y]) => y >= 0.9 * yaw)?.[0] ?? NaN, up, wheels,
    };
  });
}

export interface Obstacle {
  up: number;
  /** The least speed on the way, as a share of the one it came with; the gas holds the speed. */
  kept: number;
  /** Largest upward and downward g of the body, seconds with no wheel on the ground, centimetres the body rises over its place, degrees it turns off its way. */
  jolt: number;
  /** Degrees the nose goes up or down, as seen. */
  nose: number;
  air: number;
  heave: number;
  turned: number;
  through: boolean;
  recoveries: number;
}
function over(kind: string, kmh: number, o: Setting, build: (r: Rig) => void, past: number): Obstacle {
  const seconds = 26 / (kmh / 3.6) / Math.cos(o.heading ?? 0) + 0.5; // 26 m straight ahead: the obstacle stands at 12
  return on(kind, o, (r) => {
    const { car } = r;
    const h0 = car.heading();
    const y0 = car.position().y;
    const recoveries = car.recoveries;
    r.push(kmh);
    let [up, jolt, air, heave, vy, turned, nose] = [1, 0, 0, 0, 0, 0, 0];
    let first = true;
    let least = kmh;
    r.run(seconds, () => ({ throttle: Math.max(0, Math.min(1, (kmh - r.kmh()) / 4)) }), () => {
      const v = car.body.linvel().y;
      if (!first) jolt = Math.max(jolt, Math.abs(v - vy) / r.dt / G);
      [vy, first] = [v, false];
      up = Math.min(up, car.upY());
      if (!car.wheelsOnGround()) air += r.dt;
      least = Math.min(least, r.kmh());
      nose = Math.max(nose, Math.abs(r.tilt().pitch + car.lean.pitch) * DEG);
      heave = Math.max(heave, (car.position().y - y0) * 100);
      const d = car.heading() - h0;
      turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * DEG);
    });
    return { up, kept: least / kmh, nose, jolt, air, heave, turned, through: car.position().z < past, recoveries: car.recoveries - recoveries };
  }, build);
}
/** Over a kerb of `h` metres, `slant` degrees off square, gas as needed to keep the speed. */
export const kerb = (kind: string, kmh: number, h = 0.12, slant = 0, o: Setting = {}): Obstacle => over(kind, kmh, { ...o, heading: slant / DEG }, (r) => r.kerb(-12, h), -14);
/** Over a hump of 8 cm. */
export const hump = (kind: string, kmh: number, long = 3.6, o: Setting = {}): Obstacle => over(kind, kmh, o, (r) => r.hump(-12, 0.08, long), -16);
/** Against a bollard, `off` metres beside the car's middle line, with a kerb before it if wanted. */
export const bollard = (kind: string, kmh: number, off: number, o: Setting & { step?: number } = {}): Obstacle =>
  over(kind, kmh, o, (r) => {
    if (o.step) r.kerb(-10, o.step);
    r.bollard(off, -12);
  }, -14);

/** Degrees turned two seconds after the handbrake is pulled with the key into a bend; pulled for one second. */
export function handbrakeTurn(kind: string, kmh: number, o: Setting = {}): number {
  return on(kind, o, (r) => {
    r.push(kmh);
    let [turned, last] = [0, r.car.heading()];
    const start = r.clock;
    r.run(2, () => (r.clock - start < 1 ? { steer: 1, handbrake: true } : {}), () => {
      const h = r.car.heading();
      turned += Math.atan2(Math.sin(h - last), Math.cos(h - last)) * DEG;
      last = h;
    });
    return turned;
  });
}

/** All of one vehicle that the tables and the targets read. */
export function numbers(id: string) {
  const p = pulls(id);
  const [s50, s100, wet, setts, wetSetts] = [stops(id, 50), stops(id, 100), stops(id, 100, { sky: RAIN.asphalt }), stops(id, 50, { grip: SETTS }), stops(id, 50, { grip: SETTS, sky: RAIN.setts })];
  const [b40, b60, b80, b100] = [40, 60, 80, 100].map((v) => bends(id, v));
  return { ...p, stop50: s50.metres, stop100: s100.metres, wet100: wet.metres, setts50: setts.metres, wetSetts50: wetSetts.metres, dive: s50.dive, diveDrawn: s50.drawn, b40, b60, b80, b100 };
}
export type Numbers = ReturnType<typeof numbers>;
