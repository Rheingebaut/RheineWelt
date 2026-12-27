// Shelters of bus and tram stops and the green litter bin on a post, modelled with Blender (tools/assets/props/shelters.py); switch
// `mouldedShelters`. The length on record chooses two, three or four fields of glass (shelter-fit.ts), so that seats and posts keep their size.
// Posters hang in the case at the right end (posters/place.ts); the tube under the roof shines at night with the lamps.
import type * as THREE from 'three';
import { mouldedShapes } from './moulded';
import { FIELDS } from './shelter-fit';
import type { LayerModel } from './layer';

/** Metres up to which each level is drawn; the bin's end sooner. */
const REACH = [['near', 20], ['mid', 60], ['far', 230]] as const;
const BIN_REACH = [['near', 12], ['mid', 35], ['far', 90]] as const;
/** `lamp` and `pane` are the street kit's materials (its lights know the night, its clear glass shows by day); the others those of the parked cars. Null when the file is missing. */
export async function shelterModels(opaque: THREE.Material, glass: THREE.Material, pane: THREE.Material, lamp: THREE.Material): Promise<Map<string, LayerModel> | null> {
  const shapes = await mouldedShapes('shelters.glb');
  if (!shapes) return null;
  const stuffs = [['opaque', opaque], ['glass', glass], ['pane', pane], ['lamp', lamp]] as const;
  return new Map([...FIELDS, 'bin'].map((look) => {
    const levels = (look === 'bin' ? BIN_REACH : REACH).map(([level, to]) => ({
      parts: stuffs.flatMap(([stuff, material]) => {
        const geometry = shapes.get(`${look}.${level}.${stuff}`);
        return geometry ? [{ geometry, material }] : [];
      }),
      to, shadow: 'both' as const,
    }));
    return [look, { levels, caster: shapes.get(`${look}.far.opaque`)!, radius: look === 'bin' ? 1.2 : 4 }];
  }));
}
