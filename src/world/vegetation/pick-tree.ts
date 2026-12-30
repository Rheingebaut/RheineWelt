// Turns one real tree into a model, following the rule table in public/vegetation/manifest.json.
import type { TreePlacement } from './forest';
import { varied } from './variety';

export type Shape = 'whole' | 'twin' | 'leaning' | 'old' | 'slim';
export type Setting = 'clipped' | 'avenue' | 'forest' | 'park' | 'street' | 'garden';

export interface RealTree {
  id: string;
  x: number;
  y: number;
  z: number;
  h: number;
  r: number;
  kind: 'broadleaf' | 'conifer';
  /** Latin name, if known. */
  species?: string;
}

export interface VariantInfo {
  id: string;
  height: number;
  crownRadius: number;
  triangles: number[];
  nodes: string[];
  impostor?: { row: number; size: number };
  /** Model trees come in sizes, 0 = young; a tree takes the one nearest to its height. */
  size?: number;
  /** How it grew: straight, with a twin stem, leaning, broad and old, or slim as a street tree with its crown pruned up. */
  shape?: Shape;
  /** Space a camera stays out of, metres in model space. */
  camera: { shape: 'cylinder' | 'box'; trunkRadius?: number; crownFrom?: number; /** Height of the very lowest leaf. */ leafFrom?: number; crownTo?: number; crownRadius?: number; halfLength?: number; halfDepth?: number; top?: number };
}

/** The parts of public/vegetation/manifest.json the game reads. */
export interface VegetationManifest {
  species: Record<string, { file: string; scale: [number, number]; variants: VariantInfo[] }>;
  impostors: { color: string; normal: string; views: number; rows: number };
  treeRules: {
    latin: Record<string, string>;
    rules: { kind?: string; setting?: Setting[]; h: [number, number]; slim?: number; models: [string, number][] }[];
  };
}

/** 0 … 1, always the same for the same text. */
const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** Any of them; of trees in several sizes any that needs the least stretching, and none that `taken` says stands next to it, as far as there are others. */
function pickVariant(all: readonly VariantInfo[], h: number, dice: number, shapes: readonly Shape[], taken: (variant: number) => number = () => 0): number {
  const suited = all.filter((v) => !v.shape || shapes.includes(v.shape));
  const variants = suited.length ? suited : all;
  if (variants[0]!.size === undefined) return Math.floor(dice * variants.length);
  const off = (v: VariantInfo): number => Math.abs(Math.log(h / v.height));
  const size = variants.reduce((a, b) => (off(b) < off(a) ? b : a)).size;
  const same = variants.filter((v) => v.size === size);
  // only one of that size, the tall slender one: the next size grown up beside it, or a street would be all alike
  const fit = (same.length > 1 ? same : variants.filter((v) => v.size === size || off(v) < 0.35)).map((v) => all.indexOf(v));
  const from = Math.floor(dice * fit.length);
  const turned = fit.map((_, i) => fit[(from + i) % fit.length]!);
  return turned.reduce((a, b) => (taken(b) < taken(a) ? b : a));
}

const shapeOf = (id: string): string => /\d+$/.exec(id)?.[0] ?? id;

/** Metres within which two trees of one kind should not have the same shape: two places along a row. */
const APART = 26;

/** Remembers which shapes stand where. A shape is what its id ends in: lime_l2 is the old one of lime_m2. */
export class Neighbours {
  private cells = new Map<string, { x: number; z: number; shape: string }[]>();

  private key = (species: string, i: number, j: number): string => `${species}|${i}|${j}`;

  /** How much a shape is already seen round a place, nearer ones counting more. */
  seen(species: string, x: number, z: number, id: string): number {
    const shape = shapeOf(id);
    const [i, j] = [Math.floor(x / APART), Math.floor(z / APART)];
    let sum = 0;
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++)
        for (const t of this.cells.get(this.key(species, a, b)) ?? []) if (t.shape === shape) sum += Math.max(0, 1 - Math.hypot(t.x - x, t.z - z) / APART) ** 2;
    return sum;
  }

  add(species: string, x: number, z: number, id: string): void {
    const k = this.key(species, Math.floor(x / APART), Math.floor(z / APART));
    const list = this.cells.get(k);
    const t = { x, z, shape: shapeOf(id) };
    if (list) list.push(t);
    else this.cells.set(k, [t]);
  }
}

/** Trees with room on all sides: parks, the river meadows, woods, large gardens, old avenues. */
export const ROOMY: readonly Shape[] = ['whole', 'twin', 'leaning', 'old'];
/** Crown radius to height, as surveyed, from which a tree is no slender street tree wherever it stands. */
const BROAD = 0.3;
/** A crown so narrow is slender wherever it stands. */
const NARROW = 0.17;

/**
 * Which shapes suit a place. `houses`: a house front stands within reach of the crown; `street`: so does a carriageway.
 * Between houses, or on the pavement, trees are slim and pruned up, unless the survey measured a broad crown: then it is the
 * straight tree, for nobody lets a leaning or low forked one stand there. `steep`: the ground falls away at its foot. An old
 * tree spreads its roots flat over three metres, so it needs level ground; and in a planted row all are of one age, so a stout
 * one stands there only under a crown as broad as an old tree's.
 */
export function shapesFor(t: { h: number; r: number }, setting: Setting, houses: boolean, street: boolean, steep = false): readonly Shape[] {
  const shapes = room(t, setting, houses, street);
  return steep || (setting === 'avenue' && t.r / t.h < BROAD) ? shapes.filter((s) => s !== 'old') : shapes;
}
function room(t: { h: number; r: number }, setting: Setting, houses: boolean, street: boolean): readonly Shape[] {
  if (setting === 'forest' || setting === 'park') return t.r / t.h < NARROW ? ['whole', 'slim'] : ROOMY;
  if (street && (houses || setting === 'street')) return t.r / t.h < BROAD ? ['slim'] : ['whole'];
  if (houses) return t.r / t.h < BROAD ? ['slim', 'whole'] : ['whole', 'twin'];
  if (street) return t.r / t.h < NARROW ? ['slim', 'whole'] : ['whole', 'twin', 'old'];
  return ROOMY;
}

export function pickTree(manifest: VegetationManifest, t: RealTree, setting: Setting, near?: Neighbours, shapes: readonly Shape[] = ROOMY): TreePlacement {
  const { latin, rules } = manifest.treeRules;
  const slim = t.r / t.h;
  let id = t.species ? latin[t.species.split(' ')[0]!] : undefined;
  if (!id) {
    const rule = rules.find((r) => (r.kind ?? 'broadleaf') === t.kind && (!r.setting || r.setting.includes(setting)) && t.h >= r.h[0] && t.h < r.h[1] && (!r.slim || slim < r.slim));
    const models = rule?.models ?? [['lime', 1]];
    let d = hash(t.id) * models.reduce((s, m) => s + m[1], 0);
    id = models.find((m) => (d -= m[1]) <= 0)?.[0] ?? models[0]![0];
  }
  const variants = manifest.species[id]!.variants;
  const variant = pickVariant(variants, t.h, hash(`${t.id}v`), shapes, near && ((v) => near.seen(id, t.x, t.z, variants[v]!.id)));
  const v = variants[variant]!;
  near?.add(id, t.x, t.z, v.id);
  const scale = t.h / v.height;
  const spread = Math.min(1.2, Math.max(0.8, t.r / (v.crownRadius * scale)));
  // lighter and darker trees, and a little yellower and bluer: beside each other they are of one family of greens
  const [light, hue] = varied() ? [0.15, 0.1] : [0.1, 0.12];
  const k = 1 - light + 2 * light * hash(`${t.id}k`);
  const w = hue * (hash(`${t.id}w`) - 0.5);
  return { species: id, variant, x: t.x, y: t.y, z: t.z, rotation: hash(`${t.id}a`) * 6.283, scale, spread, tint: [k * (1 + w), k, k * (1 - w)] };
}

/** Lorries and the bus pass below this. */
export const CLEAR_HEIGHT = 4.3;
/** Smaller trees cannot be pruned that high; they are kept slim instead. */
const PRUNED_FROM = 7;
/** The outermost leaves reach beyond the measured crown radius. */
const OUTER_LEAVES = 1.15;

/**
 * A street tree is pruned up over the carriageway: no leaf lower than CLEAR_HEIGHT where the crown
 * reaches over it. `room` = metres from the trunk to the carriageway. Changes `p`.
 */
export function pruneForStreet(p: TreePlacement, variant: VariantInfo, h: number, room: number): void {
  const c = variant.camera;
  const lowest = c.leafFrom ?? c.crownFrom ?? 0;
  const reach = (c.crownRadius ?? 0) * p.scale * OUTER_LEAVES;
  if (reach * (p.spread ?? 1) <= room || lowest * p.scale >= CLEAR_HEIGHT) return;
  if (h >= PRUNED_FROM) p.stem = CLEAR_HEIGHT;
  else p.spread = Math.max(0.2, room / reach);
}
