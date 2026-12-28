// The camera of whoever is carried (train, tram). The player's picture is made before the traffic moves, so a camera set to
// where the vehicle was, or to a guess of where it will be, is off by the difference between two pictures' times: at 120 km/h
// half a metre when one picture takes 16 ms longer. So the camera is set first, and goes along when the vehicle has moved.
import * as THREE from 'three';
import type { Vec3 } from '../core/types';

const UP = new THREE.Vector3(0, 1, 0);

export class Carried {
  private focus: Vec3 | null = null;
  private eye = new THREE.Vector3();
  private off = new THREE.Vector3();

  /** The camera was set in this picture, for somebody at `focus`; null = nobody is carried. */
  set(camera: THREE.Camera, focus: Vec3 | null): void {
    this.focus = focus && { ...focus };
    this.eye.copy(camera.position);
  }

  /** He is at `to` now, and his seat has turned by `turn`: false = the camera stays, for somebody else holds it, or it was not set for him. */
  go(camera: THREE.Camera, to: Vec3, turn: number): boolean {
    const { focus, eye, off } = this;
    if (!focus || !camera.position.equals(eye) || ![to.x, to.y, to.z, turn].every(Number.isFinite)) return false;
    off.set(eye.x - focus.x, eye.y - focus.y, eye.z - focus.z).applyAxisAngle(UP, turn);
    camera.position.set(to.x + off.x, to.y + off.y, to.z + off.z);
    camera.rotateOnWorldAxis(UP, turn);
    this.set(camera, to);
    return true;
  }
}
