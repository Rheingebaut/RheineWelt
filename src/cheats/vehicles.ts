// How a vehicle is asked for: its word to type and the three buttons with L1 + R1 held. The vehicles
// themselves are in ONE list, src/vehicles/kinds.ts; a kind without an entry here is in the menu only.
import type { PadButton } from '../core/controller';
import { isOn } from '../core/switches';
import { frameOf } from '../player/car';
import { KINDS, type VehicleKind } from '../vehicles/kinds';
import { REAR } from '../vehicles/truck';
import type { Room } from './spots';

export type PadCombo = readonly [PadButton, PadButton, PadButton];

export const VEHICLE_CODES: Record<string, { word: string; pad: PadCombo }> = {
  estate: { word: 'schulausflug', pad: ['left', 'left', 'square'] },
  ...(isOn('camperTent') && { estate_camper: { word: 'dachterrasse', pad: ['down', 'up', 'triangle'] as const } }),
  hatch: { word: 'flohsack', pad: ['left', 'right', 'square'] },
  sport: { word: 'haifisch', pad: ['right', 'right', 'square'] },
  offroad: { word: 'waldfuchs', pad: ['left', 'up', 'square'] },
  suv_turbo: { word: 'wuchtbrumme', pad: ['left', 'down', 'square'] },
  gt_track: { word: 'flitzebogen', pad: ['right', 'left', 'square'] },
  saloon_80s: { word: 'quertreiber', pad: ['right', 'down', 'square'] },
  saloon_diesel: { word: 'kilometerfresser', pad: ['down', 'left', 'square'] },
  mini_retro: { word: 'zwergenaufstand', pad: ['up', 'left', 'square'] },
  hatch_turbo: { word: 'honigwabe', pad: ['up', 'right', 'square'] },
  roadster: { word: 'offenherzig', pad: ['up', 'up', 'square'] },
  rally_awd: { word: 'schotterpiste', pad: ['right', 'up', 'square'] },
  coupe_v6: { word: 'langnase', pad: ['down', 'right', 'square'] },
  muscle_v8: { word: 'wildwest', pad: ['left', 'left', 'triangle'] },
  coupe_six: { word: 'kurvenkratzer', pad: ['left', 'right', 'triangle'] },
  coupe_biturbo: { word: 'doppellader', pad: ['right', 'left', 'triangle'] },
  saloon_v8: { word: 'chefetage', pad: ['left', 'up', 'triangle'] },
  wedge_v10: { word: 'flunder', pad: ['right', 'up', 'triangle'] },
  hatch_2000: { word: 'schlipstraeger', pad: ['down', 'left', 'triangle'] },
  saloon_1997: { word: 'dienstwagen', pad: ['down', 'right', 'triangle'] },
  hatch_small: { word: 'fahranfaenger', pad: ['up', 'up', 'circle'] },
  hatch_gti: { word: 'kurvenkarussell', pad: ['right', 'right', 'circle'] },
  saloon_90s: { word: 'linkespur', pad: ['right', 'down', 'circle'] },
  estate_w8: { word: 'wolfimpelz', pad: ['right', 'left', 'circle'] },
  coupe_70s: { word: 'fuchsschwanz', pad: ['up', 'left', 'circle'] },
  sport_italian: { word: 'dolcevita', pad: ['right', 'right', 'cross'] },
  gullwing: { word: 'fluegeltuer', pad: ['up', 'down', 'cross'] },
  small_sixties: { word: 'kugelblitz', pad: ['down', 'left', 'circle'] },
  patrol_70s: { word: 'sheriffstern', pad: ['right', 'down', 'cross'] },
  proto_silver: { word: 'silberpfeil', pad: ['up', 'left', 'triangle'] },
  flat_twelve: { word: 'kurzheck', pad: ['up', 'down', 'triangle'] },
  gt_sixties: { word: 'flachmann', pad: ['down', 'down', 'triangle'] },
  proto_hybrid_v4: { word: 'zukunftsmusik', pad: ['left', 'left', 'cross'] },
  proto_hybrid_v6: { word: 'donnerwetter', pad: ['left', 'right', 'cross'] },
  proto_hybrid_v8: { word: 'akkuladung', pad: ['left', 'down', 'cross'] },
  bicycle: { word: 'klapprad', pad: ['down', 'left', 'cross'] },
  bmx: { word: 'hopsassa', pad: ['down', 'right', 'cross'] },
  moped: { word: 'fuffziger', pad: ['up', 'left', 'cross'] },
  moped_tuned: { word: 'aufgebohrt', pad: ['up', 'right', 'cross'] },
  motorbike: { word: 'donnerkeil', pad: ['right', 'left', 'cross'] },
  van: { word: 'sackkarre', pad: ['left', 'left', 'circle'] },
  lorry: { word: 'schwertransport', pad: ['left', 'right', 'circle'] },
  tipper: { word: 'kieslaster', pad: ['left', 'up', 'circle'] },
  bus: { word: 'ziehharmonika', pad: ['left', 'down', 'circle'] },
  rowboat: { word: 'kahnpartie', pad: ['down', 'down', 'cross'] },
  motorboat: { word: 'aussenborder', pad: ['down', 'down', 'square'] },
  helicopter: { word: 'luftikus', pad: ['up', 'up', 'cross'] },
  plane: { word: 'doppeldecker', pad: ['up', 'down', 'circle'] },
  jet: { word: 'kondensstreifen', pad: ['down', 'up', 'circle'] },
};

export const vehicleKinds = (): VehicleKind[] => [...KINDS.values()];

/** Metres from the skids' middle to the tip of the rotor, or of a plane's wing. */
const ROTOR = 5.2;
/** The jet's from its middle to the tip of its nose or the end of its nozzle. */
const NOSE = 7.5;

/** The free space a vehicle of this kind needs. */
export function roomOf(k: VehicleKind): Room {
  if (k.group === 'air') return { x: ROTOR, z: k.id === 'jet' ? NOSE : ROTOR, top: k.height };
  const { half } = frameOf(k.profile);
  return { x: half.x, z: half.z, top: k.height, ...(k.id === 'bus' && { behind: REAR.hitch - REAR.joint + REAR.centre.z + REAR.half.z - half.z }) };
}
