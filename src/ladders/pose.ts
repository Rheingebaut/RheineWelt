// Hand over hand: there is no climbing clip in the figures, so the pose is made here, with the same joints as on a
// saddle (src/vehicles/rider.ts). Hands and feet stay on their rung while the body goes past, then reach for the next.
import * as THREE from 'three';
import { poseRider, type RiderPose } from '../vehicles/rider';
import { CLIMB } from './rules';

const v = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** Metres from one grip of a hand to its next: two rungs. */
const CYCLE = 0.66;

export class ClimbPose {
  /** At the climber's feet; -z points at the ladder, y along it. */
  private frame = new THREE.Object3D();
  private pose: RiderPose = { hip: v(), crouch: 0, feet: [v(), v()], hands: [v(), v()], toes: 0.1 };

  /** `heading` faces the ladder; `lean` = radians of the ladder from the upright; `climbed` = metres so far. */
  lay(person: THREE.Object3D, feet: { x: number; y: number; z: number }, heading: number, lean: number, climbed: number): void {
    this.frame.position.set(feet.x, feet.y, feet.z);
    this.frame.rotation.set(-lean, heading, 0, 'YXZ');
    this.frame.updateMatrixWorld(true);
    const p = this.pose;
    const sway = Math.sin((climbed / CYCLE) * 2 * Math.PI);
    p.hip.set(0.03 * sway, 0.86, 0.04);
    p.crouch = 0.28;
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      // the left hand moves with the right foot
      p.hands[i].set(side * 0.2, 1.48 + step(climbed / CYCLE + i * 0.5), -CLIMB.off + 0.03);
      const foot = step(climbed / CYCLE + (1 - i) * 0.5);
      p.feet[i].set(side * 0.13, 0.12 + foot, -CLIMB.off + 0.12);
    }
    poseRider(person, this.frame, p);
  }
}

/** Height against the body of a grip that is held for half a cycle, then moved up: sinks by itself, then rises quickly. */
function step(cycles: number): number {
  const k = cycles - Math.floor(cycles);
  return k < 0.5 ? (0.25 - k) * CYCLE : (-0.25 + (k - 0.5) * 2 * 0.5) * CYCLE;
}
