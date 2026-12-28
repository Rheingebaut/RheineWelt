// The amphibious car (switch `amphibian`): on land a `Car` like any other. Where the water gets deep the wheels lose the
// ground bit by bit, two propellers push, the turned front wheels are its rudder and the current takes it along; where it
// gets shallow the wheels bite again and it climbs out. How deep the water is tells src/water/afloat.ts, which keeps it
// from going down like other cars. How it swims and sways comes from src/vendor/ruhrside/water/swim.ts.
import { Car, clamp, type CarControls } from '../../player/car';
import { G_ALL, G_BARRIER, G_CAR, G_KERB_FACE, G_WALKER, groups } from '../../player/physics';
import { Sway, ashore, push, type Way } from '../../vendor/ruhrside/water/swim';
import { Water } from '../water';
import { AFLOAT } from './numbers';

/** A change of speed within one step, m/s, that comes from the uneven surface and not from a knock (as for the boats). */
const UNEVEN = 0.08;

export class Amphibian extends Car {
  water: Water = new Water([]);
  /** Metres of water under it, set before every step by src/water/afloat.ts. */
  depth = 0;
  /** 0 = on its wheels … 1 = it swims. */
  swim = 0;
  /** −1 … 1: the propellers at work, for picture and sound. */
  effort = 0;
  /** Speed through the water, m/s; 0 on land. */
  wash = 0;
  /** It went in at this speed, m/s, since somebody asked last. */
  private plunge = 0;
  /** The same for the picture, until it was drawn. */
  private entered = 0;
  private sway = new Sway();
  /** m/s² ahead through the water, smoothed. */
  private pull = 0;
  private way: { x: number; z: number } | null = null;

  get afloat(): boolean {
    return this.swim > 0.6;
  }

  /** Speed at which it went into the water just now, or 0. */
  takePlunge(): number {
    const v = this.plunge;
    this.plunge = 0;
    return v;
  }

  takeEntry(): number {
    const v = this.entered;
    this.entered = 0;
    return v;
  }

  /** In the water the tyres hold only as far as they still carry. */
  protected override skyAt(x: number, z: number, y: number): number {
    return super.skyAt(x, z, y) * (1 - this.swim);
  }

  override fixedUpdate(controls: CarControls | null, dt: number): void {
    const wet = clamp((this.depth - AFLOAT.wades) / (AFLOAT.swims - AFLOAT.wades), 0, 1);
    const before = this.swim;
    this.swim += clamp(wet - this.swim, -2.5 * dt, 2.5 * dt);
    if (before < 0.15 && this.swim >= 0.15) {
      this.plunge = this.entered = this.speed();
      this.sway.ploughs(this.plunge);
    } else if (before >= 0.15 && this.swim < 0.15) {
      // up the bank the wheels bite
      const u = this.body.linvel();
      const left = ashore(this.speed());
      this.body.setLinvel({ x: u.x * left, y: u.y, z: u.z * left }, true);
    }
    if (this.swim === 0) {
      this.effort *= Math.exp(-3 * dt);
      this.wash = 0;
      this.way = null;
      return super.fixedUpdate(controls, dt);
    }
    const t = controls ? clamp(controls.throttle, -1, 1) : 0;
    const steer = controls ? clamp(controls.steer, -1, 1) : 0;
    const p = this.profile;
    if (this.swim < 1) super.fixedUpdate(controls, dt);
    else {
      for (let i = 0; i < 4; i++) {
        this.vehicle.setWheelFrictionSlip(i, 0);
        this.vehicle.setWheelEngineForce(i, 0);
        this.vehicle.setWheelBrake(i, 0);
        this.vehicle.setWheelSteering(i, i < 2 ? this.steer : 0);
      }
      this.throttle = t;
      this.handbrake = this.braking = false;
      this.wheelSpin = 0;
    }

    // ---- through the water
    const at = this.body.translation();
    const river = this.water.current(at.x, at.z);
    const flow = { x: river.x * this.swim, z: river.z * this.swim }; // the wheels still hold it a little
    const f = this.forward();
    const len = Math.hypot(f.x, f.z) || 1;
    const [fx, fz] = [f.x / len, f.z / len];
    const v = this.body.linvel();
    if (this.swim === 1 && this.way && Math.hypot(v.x - this.way.x, v.z - this.way.z) < UNEVEN) [v.x, v.z] = [this.way.x, this.way.z];
    const [rx, rz] = [v.x - flow.x, v.z - flow.z];
    const share = this.swim;
    const go: Way = { ahead: rx * fx + rz * fz, left: rx * fz - rz * fx, power: Math.abs(this.effort) };
    const was = go.ahead;
    const turn = push(go, AFLOAT.drive, { throttle: t, steer, handbrake: !!controls?.handbrake }, share, this.power, dt);
    this.effort = go.power * (t < 0 ? -1 : 1);
    this.pull += ((go.ahead - was) / dt - this.pull) * Math.min(1, dt * 8);
    this.reversing = !!controls && go.ahead < -0.3;
    this.way = { x: flow.x + fx * go.ahead + fz * go.left, z: flow.z + fz * go.ahead - fx * go.left };
    // nobody in it: the anchor holds it, else it would be in the next town
    if (!controls) this.way = { x: v.x * Math.exp(-0.8 * dt), z: v.z * Math.exp(-0.8 * dt) };
    this.body.setLinvel({ x: this.way.x, y: v.y, z: this.way.z }, true);
    this.wash = go.ahead * share;

    // the front wheels are the rudder
    if (share > 0.3) this.turnTowards(controls ? turn : 0, 2.6 * share * dt);
    if (share < 1) return;
    this.steer += (steer * p.steerLock - this.steer) * Math.min(1, dt * 6);
    this.vehicle.updateVehicle(dt, undefined, groups(G_ALL, G_ALL & ~G_WALKER & ~G_CAR & ~G_BARRIER & ~G_KERB_FACE));
    this.hold(!controls);
  }

  override slipAngle(): number {
    return this.swim > 0 ? 0 : super.slipAngle();
  }

  /** Water is no place to come back to. */
  override onSafeGround(): boolean {
    return this.depth < 0.2 && super.onSafeGround();
  }

  protected override updateLean(dt: number): void {
    super.updateLean(dt);
    const s = this.swim;
    if (s) this.sway.step(AFLOAT.drive, s, this.wash, this.pull, this.body.angvel().y, dt);
    else this.sway.rest();
    const lies = Math.max(0, Math.min(this.depth, AFLOAT.draught - this.sway.y));
    this.sunk += (lies - this.sunk) * Math.min(1, dt * 8);
    if (this.sunk < 0.002) this.sunk = 0;
    if (!s) return;
    // theirs is nose down
    this.lean.pitch += (-this.sway.pitch - this.lean.pitch) * s;
    this.lean.roll += (this.sway.roll - this.lean.roll) * s;
  }

  override placeUpright(x: number, z: number, heading: number, nearY?: number): void {
    super.placeUpright(x, z, heading, nearY);
    this.way = null;
    this.plunge = this.entered = this.pull = 0;
    this.sway.rest();
  }
}
