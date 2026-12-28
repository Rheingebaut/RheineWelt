// The traffic lights as they stand in Düsseldorf, modelled with Blender (tools/assets/props/signals.py); switch `mouldedSignals`.
// Placing, physics and what a light shows are decided elsewhere. The lenses of the model are dark glass; src/signals/lamp-look.ts
// lays the lit ones over them, at the places in LAMP_AT.
import * as THREE from 'three';
import type { Placed } from './catalogue';
import { hash } from './geometry';

export const isSignal = (model: string): boolean => model.startsWith('traffic-light');
/** Metres up to which each level is drawn: as far as the street kit's. */
export const SIGNAL_LEVELS = { near: 13, mid: 50, far: 230 } as const;

const BLACK = new THREE.Color('#141618');
const YELLOW = new THREE.Color('#d9a400');
/** Colour of the box with the push button: black, now and then yellow. */
export function buttonPaint(o: Pick<Placed, 'x' | 'z'>): [number, number, number, number] {
  const c = hash(o.x, o.z + 1.3) < 0.25 ? YELLOW : BLACK;
  return [c.r, c.g, c.b, 0];
}
