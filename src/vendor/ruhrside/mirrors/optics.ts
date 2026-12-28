// The picture in a car's mirror: the eye is mirrored at the glass, and from there a camera looks out through the glass as
// through a window. Drawn only now and then; in between the glass shader (glass.ts) moves what was drawn to where it is seen now.
import * as THREE from 'three';

export type Slot = 'inner' | 'left' | 'right';

interface Kind {
  /** Pixels at medium quality. */
  size: readonly [number, number];
  /** Drawn anew every so many pictures. */
  every: number;
  /** How much more than a flat mirror it shows: in the middle, and more towards the edge. */
  wide: readonly [number, number];
  /** Where the outer part of the glass begins to bend away, as a share of its half, and how much. */
  past: readonly [number, number];
  /** Radius of its corners, metres; below 0: the power of a rounded square. */
  round: number;
  /** Share of the light it lets through when dimmed at night. */
  dims: number;
  tint: readonly [number, number, number];
}
export const MIRRORS: Readonly<Record<Slot, Kind>> = {
  inner: { size: [384, 104], every: 3, wide: [1, 0], past: [9, 0], round: 0.0146, dims: 0.34, tint: [0.76, 0.8, 0.83] },
  left: { size: [208, 136], every: 6, wide: [1.38, 0.2], past: [0.62, 2.6], round: -2.6, dims: 0.75, tint: [0.68, 0.74, 0.8] },
  right: { size: [172, 136], every: 7, wide: [1.38, 0.2], past: [9, 0], round: -2.6, dims: 0.75, tint: [0.68, 0.74, 0.8] },
};
/** By quality: size of the pictures, and how many pictures more it waits. */
export const PACE = { low: [0.75, 2], medium: [1, 1], high: [1.35, 0] } as const;
/** Seconds a picture takes from which on it waits longer, and how many pictures. */
export const SLOW = [0.018, 2] as const;
/** Radians the car turns that count like one round. */
export const TURNED = 0.045;
/** A little more is drawn than the glass shows. */
const MARGIN = 1.14;
/** Metres behind the glass where the picture begins: past the frame, past the housing. */
const BEGINS = { inner: 0.015, outer: 0.06 };

/** The glass in the car's frame: middle, normal towards the driver, right and up as he sees them, half its size. */
export interface Glass {
  slot: Slot;
  at: THREE.Vector3;
  n: THREE.Vector3;
  r: THREE.Vector3;
  u: THREE.Vector3;
  half: readonly [number, number];
  /** Metres behind the glass where its picture begins, if not right behind the frame. */
  from?: number;
}

const [E, D] = [new THREE.Vector3(), new THREE.Vector3()];
const M = new THREE.Matrix4();

export class Optics {
  /** Half of what is drawn, in the plane of the glass, and its middle. */
  readonly wide: readonly [number, number];
  readonly mid: number;
  readonly side: number;

  constructor(readonly glass: Glass) {
    const { wide: [v, y], past: [b, x], round } = MIRRORS[glass.slot];
    const [hx, hy] = glass.half;
    this.side = glass.slot === 'left' ? -1 : 1;
    const c = v + y * (round > 0 ? 1.75 : 1.1);
    const w = Math.max(0, 1 - b) ** 2 * x;
    this.wide = [hx * (c + w / 2) * MARGIN, hy * c * MARGIN];
    this.mid = (this.side * hx * w) / 2;
  }

  /** Puts the camera to the mirrored eye. `eye` in the car's frame; `body`: the car in the world. False: he sees it from behind. */
  aim(eye: THREE.Vector3, body: THREE.Matrix4, cam: THREE.PerspectiveCamera, far: number): boolean {
    const { at, n, r, u, slot, from } = this.glass;
    const p = D.subVectors(eye, at).dot(n);
    if (!(p > 0.03)) return false;
    E.copy(eye).addScaledVector(n, -2 * p);
    D.subVectors(at, E);
    const near = p + (from ?? (slot === 'inner' ? BEGINS.inner : BEGINS.outer));
    const x = (-D.dot(r) - this.mid) / p;
    const y = D.dot(u) / p;
    const [l, h] = [this.wide[0] / p, this.wide[1] / p];
    M.set(-r.x, u.x, -n.x, E.x, -r.y, u.y, -n.y, E.y, -r.z, u.z, -n.z, E.z, 0, 0, 0, 1);
    cam.matrixWorld.multiplyMatrices(body, M);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.position.setFromMatrixPosition(cam.matrixWorld);
    cam.near = near;
    cam.far = far;
    cam.projectionMatrix.makePerspective((x - l) * near, (x + l) * near, (y + h) * near, (y - h) * near, near, far, cam.coordinateSystem);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    return true;
  }
}
