// The places of the free-roam game for the website's map, from the same lists the game settles them by. The game moves
// some a few metres to a free kerb; what stands only while playing (jobs, camps, plates found, events) is not here.
import { DEALERS, GARAGE, TUNER } from '../../src/game/street/catalogue';
import { RACES } from '../../src/game/street/races/defs';
import { TYPE_NAMES } from '../../src/game/street/races/rules';
import { Lane } from '../../src/game/street/stunts/lane';
import { PLACES as JUMPS } from '../../src/game/street/stunts/places';
import type { MapMark } from '../../src/ui/map/data';
import { SYMBOLS, type SymbolKind } from '../../src/ui/map/symbols';
import { standMarks } from '../../src/vehicles/air/stands';
import { amphibianMarks } from '../../src/vehicles/amphibian/places';

export function gamePlaces(): MapMark[] {
  return [
    { id: GARAGE.id, kind: 'garage', x: GARAGE.x, z: GARAGE.z, label: GARAGE.name },
    ...DEALERS.map((d): MapMark => ({ id: d.id, kind: 'dealer', x: d.x, z: d.z, label: d.name })),
    { id: TUNER.id, kind: 'tuner', x: TUNER.spots[0]![0], z: TUNER.spots[0]![1], label: TUNER.name },
    ...RACES.map((r): MapMark => ({ id: r.id, kind: r.type in SYMBOLS ? (r.type as SymbolKind) : 'race', x: r.via[0]![0], z: r.via[0]![1], label: `${TYPE_NAMES[r.type]}: ${r.name}`, ...(r.star && { star: true }) })),
    ...[...standMarks(), ...amphibianMarks()].map(({ name, ...m }): MapMark => ({ ...m, label: name })),
    ...JUMPS.map((p): MapMark => ({ id: `sprung-${p.id}`, kind: 'jump', ...Lane.start(p), label: `Sprung: ${p.name}` })),
  ];
}
