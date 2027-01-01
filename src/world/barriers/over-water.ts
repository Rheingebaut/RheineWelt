// Railings that the map has on a bridge. They run along the edges of its deck, and the baked fences put them on the ground below: garden
// fences stood in the harbour. The deck's own railing comes with the bridge's model, so a mapped one over water goes. Pure.
import type { RoadLine, WaterShape } from '../../core/types';
import type { BarrierFile } from './plan';

type Way = Pick<RoadLine, 'line' | 'width'> & { bridge?: unknown };

/** Metres beside the mapped half width where a railing still is the deck's. */
const BESIDE = 3.5;
/** So much of a run has to lie along a bridge, and so many metres of it over water. */
const ALONG = 0.8;
const WET = 2;
const STEP = 0.5;

function onDeck(ways: readonly Way[], x: number, z: number): boolean {
  return ways.some(({ line, width }) => {
    const reach = (width || 3) / 2 + BESIDE;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, dx, dz] = [line[i]!, line[i + 1]!, line[i + 2]! - line[i]!, line[i + 3]! - line[i + 1]!];
      const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
      if (t >= 0 && t <= 1 && Math.hypot(x - ax - dx * t, z - az - dz * t) < reach) return true;
    }
    return false;
  });
}

function inWater(water: readonly WaterShape[], x: number, z: number): boolean {
  return water.some(({ rings }) => {
    let is = false;
    for (const g of rings ?? []) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) {
      if (g[i + 1]! > z !== g[j + 1]! > z && x < ((g[j]! - g[i]!) * (z - g[i + 1]!)) / (g[j + 1]! - g[i + 1]!) + g[i]!) is = !is;
    }
    return is;
  });
}

/** The fences of a tile without the railings of its bridges that would stand in the water. */
export function withoutDecks(file: BarrierFile, ways: readonly Way[], water: readonly WaterShape[]): BarrierFile {
  const decks = ways.filter((w) => w.bridge);
  if (!decks.length || !water.length) return file;
  const runs = file.runs.filter(({ line, from }) => {
    if (from !== 'map') return true;
    let [all, along, wet] = [0, 0, 0];
    for (let i = 0; i + 3 < line.length; i += 2) {
      const long = Math.hypot(line[i + 2]! - line[i]!, line[i + 3]! - line[i + 1]!);
      for (let m = STEP / 2; m < long; m += STEP) {
        const [x, z] = [line[i]! + ((line[i + 2]! - line[i]!) * m) / long, line[i + 1]! + ((line[i + 3]! - line[i + 1]!) * m) / long];
        all++;
        if (!onDeck(decks, x, z)) continue;
        along++;
        if (inWater(water, x, z)) wet++;
      }
    }
    return along < all * ALONG || wet * STEP < WET;
  });
  return runs.length === file.runs.length ? file : { ...file, runs };
}
