// Stops and mapped driveways of a tile, told to whoever plants or fences before the streets are laid (switch `realPavements`).
import type { AreaShape, KerbLine, PointObject, RoadLine } from '../core/types';
import { driveways } from './driveways';
import { keepBands } from './drives/driven';
import { keepStands, standsOf } from './stops';

type Known = { bands: ReturnType<typeof driveways>; stands: ReturnType<typeof standsOf> };
const worked = new WeakMap<readonly KerbLine[], Known>();

export function keepWays(id: string, kerbs: readonly KerbLine[], data: { roads?: readonly RoadLine[]; areas?: readonly AreaShape[]; points?: readonly PointObject[] } | null | undefined): void {
  let w = worked.get(kerbs);
  if (!w) worked.set(kerbs, (w = { bands: driveways(kerbs, data?.roads ?? []), stands: standsOf(kerbs, data?.areas ?? [], data?.points ?? []) }));
  keepBands(id, w.bands);
  keepStands(id, w.stands, w.bands);
}
