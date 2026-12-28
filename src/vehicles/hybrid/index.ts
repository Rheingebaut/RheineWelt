// A racing car with a hybrid drive (drive.ts) beside its engine. Behind the switch `hybridDrive`; without it the engine is alone.
import { isOn } from '../../core/switches';
import type { CarControls } from '../../player/car';
import { Racer } from '../racer';
import { HybridDrive, hybridOf } from './drive';

/** `Car` brakes with impulses per wheel and step: times this it is newtons for the whole car (src/player/profiles.ts). */
const NEWTONS = 240;

export class HybridRacer extends Racer {
  readonly hybrid = make(this.profile.id);

  override fixedUpdate(controls: CarControls | null, dt: number): void {
    const { hybrid, profile, electric } = this;
    electric.front = electric.rear = 0;
    if (hybrid && controls) {
      const force = hybrid.step(
        {
          throttle: controls.throttle, speed: this.forwardSpeed(), maxSpeed: profile.maxSpeed, brakes: profile.brake * NEWTONS,
          health: this.power, free: !controls.handbrake && this.wheelsOnGround() > 2 && !this.damage?.flat?.length,
        },
        dt,
      );
      electric.front = force * hybrid.traits.front;
      electric.rear = force - electric.front;
    } else if (hybrid) hybrid.power = 0;
    super.fixedUpdate(controls, dt);
  }
}

function make(id: string): HybridDrive | null {
  const traits = hybridOf(id);
  return traits && isOn('hybridDrive') ? new HybridDrive(traits) : null;
}
