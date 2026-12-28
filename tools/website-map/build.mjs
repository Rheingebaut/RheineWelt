// Writes the interactive map of the website from the baked world and the game's own map code:
//
//   pnpm website:map                       needs the whole city: pnpm world:get --full
//   pnpm website:map --world <folder>      another baked world (a folder with manifest.json and tiles/)
//   pnpm website:map --out <folder>        another place than docs/website-concept/karte
//   pnpm website:map --page                only the program, after a change of symbols or colours; needs no world
//
// karte.js = the program (the game's painter, symbols and colours), karte-daten.js = the map. Both are plain
// scripts, so that the page also works when it is opened as a file. The same input gives the same bytes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { deflateRawSync } from 'node:zlib';
import { build, createServer } from 'vite';
import { REGION, alias, regionDir } from '../region.mjs';

const root = resolve(import.meta.dirname, '../..');
const { values: o } = parseArgs({ options: { world: { type: 'string' }, out: { type: 'string' }, page: { type: 'boolean' } } });
const world = resolve(o.world ?? join(root, 'worlds', REGION, 'world-full'));
const out = resolve(o.out ?? join(root, 'docs/website-concept/karte'));
/** All files together. */
const MOST = 3_000_000;

if (!o.page && !existsSync(join(world, 'manifest.json'))) {
  console.error(`No baked world in ${world}. Fetch the whole city first: pnpm world:get --full`);
  process.exit(1);
}
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const base = { root, configFile: false, publicDir: false, logLevel: 'warn', resolve: { alias: alias(root) } };

mkdirSync(out, { recursive: true });
const files = {};

if (!o.page) {
  const manifest = json(join(world, 'manifest.json'));
  const tiles = manifest.tiles.filter((t) => 'data.json' in t.files).map((t) => json(join(world, 'tiles', t.id, 'data.json')));
  const server = await createServer({ ...base, appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  let made;
  try {
    const { collect } = await server.ssrLoadModule('/tools/website-map/collect.ts');
    const { gamePlaces } = await server.ssrLoadModule('/tools/website-map/places.ts');
    made = collect(manifest, tiles, json(join(regionDir(root), 'content/districts.json')), gamePlaces());
  } finally {
    await server.close();
  }
  const packed = (bytes) => deflateRawSync(bytes, { level: 9 }).toString('base64');
  files['karte-daten.js'] = `window.KARTE_DATEN=${JSON.stringify({ head: made.head, far: packed(made.far), body: packed(made.body) })};\n`;
  const { data, head } = made;
  console.log(`${tiles.length} tiles, ${data.streets.length} streets, ${data.areas.length} areas, ${data.water.length} waters, ${data.blocks.length} houses, ${head.marks.reduce((n, m) => n + m.at.length / 3, 0)} symbols`);
}

const face = readFileSync(join(root, 'public/fonts/barlow-semi-condensed-latin-600-normal.woff2')).toString('base64');
const result = await build({
  ...base,
  define: { __FACE__: JSON.stringify(`data:font/woff2;base64,${face}`) },
  worker: { format: 'iife' },
  build: { write: false, target: 'es2022', lib: { entry: join(root, 'tools/website-map/page.ts'), name: 'Karte', formats: ['iife'], fileName: () => 'karte.js' } },
});
const chunks = [result].flat().flatMap((r) => r.output);
if (chunks.length !== 1) throw new Error(`the program is more than one file: ${chunks.map((c) => c.fileName).join(', ')}`);
files['karte.js'] = chunks[0].code;

let sum = 0;
for (const [name, text] of Object.entries(files)) {
  writeFileSync(join(out, name), text);
  sum += Buffer.byteLength(text);
  console.log(`${name}: ${(Buffer.byteLength(text) / 1e6).toFixed(2)} MB`);
}
if (sum > MOST) {
  console.error(`Together ${(sum / 1e6).toFixed(2)} MB, more than ${MOST / 1e6}: raise \`off\` or \`least\` in tools/website-map/collect.ts`);
  process.exitCode = 1;
}
