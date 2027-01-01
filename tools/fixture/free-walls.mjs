// Cuts the squares for tests/unit/free-walls-tiles.test.ts out of a baked world: node tools/fixture/free-walls.mjs <world folder>
// Of each square and its neighbours: the survey's walls and every building within 20 m of a wall of the square.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SQUARES = ['-12_-15', '-13_-17', '-13_-18', '0_-2']; // a main street, two of the old town, the palace of Benrath
const WALL = '51009_1700';
const REACH = 20;
const SIZE = 500;
const world = process.argv[2];
if (!world) throw new Error('which world folder?');
const out = new URL('../../tests/fixtures/free-walls/', import.meta.url);

const read = (id) => {
  const file = join(world, 'tiles', id, 'data.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
};
const boxOf = (r) => {
  const [xs, zs] = [r.filter((_, i) => !(i % 2)), r.filter((_, i) => i % 2)];
  return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
};

const tiles = {};
for (const id of SQUARES) {
  const [ix, iz] = id.split('_').map(Number);
  const data = read(id);
  const walls = data.buildings.filter((b) => b.fn === WALL).map((b) => boxOf(b.ring));
  const beside = (b) => {
    const q = boxOf(b.ring);
    return walls.some((w) => q[0] < w[1] + REACH && q[1] > w[0] - REACH && q[2] < w[3] + REACH && q[3] > w[2] - REACH);
  };
  const buildings = [];
  for (let z = iz - 1; z <= iz + 1; z++) for (let x = ix - 1; x <= ix + 1; x++) {
    const own = x === ix && z === iz;
    for (const b of (own ? data : read(`${x}_${z}`))?.buildings ?? []) {
      if (b.fn !== WALL && !beside(b)) continue;
      const { fn, h, ring, wall, wallFrom, source } = b;
      buildings.push(own ? { own, id: b.id, fn, h, ring, wall, wallFrom, source } : { id: b.id, fn, h, ring }); // neighbours as far/ has them
    }
  }
  tiles[id] = { x0: ix * SIZE, z0: iz * SIZE, basins: (data.areas ?? []).filter((a) => a.kind === 'fountain').map((a) => a.rings[0]), buildings };
}
mkdirSync(out, { recursive: true });
writeFileSync(new URL('tiles.json', out), JSON.stringify({ about: 'Made by tools/fixture/free-walls.mjs; sources and licences in CREDITS.md.', tiles }));
