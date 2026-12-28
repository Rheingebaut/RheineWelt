// What the mirrors of the player's car see, as one wedge on the ground behind him. Whoever leaves things out because they are not
// in the picture asks here too, or the street in the mirrors would be empty. Off (nobody sits in a car): nothing is asked.
import type * as THREE from 'three';

export const mirrorView = {
  on: false,
  x: 0,
  z: 0,
  /** Backwards along the car. */
  dx: 0,
  dz: 1,
  /** Counts up when it goes on or off: lists filled for one view are to be filled anew. */
  turn: 0,
  /** He looks ahead: nothing is in the mirrors and in the picture at once. */
  apart: true,
};
/** Half its opening. */
const [COS, SIN] = [Math.cos(0.5), Math.sin(0.5)];

/** Is something of radius `r` in it, no more than `reach` metres off? */
export function inMirrors(x: number, z: number, r: number, reach: number): boolean {
  const v = mirrorView;
  if (!v.on) return false;
  const [px, pz] = [x - v.x, z - v.z];
  const along = px * v.dx + pz * v.dz;
  if (!(along > -r && along < reach + r)) return false;
  return Math.abs(px * v.dz - pz * v.dx) * COS - along * SIN < r;
}

export function setMirrorView(at: { x: number; z: number; dx: number; dz: number } | null): void {
  if (mirrorView.on !== !!at) mirrorView.turn++;
  mirrorView.on = !!at;
  if (at) Object.assign(mirrorView, at);
}

/** Metres one sees in the mirrors; haze hides the end (src/vendor/ruhrside/mirrors/glass.ts). */
export const MIRROR_FAR = 150;

const parts = new Set<(on: boolean) => void>();
/** `f(true)` is called before a mirror is drawn and `f(false)` after it: leave out what nobody sees in so small a picture, or show a simpler form. Returns how to end that. */
export function inMirrorPicture(f: (on: boolean) => void): () => void {
  parts.add(f);
  return () => void parts.delete(f);
}
/** The same for a part that only leaves things out: all that `what` names and that shows. */
export function notInMirrors(what: () => Iterable<THREE.Object3D | null | undefined>): () => void {
  const hidden: THREE.Object3D[] = [];
  return inMirrorPicture((on) => {
    if (on) for (const o of what()) if (o?.visible) hidden.push(o);
    for (const o of hidden) o.visible = !on;
    if (!on) hidden.length = 0;
  });
}
/** True while a mirror is drawn: lists that follow the camera stay as they are for the picture itself. */
export let drawingMirror = false;
export function forMirror(on: boolean): void {
  drawingMirror = on;
  for (const f of parts) f(on);
}
