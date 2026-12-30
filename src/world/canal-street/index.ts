// A street with a canal down its middle (switch `canalStreet`, docs/dev/canal-street.md): banks and bridges. What it changes in
// the world's files is in tile.ts and ground.ts. A few meshes with the boulevard's material.
import type * as THREE from 'three';
import type { Physics } from '../../player/physics';
import { looks } from '../boulevard/look';
import { NearParts, type NearPart } from '../near-parts';
import type { World } from '../world';
import { buildBanks } from './banks';
import { buildFootbridge, buildRoadBridge } from './bridges';
import { edge, FOOT, ROAD, STREET, type XZ } from './plan';

export class CanalStreet extends NearParts {
  constructor(scene: THREE.Scene, world: World, physics: Physics) {
    const ground = (x: number, z: number): number => world.stream?.roughAt(x, z) ?? world.standAt(x, z, STREET.ground + 24) ?? STREET.ground;
    const water = (z: number): XZ => [(edge('east', z) + edge('west', z)) / 2, z];
    const banks = STREET.stretches.slice(1).map((z1, i): NearPart => {
      const z0 = STREET.stretches[i]!;
      return { name: `bank ${i + 1}`, at: water((z0 + z1) / 2), needs: [water(z0 + 2), water(z1 - 2)], build: (f) => buildBanks(f, z0, z1, ground) };
    });
    super('canal street', scene, world, physics, looks(world.night).still, [
      ...banks,
      { name: 'footbridge', at: FOOT.middle, needs: [FOOT.middle], build: buildFootbridge },
      { name: 'road bridge', at: ROAD.middle, needs: [ROAD.middle], build: buildRoadBridge },
    ]);
  }
}
