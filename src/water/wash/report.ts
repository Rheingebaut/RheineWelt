// Where hulls in the water lie in this picture: the vehicle's view says it when it has been placed, src/water/wash/index.ts
// draws the white water for it and clears the list.
import type { UnderWay } from '../../vendor/ruhrside/water/white-water';

/** `entered`: it drove in with so many m/s just now, else 0. `swims`: 0 = still on its wheels … 1. */
export type Lying = UnderWay & { entered: number; swims: number };

export const afloat = { wanted: false, now: new Map<object, Lying>() };
