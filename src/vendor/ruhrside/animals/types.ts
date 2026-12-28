// What the game knows of the taken-over code beside it (beasts.ts, herds.ts, water-birds.ts).
import type * as THREE from 'three';

export interface Ground { groundAt(x: number, z: number, y?: number): number }

/** The legs, back and breath of one animal while it is near. */
export interface StepsOf {
  sway: number;
  update(b: Beast, dt: number, ground: Ground, real?: number): boolean;
  bends(graze: number, at?: number): number;
  matrix(b: Beast, to: Float32Array | number[], at?: number): void;
  carried(p: readonly number[]): [number, number, number];
}
export interface Kind { r: number; leg: number; long: number; far: number; lie?: number; hops?: number; dog?: boolean; dusk?: boolean; second?: [string, number]; walk: number; run: number; fear: number; tints: readonly string[] }
export interface Beast {
  no: number;
  /** Its name for good: pen and number. */
  home: string;
  species: string;
  kind: Kind;
  x: number;
  y: number;
  z: number;
  h: number;
  pitch: number;
  size: number;
  v: number;
  graze: number;
  look: number;
  lie: number;
  sit?: number;
  swing: number;
  phase: number;
  tint: string;
  coat: [string, number] | null;
  mode: string;
  fast?: boolean;
  away: boolean;
  steps?: StepsOf | null;
}
export interface Pen {
  key: string;
  kind: string;
  rings: number[][];
  box: { x0: number; x1: number; z0: number; z1: number };
  x: number;
  z: number;
  grass: boolean;
  caged: null;
  mapped: null;
  /** Who lives there. */
  herd: string[];
  /** May an animal of this pen stand here? */
  free(x: number, z: number): boolean;
  pasture?: { species: string; range: number; spread: number; near: number; edge: number; many: number };
  animals?: Beast[];
}
export interface Who { x: number; y: number; z: number; v: number; car: boolean; there?: boolean; hovers?: boolean }
export interface HerdsOf {
  pens: Pen[];
  /** Homes of animals that were taken away. */
  out: Map<string, string>;
  dusk: boolean;
  resting: boolean;
  update(dt: number, who: Who, day: number, round: { x: number; z: number }, solid: { x: number; z: number; r: number }[]): void;
  scare(x: number, z: number, r: number, y?: number): void;
  take(b: Beast): string;
}
export interface SwimBird { x: number; y: number; z: number; species: string; state: string; fade: number; fly: unknown }
export interface WaterBirdsOf {
  groups: { x: number; z: number; species: string; birds: SwimBird[]; name: string }[];
  rings: { x: number; y: number; z: number; k: number }[];
  birds: number;
  scare(x: number, z: number, r: number): void;
  update(dt: number, round: { x: number; z: number }, o: { who?: (Who & { swims?: boolean })[]; boats?: BoatNear[]; day?: number }): boolean;
}
export interface BoatNear { x: number; z: number; heading: number; L: number; B: number; vx: number; vz: number }
export interface BirdPictureOf {
  group: THREE.Group;
  start(): void;
  add(b: SwimBird, far: number): unknown;
  done(): void;
}
