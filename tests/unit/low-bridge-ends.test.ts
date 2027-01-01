import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Cover, StreetCover, lowOnGround } from '../../src/world/street-cover';
import { atOnce } from '../../src/world/tiles/pace';

it('no plant grows through the end of a bridge, and the meadow under its middle keeps its grass', () => {
  const g = new THREE.BufferGeometry();
  // ten metres of roadway every step, level at 45 m; the ground falls away at x = 20
  const at = [0, 10, 20, 30, 40];
  g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap((x) => [x, 45, 0, x, 45, 8]), 3));
  g.setIndex(at.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]));
  const cover = new StreetCover();
  cover.paint('t', g, atOnce(lowOnGround(g, (x) => (x > 20 ? 38 : 44.3))), Cover.hard);
  expect([cover.at(5, 4), cover.at(18, 4), cover.at(35, 4)]).toEqual([Cover.hard, Cover.hard, Cover.none]);
});
