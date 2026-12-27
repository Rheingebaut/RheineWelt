// The drives of a tile, read and planned, for the picture of the ground (tiles/worker.ts) and for the street kit's worker.
import type { KerbLine, Manifest, RailLine, RoadLine, StreetEdges, WaterShape } from '../../core/types';
import { doorsOf } from '../dressing/gardens/doors';
import { EvenKerbs, fixedBy } from '../kerb-line';
import { planDrives, slabsOf, type Drive, type Slab } from './plan';

/** What is needed of the manifest. */
export type DrivesWorld = Pick<Manifest, 'houses' | 'roads' | 'tileSize'> & {
  /** Kerbs without their jags (kerb-line.ts): only where they are read here. */
  even?: boolean;
};

interface MapPart {
  roads: readonly RoadLine[];
  buildings: readonly { ring: number[]; fn?: string }[];
  rails?: readonly RailLine[];
  water?: readonly WaterShape[];
}
let parts: Promise<{ parts: { id: number; name: string }[] }> | null = null;

const read = async (url: string): Promise<Response> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r;
};

/** None where houses or streets are missing. */
export async function drivesOfTile(base: string, m: DrivesWorld, t: Pick<Manifest['tiles'][number], 'id' | 'x0' | 'z0'>, map: MapPart, kerbs?: readonly KerbLine[]): Promise<Drive[]> {
  if (!m.houses?.tiles.includes(t.id) || !m.roads?.tiles.includes(t.id)) return [];
  const [file, kit, edges] = await Promise.all([
    read(`${base}/${m.houses.path}/${t.id}/instances.bin`).then((r) => r.arrayBuffer()),
    (parts ??= read(`${base}/${m.houses.path}/kit/kit.json`).then((r) => r.json() as Promise<{ parts: { id: number; name: string }[] }>)),
    kerbs ? { kerbs } : read(`${base}/${m.roads.path}/${t.id}/edges.json`).then((r) => r.json() as Promise<StreetEdges>).then((e) => (m.even ? new EvenKerbs(e.kerbs, e.parking, map.buildings, { x0: t.x0, z0: t.z0, size: m.tileSize, fixed: fixedBy(map) }) : e)),
  ]);
  return planDrives({
    doors: doorsOf(file, kit.parts).filter((d) => d.garage).map((d) => ({ ...d, wide: d.wide || 2.4 })),
    buildings: map.buildings, roads: map.roads, bars: [...(map.rails ?? []), ...(map.water ?? [])],
    kerbs: edges.kerbs, x0: t.x0, z0: t.z0, size: m.tileSize,
  });
}

/** The paving of a tile's drives, metres from its corner. */
export const slabsIn = (drives: readonly Drive[], x0: number, z0: number): Slab[] => drives.flatMap(slabsOf).map((s) => ({ ...s, x: s.x - x0, z: s.z - z0 }));
