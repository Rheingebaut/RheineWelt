// The mast of the overhead line as a model of the street kit: numbers for placing, physics and drawing. No three.js, the worker reads it.
import type { KitModel, StreetCatalogue } from '../dressing/catalogue';

export const MAST = 'tram-mast';
/** The same with the head of the tall street lamp. */
export const LAMP_MAST = 'tram-mast-lamp';
/** A mast belongs to the tile of its track, wherever its foot is. */
export const isMast = (model: string): boolean => model === MAST || model === LAMP_MAST;
export const MAST_HIGH = 8;
export const MAST_RADIUS = 0.115;

const TALL_LAMP = 'lamp-led-street';
/** What a car does to a mast is what it does to the tall street lamp, whose place some of them take; the numbers are those of the kit's own lamp. */
const givesWay = (lamp: KitModel | undefined): Pick<KitModel, 'knock' | 'breakSpeed' | 'mass'> => ({ knock: lamp?.knock ?? 'breaks', breakSpeed: lamp?.breakSpeed ?? 14, mass: lamp?.mass ?? 160 });

const mast = (lamp: KitModel | undefined, tall: KitModel | undefined): KitModel => ({
  size: lamp ? [lamp.size[0], Math.max(lamp.size[1], MAST_HIGH), lamp.size[2]] : [2 * MAST_RADIUS, MAST_HIGH, 2 * MAST_RADIUS],
  min: lamp ? lamp.min : [-MAST_RADIUS, 0, -MAST_RADIUS],
  collision: { shape: 'cylinder', radius: MAST_RADIUS, height: MAST_HIGH },
  // the wires stay in the air when it falls: they are a picture without a body
  ...givesWay(tall),
  near: 38,
  far: 320,
  tall: true,
  ...(lamp?.light ? { light: lamp.light } : {}),
  // with a lamp its arm and head come on top (look.ts)
  tris: { near: 84, far: 15 },
});

export const withTramMasts = (kit: StreetCatalogue, on: boolean): StreetCatalogue =>
  on ? { ...kit, models: { ...kit.models, [MAST]: mast(undefined, kit.models[TALL_LAMP]), [LAMP_MAST]: mast(kit.models[TALL_LAMP], kit.models[TALL_LAMP]) } } : kit;
