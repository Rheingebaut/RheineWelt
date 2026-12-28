// The camera behind a train below the ground: between its roof and the ceiling of the tube, along the slope of the track. In the
// open it hangs higher than the tube is (rails/drive.ts, rails/ride/).
import type { RailPath } from './path';

/** Metres it looks lower than in the open, and radians it looks down at the train. */
export const LOWER = 1;
export const FLAT = 0.03;
/** How it looks down when it comes out again. */
const OPEN = 0.2;
/** Metres of track before the mouth and behind it in which it goes down and comes up. */
const EASE = 25;
/** The most it turns down in one picture. */
const TURN = 0.02;

/** 0 in the open, 1 below the ground, for a place `s` on the track and a camera `behind` metres behind it. */
export function share(path: RailPath, s: number, behind: number): number {
  const u = path.line.under;
  if (!u) return 0;
  const from = u[0]! > 0 ? (s - u[0]! + EASE) / EASE : 1; // some lines begin below the ground
  return Math.max(0, Math.min(1, from, (u[1]! + behind + EASE - s) / EASE));
}

/** Radians up at which a camera `behind` metres behind looks along the track. */
export function pitchAt(path: RailPath, s: number, behind: number): number {
  const [here, back] = [path.spot(s).y, path.spot(Math.max(0, s - behind)).y];
  return FLAT + (here === null || back === null ? 0 : Math.atan2(back - here, Math.min(s, behind) || 1));
}

/** Lowers the look for this picture; gives the metres its target sits lower. `at` = where he sits. */
export function duck(train: { path: RailPath; end: number }, at: { x: number; z: number }, cam: { pitch: number; yaw: number }, heading: number, behind: number): number {
  const { path } = train;
  const front = path.spot(train.end);
  const s = train.end - Math.hypot(front.x - at.x, front.z - at.z);
  const k = share(path, s, behind);
  if (k > 0) {
    // seen from the front the slope is the other way round
    const slope = (pitchAt(path, s, behind) - FLAT) * Math.cos(cam.yaw - heading);
    const want = OPEN + (FLAT + slope - OPEN) * k;
    cam.pitch += Math.max(-TURN, Math.min(TURN, want - cam.pitch));
  }
  return LOWER * k;
}
