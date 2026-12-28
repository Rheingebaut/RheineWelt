// One crowd for both feasts: they are never on the same day, and what its figures learn takes a few seconds and a large table.
import type { FigureLibrary } from '../../../people/library';
import { Crowds } from '../shared/crowd';
import { FAIR_CLOTHES, FAIR_COSTUMES } from './fair-folk';
import { OWN } from './folk';

const made = new WeakMap<FigureLibrary, Promise<Crowds>>();
export function feastCrowd(library: FigureLibrary): Promise<Crowds> {
  let c = made.get(library);
  if (!c) made.set(library, (c = Crowds.make(library, { ...OWN, costumes: { ...OWN.costumes, ...FAIR_COSTUMES }, wear: { ...OWN.wear, ...FAIR_CLOTHES } })));
  return c;
}
