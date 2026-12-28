// The camera behind the player stays on his side of a wall, wherever he stands and looks.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../../src/player/camera';
import type { Physics } from '../../src/player/physics';

/** A house wall along x at z = 0; the player stands north of it (z < 0). */
const physics = {
  castRay: (_x: number, _y: number, z: number, _dx: number, _dy: number, dz: number, max: number) => (dz > 0 && -z / dz <= max ? -z / dz : null),
  foliage: { clear: (_f: unknown, _d: unknown, want: number) => want },
} as unknown as Physics;

describe('camera and walls', () => {
  it.each([0.3, 0.35, 0.5, 0.8, 2, 4])('stays outside with the wall %s m behind the player', (off) => {
    const cam = new FollowCamera(new THREE.PerspectiveCamera(), physics, () => 0);
    for (let yaw = -3; yaw <= 3; yaw += 0.1) for (const pitch of [-0.45, 0, 0.22, 0.8, 1.35]) {
      Object.assign(cam, { yaw, pitch });
      cam.update({ x: 0, y: 1.6, z: -off }, 1 / 60, null);
      expect(cam.camera.position.z, `yaw ${yaw.toFixed(1)} pitch ${pitch}`).toBeLessThan(0);
    }
  });
});
