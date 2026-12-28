// The rules of the camera in the player's hand, without browser and picture: how far it goes, how big the photo gets,
// what the file is called, and when it stays in the pocket (tests/unit/photo/camera.test.ts).
import type { Events } from '../core/events';
import { MOST } from './plan';

export const CAMERA = {
  /** Metres it may be away from the player. */
  reach: 30,
  /** Metres it stays above what one stands on. */
  floor: 0.35,
  /** Higher than this in one step is a wall or the underside of a bridge, not a slope. */
  step: 1,
  /** m/s. */
  speed: 5,
  /** Field of view from top to bottom, degrees: tele and wide. */
  tele: 10,
  wide: 85,
} as const;

/** `heading` and `pitch` in radians: 0 = north and level, positive to the left and up. `fov` in degrees. */
export interface CameraPose {
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  fov: number;
}
export interface CameraMove {
  /** −1 … 1, or more pixels of a stick: along the view, to its right, and straight up. */
  forward: number;
  right: number;
  up: number;
}
type Point = { x: number; y: number; z: number };

/** One step of `dt` seconds: along the view, never further from `centre` than the reach, never into the ground or through a deck. */
export function moved(p: CameraPose, go: CameraMove, dt: number, centre: Point, standAt: (x: number, z: number, from?: number) => number | null): CameraPose {
  const long = Math.max(1, Math.hypot(go.forward, go.right, go.up));
  const by = (CAMERA.speed * dt) / long;
  const level = Math.cos(p.pitch) * go.forward;
  const to = {
    x: p.x + (-Math.sin(p.heading) * level + Math.cos(p.heading) * go.right) * by,
    y: p.y + (Math.sin(p.pitch) * go.forward + go.up) * by,
    z: p.z + (-Math.cos(p.heading) * level - Math.sin(p.heading) * go.right) * by,
  };
  const away = Math.hypot(to.x - centre.x, to.y - centre.y, to.z - centre.z);
  if (away > CAMERA.reach) for (const k of ['x', 'y', 'z'] as const) to[k] = centre[k] + ((to[k] - centre[k]) * CAMERA.reach) / away;
  const ground = standAt(to.x, to.z, p.y);
  if (ground === null) return p;
  const least = ground + CAMERA.floor;
  if (least - p.y > CAMERA.step) return p;
  to.y = Math.max(to.y, least);
  if (Math.hypot(to.x - centre.x, to.y - centre.y, to.z - centre.z) > CAMERA.reach + 0.01 && away <= CAMERA.reach) return p;
  return { ...p, ...to };
}

/** `right`, `down` in radians. */
export function turned(p: CameraPose, right: number, down: number): CameraPose {
  // with a long lens the same movement of the hand turns less
  const k = Math.min(1, p.fov / 60);
  return { ...p, heading: p.heading - right * k, pitch: Math.max(-1.5, Math.min(1.5, p.pitch - down * k)) };
}

/** `steps` > 0 = closer. */
export function zoomed(p: CameraPose, steps: number): CameraPose {
  return { ...p, fov: Math.max(CAMERA.tele, Math.min(CAMERA.wide, p.fov * 0.92 ** steps)) };
}

export interface Size {
  width: number;
  height: number;
}
/** The sizes to try, one after the other: the window times two within 3840 × 2160, and if the machine cannot, the window itself. */
export function photoSizes(width: number, height: number): Size[] {
  const [w, h] = [Math.max(64, Math.round(width)), Math.max(64, Math.round(height))];
  const k = Math.min(2, 3840 / w, 2160 / h);
  const big = { width: Math.round(w * k), height: Math.round(h * k) };
  const plain = { width: Math.min(w, MOST.side), height: Math.min(h, MOST.side) };
  return big.width > plain.width ? [big, plain] : [big];
}

/** The time on the player's own clock, so that no two photos have the same name. */
export function photoName(at: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map(two).join('-');
  return `rheinewelt-0211-${day}-${[at.getHours(), at.getMinutes(), at.getSeconds()].map(two).join('-')}.png`;
}

/** Seconds a short dip to black lasts (src/ui/fade.ts), and a little more. */
const DIP = 0.5;

/**
 * Whether the camera may come out now. A list or a talk (also the card of a race) freezes the input, a scene (the arrest) and the
 * mini-games have it for themselves, the map and the pause menu stop the game, and nothing is to be photographed in the dark.
 */
export function watchMoments(events: Events, player: { readonly frozen: boolean; readonly taken: boolean }, now: () => number = () => performance.now() / 1000): { free(): boolean } {
  let [started, paused, talk, black] = [false, false, false, false];
  let dip = -Infinity;
  events.on('game.start', () => (started = true));
  events.on('game.paused', (p) => (paused = p.paused));
  events.on('dialogue.show', () => (talk = true));
  events.on('dialogue.hide', () => (talk = false));
  events.on('screen.black', ({ on }) => {
    if (black && !on) dip = now(); // it takes a moment to get light again
    black = on;
  });
  for (const e of ['screen.dip', 'player.entered_vehicle', 'player.left_vehicle'] as const) events.on(e, () => (dip = now()));
  return { free: () => started && !paused && !talk && !black && now() - dip > DIP && !player.frozen && !player.taken };
}
