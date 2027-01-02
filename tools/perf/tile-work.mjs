// Processor time of what the workers plan for one tile (mended streets, garage drives, tidy ground), outside the browser.
//   node tools/perf/tile-work.mjs -13_-17 0_-1       ids of tiles of public/world-full
// Bundled first, as in the game. Under load the time rises too (slower cores): say the load with it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { build } from 'vite';
import { alias } from '../region.mjs';
import { ROOT } from './lib.mjs';

const OUT = join(ROOT, 'dist/tile-work');
const WORLD = join(ROOT, 'public/world-full');
mkdirSync(OUT, { recursive: true });
const entry = join(OUT, 'entry.ts');
writeFileSync(entry, `export { mended } from '${ROOT}/src/world/mend';\nexport { groundPlan } from '${ROOT}/src/world/ground-picture';\nexport { drivesOfTile, placesRound, slabsIn } from '${ROOT}/src/world/drives/tile';\n`);
await build({ root: ROOT, configFile: false, publicDir: false, logLevel: 'error', resolve: { alias: alias(ROOT) }, build: { ssr: entry, outDir: join(OUT, 'js'), emptyOutDir: true, minify: false } });
const { mended, groundPlan, drivesOfTile, placesRound, slabsIn } = await import(pathToFileURL(join(OUT, 'js/entry.js')).href);

const web = globalThis.fetch;
globalThis.fetch = async (u) => {
  const p = String(u);
  if (!p.startsWith(WORLD)) return web(u);
  try {
    return new Response(readFileSync(p));
  } catch {
    return new Response('', { status: 404 });
  }
};

/** An 8-bit grey PNG of 1024 x 1024 points. */
function grey(file) {
  const b = readFileSync(file);
  const parts = [];
  for (let o = 8; o < b.length; ) {
    const n = b.readUInt32BE(o);
    if (b.toString('latin1', o + 4, o + 8) === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + n));
    o += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const N = 1024;
  const out = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) {
    const type = raw[y * (N + 1)];
    for (let x = 0; x < N; x++) {
      const [a, u, c] = [x ? out[y * N + x - 1] : 0, y ? out[(y - 1) * N + x] : 0, x && y ? out[(y - 1) * N + x - 1] : 0];
      const q = a + u - c;
      const [pa, pu, pc] = [Math.abs(q - a), Math.abs(q - u), Math.abs(q - c)];
      const add = type === 1 ? a : type === 2 ? u : type === 3 ? (a + u) >> 1 : type === 4 ? (pa <= pu && pa <= pc ? a : pu <= pc ? u : c) : 0;
      out[y * N + x] = (raw[y * (N + 1) + 1 + x] + add) & 255;
    }
  }
  return out;
}

const json = (p) => JSON.parse(readFileSync(p));
const cpu = () => (process.cpuUsage().user + process.cpuUsage().system) / 1000;
const m = json(join(WORLD, 'manifest.json'));
const sums = {};
let n = 0;
for (const id of process.argv.slice(2)) {
  const t = m.tiles.find((k) => k.id === id);
  if (!t) {
    console.log(id, 'is not in the world');
    continue;
  }
  const row = {};
  const step = async (name, f) => {
    const from = cpu();
    const r = await f();
    row[name] = Math.round(cpu() - from);
    return r;
  };
  const d = json(`${WORLD}/tiles/${id}/data.json`);
  const map = { roads: d.roads ?? [], areas: d.areas ?? [], buildings: d.buildings ?? [], pois: d.pois };
  const at = { x0: t.x0, z0: t.z0 };
  let streets = null;
  if (m.roads.tiles.includes(id)) {
    const dir = `${WORLD}/${m.roads.path}/${id}`;
    const f = readFileSync(`${dir}/roads.glb`);
    const { kerbs } = json(`${dir}/edges.json`);
    streets = await step('mended', () => mended({ file: f.buffer.slice(f.byteOffset, f.byteOffset + f.length), hide: new Uint8Array(readFileSync(`${dir}/terrain_hide.bin`)) }, kerbs, map.buildings, { ...at, size: 500 }, map));
  }
  const round = placesRound(m.tiles, t, 500).map((o) => ({ id: o.id, x0: o.x0, z0: o.z0 }));
  const drives = await step('drives', () => drivesOfTile(WORLD, { houses: m.houses, roads: m.roads, tileSize: 500, tiles: round, even: true }, { id, ...at }));
  const classes = grey(`${WORLD}/tiles/${id}/surface.png`);
  await step('ground', () => groundPlan(classes, 1024, 500 / 1024, slabsIn(drives, t.x0, t.z0), true, { ...at, streets: streets?.file ?? null, ...map }));
  row.all = Object.values(row).reduce((a, b) => a + b, 0);
  for (const [k, v] of Object.entries(row)) sums[k] = (sums[k] ?? 0) + v;
  n++;
  console.log(id, JSON.stringify(row), 'load', Math.round(os.loadavg()[0]));
}
console.log('mean', JSON.stringify(Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, Math.round(v / n)]))), 'milliseconds of processor time,', n, 'tiles');
process.exit(0);
