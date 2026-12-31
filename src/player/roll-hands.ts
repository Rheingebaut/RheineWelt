// The player's hands on a bin he rolls (src/player/roll.ts), and what the interact key says and does about it.
import * as THREE from 'three';
import { handsTo } from '../vehicles/rider';
import { BinRoller } from './roll';

export class BinHands extends BinRoller {
  /** Asked before all else: whoever holds one can only let go. */
  letGoAction(key: string): { hint: string; run: () => void } | null {
    return this.holding ? { hint: `${key} – Tonne loslassen`, run: () => this.letGo() } : null;
  }

  takeAction(key: string): { hint: string; run: () => void } | null {
    const at = this.inReach();
    return at && { hint: `${key} – Tonne ${at.lies ? 'aufheben' : 'anfassen'}`, run: () => void this.take(at.id) };
  }

  /** Ahead of him he pushes it with both hands, behind him he draws it with the nearer one. */
  lay(person: THREE.Object3D): void {
    const grips = this.grips();
    if (!grips) return;
    const [left, right] = grips.map((g) => new THREE.Vector3(g.x, g.y, g.z)) as [THREE.Vector3, THREE.Vector3];
    person.updateWorldMatrix(true, false);
    const middle = person.worldToLocal(left.clone().add(right).multiplyScalar(0.5));
    if (middle.z < -0.1) handsTo(person, left, right, 0.12);
    else {
      const centre = left.add(right).multiplyScalar(0.5);
      if (middle.x < -0.05) handsTo(person, centre, null);
      else handsTo(person, null, centre);
    }
  }
}
