// Car bodies drawn for this game (switch `ownBodies`), in the place of files of the vehicle pack. The car keeps its name in the
// loader (`vehicles/<id>.near.glb`), so the wheels, the cabin and the driving values made for it stay; only the file is another.
// Shapes: tools/assets/vehicles/cars/. docs/dev/car-bodies.md
import { isOn } from '../../core/switches';

export const OWN: ReadonlySet<string> = new Set(['car_player']);

/** The file to fetch for this one of the pack; the same when there is no body of our own, or it is switched off. */
export function ownFile(path: string): string {
  const id = /^vehicles\/(\w+)\.near\.glb$/.exec(path)?.[1];
  return id && OWN.has(id) && isOn('ownBodies') ? `vehicles/own/${id}.glb` : path;
}
