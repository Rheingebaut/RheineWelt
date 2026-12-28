// Prams of the parents: body, hood, blanket, handle and four wheels, one drawing for all of them.
import * as THREE from 'three';
import { Pieces, piecesMaterial } from './pieces';

/** How far before the one who pushes. */
const AHEAD = 0.82;

function pram(): THREE.BufferGeometry {
  const p = new Pieces();
  p.add(new THREE.SphereGeometry(0.3, 16, 8, 0, 6.283, Math.PI / 2, Math.PI / 2), '#22304e', [0, 0.72, 0], [0, 0, 0], [0.68, 0.72, 1.3]);
  p.add(new THREE.SphereGeometry(0.3, 16, 8, 0, Math.PI, 0, Math.PI / 2), '#2b3c60', [0, 0.72, 0.04], [0, 0, 0], [0.7, 1.05, 1.15]);
  p.add(new THREE.SphereGeometry(0.27, 14, 7, 0, 6.283, 0, Math.PI / 2), '#d9cbb0', [0, 0.71, -0.12], [0, 0, 0], [0.7, 0.35, 0.95]);
  p.ball(0.075, '#d9a184', [0, 0.8, 0.09]).ball(0.085, '#b3262a', [0, 0.825, 0.115], [1, 0.95, 1]);
  p.add(new THREE.TorusGeometry(0.3, 0.012, 5, 24), '#c9ccd0', [0, 0.72, 0], [Math.PI / 2, 0, 0], [0.7, 1.31, 1]);
  for (const x of [-0.22, 0.22]) {
    p.rod([x, 0.2, -0.33], [x * 0.8, 0.55, 0.2], 0.011, '#c9ccd0').rod([x, 0.2, 0.33], [x * 0.8, 0.55, -0.2], 0.011, '#c9ccd0').rod([x * 0.8, 0.55, 0.2], [x * 0.95, 1.0, 0.56], 0.011, '#c9ccd0');
    for (const z of [-0.33, 0.33]) {
      p.add(new THREE.TorusGeometry(0.17, 0.018, 7, 22), '#17171a', [x * 1.2, 0.19, z], [0, Math.PI / 2, 0]).ball(0.022, '#c9ccd0', [x * 1.2, 0.19, z]);
      for (let i = 0; i < 4; i++) p.rod([x * 1.2, 0.19 - 0.16 * Math.cos(i * 0.785), z - 0.16 * Math.sin(i * 0.785)], [x * 1.2, 0.19 + 0.16 * Math.cos(i * 0.785), z + 0.16 * Math.sin(i * 0.785)], 0.003, '#c9ccd0', 3);
    }
  }
  return p.rod([-0.21, 1.0, 0.56], [0.21, 1.0, 0.56], 0.017, '#17171a').box(0.34, 0.12, 0.42, '#3a3f4a', [0, 0.27, 0]).geometry();
}

export class Prams {
  readonly mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private one = new THREE.Vector3(1, 1, 1);
  private at = new THREE.Vector3();

  constructor(count: number) {
    this.mesh = new THREE.InstancedMesh(pram(), piecesMaterial(), count);
    this.mesh.name = 'prams';
    this.mesh.frustumCulled = false;
    this.mesh.userData.shadow = 'both';
  }

  set(i: number, who: { x: number; y: number; z: number; heading: number }): void {
    this.at.set(who.x - Math.sin(who.heading) * AHEAD, who.y, who.z - Math.cos(who.heading) * AHEAD);
    this.mesh.setMatrixAt(i, this.m.compose(this.at, this.q.setFromAxisAngle(this.up, who.heading), this.one));
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  drop(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}
