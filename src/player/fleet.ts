// The vehicles nobody uses, beside the one the player used last (`Player.car`). They stand there with
// the brake on as real bodies, can be pushed, and become "the" vehicle when the player gets in.
import { drawVehicle } from '../vehicles/draw';
import { doorDistance, kindOf } from '../vehicles/kinds';
import type { VehicleView } from '../vehicles/view';
import type { Car } from './car';

export interface ParkedCar {
  id: string;
  car: Car;
  view: VehicleView;
  /** Belongs to the world, not to the player (a boat at its mooring): not saved, and none of his goes away for it. */
  guest?: boolean;
  /** Somebody else's, and locked: nobody just gets in (`Player.unlock`). */
  locked?: boolean;
}

/** More than this and the oldest one goes away. */
export const MOST_CARS = 10;
/** Bicycles from racks are counted apart, by the beginning of their id (it stays with them in the save). */
export const RACK = 'rack:';
export const MOST_RACK = 3;

/** Who has to go now that one more stands there: the oldest of those he has too many of, never the first one of all (`home`). */
export function surplus(list: readonly { id: string; guest?: boolean }[], home?: string): string | null {
  const his = list.filter((c) => !c.guest);
  const bikes = his.filter((c) => c.id.startsWith(RACK));
  if (bikes.length > MOST_RACK) return bikes[0]!.id;
  return his.length - bikes.length >= MOST_CARS ? (his.find((c) => c.id !== home && !c.id.startsWith(RACK))?.id ?? null) : null;
}

export class Fleet {
  readonly list: ParkedCar[] = [];

  constructor(
    private liftAt: (x: number, z: number) => number,
    /** Is there ground to stand on? A vehicle left far behind waits until its tile comes back. */
    private isSolid: (x: number, z: number) => boolean = () => true,
    /** Its ground has come in: it may have been put there before the street was known. */
    private arrive?: (car: Car) => void,
  ) {}

  get(id: string): ParkedCar | undefined {
    return this.list.find((c) => c.id === id);
  }

  /** Takes it out of the list; the vehicle itself lives on. */
  release(id: string): ParkedCar | null {
    const i = this.list.findIndex((c) => c.id === id);
    return i < 0 ? null : this.list.splice(i, 1)[0]!;
  }

  /** The vehicle goes away for good. */
  remove(id: string): boolean {
    const c = this.release(id);
    c?.car.dispose();
    c?.view.root.removeFromParent();
    return c !== null;
  }

  /** The one with the nearest door in reach (`distance` below 0, as in `doorDistance`). */
  nearest(at: { x: number; y: number; z: number }): { parked: ParkedCar; distance: number } | null {
    let best: { parked: ParkedCar; distance: number } | null = null;
    for (const parked of this.list) {
      if (parked.locked) continue;
      const distance = doorDistance(kindOf(parked.car.profile.id), parked.car, at);
      if (distance < (best?.distance ?? 0)) best = { parked, distance };
    }
    return best;
  }

  /** Before the physics step. `each` = around the vehicle's own step (the water moves it). */
  before(dt: number, each?: { before(car: Car): void; after(car: Car, dt: number): void }): void {
    for (const { car } of this.list) {
      const at = car.position();
      const there = car.hangs || this.isSolid(at.x, at.z);
      if (car.body.isEnabled() !== there) {
        car.body.setEnabled(there);
        if (there) this.arrive?.(car);
      }
      if (!there) continue;
      each?.before(car);
      car.fixedUpdate(null, dt);
      each?.after(car, dt);
    }
  }

  /** After the physics step. */
  after(dt: number): void {
    for (const { car } of this.list) if (car.body.isEnabled()) car.afterStep(dt);
  }

  render(alpha: number, dt: number): void {
    for (const { car, view } of this.list) {
      const { curr } = car.poses();
      drawVehicle(car, view, alpha, dt, this.liftAt(curr.x, curr.z));
    }
  }
}
