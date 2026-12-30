// A shopping arcade built from a description (switch `arcadeHouse`, docs/dev/arcade-house.md): fronts, glass tower, way through.
import type * as THREE from 'three';
import type { Physics } from '../../player/physics';
import { looks, word } from '../boulevard/look';
import { allWords } from '../boulevard/make'; // first: the avenue's words have their places in the picture of letters
import { NearParts } from '../near-parts';
import type { World } from '../world';
import { buildArcade } from './build';
import { FRONTS, HOUSE, houseName } from './plan';

allWords();
word(houseName().toUpperCase());

export class ArcadeHouse extends NearParts {
  constructor(scene: THREE.Scene, world: World, physics: Physics) {
    const needs = [HOUSE.way.line[0], ...FRONTS.map(({ a, b }) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const)];
    super('arcade house', scene, world, physics, looks(world.night).still, [{ name: 'house', at: HOUSE.tower, needs, build: buildArcade }]);
  }
}
