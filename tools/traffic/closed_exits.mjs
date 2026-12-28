// Which exits and entries of the motorways lead nowhere, and where the works closures stand that shut them.
//   node tools/traffic/closed_exits.mjs <joined world with far/> <cache folder> [--boards <file>] [--check]
// Run it again after every change of the motorways or of the world's edge. Writes the region's content/traffic/closed-exits.json (what the
// game draws and closes, src/world/closed-exits/) and docs/closed-exits.md (every exit, open or closed). `--check` writes nothing and ends
// with 1 when the file does not fit the world. For the crosses on the exits' boards:
//   uv run tools/traffic/exits/boards.py <joined world> <cache folder>, then this command again with --boards <cache folder>/boards.json
// Without `--boards` the crosses of the last run stay where they were.
// The rule is in exits/rule.mjs, the places in exits/place.mjs.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gameModules, json } from '../races/game.mjs';
import { regionDir } from '../region.mjs';
import { closures } from './exits/closures.mjs';
import { listing } from './exits/listing.mjs';
import { readWorld } from './exits/world.mjs';

const [folder, cache, ...rest] = process.argv.slice(2);
if (!cache) throw new Error('usage: node tools/traffic/closed_exits.mjs <joined world> <cache folder> [--boards <file>] [--check]');
const boardsFile = rest.includes('--boards') ? rest[rest.indexOf('--boards') + 1] : null;
const region = regionDir(process.cwd()), OUT = `${region}/content/traffic/closed-exits.json`;
const G = await gameModules(cache, ['/src/world/roads.ts', '/src/world/far.ts', '/src/world/heightgrid.ts', '/src/world/raised.ts', '/src/traffic/motorway/net.ts']);
const world = await readWorld(folder, G);
if (world.opened.length) console.log(`no wall there, though the survey of the world says so: ${[...new Set(world.opened.map((s) => `${s.road.id} (${Math.round(s.ax)}, ${Math.round(s.az)})`))].join(', ')}`);
const found = closures(world, region, { boards: boardsFile ? json(boardsFile) : existsSync(OUT) ? Object.fromEntries(json(OUT).closed.map((c) => [c.id, c.boards])) : null });
const file = { credit: '© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)', closed: found.closed };
const text = `${JSON.stringify(file).replace(/\{"id"/g, '\n{"id"')}\n`;
const n = (kind, state) => found.all.filter((s) => s.kind === kind && s.state === state).length;
for (const kind of ['exit', 'entry', 'carriageway']) console.log(`${kind}: ${n(kind, 'open')} open, ${n(kind, 'closed')} closed, ${n(kind, 'spared')} spared, ${n(kind, 'no room')} without room`);
for (const c of found.closed) if (c.kind === 'exit' && !c.boards.length && !c.notice) console.log(`  not announced, no place for a sign: ${c.id}`);
for (const s of found.all) if (s.state === 'spared' || s.state === 'no room') console.log(`  ${s.state}: ${s.kind} ${s.road} at (${s.x}, ${s.z}): ${s.why}`);
if (rest.includes('--check')) {
  const old = existsSync(OUT) ? new Set(json(OUT).closed.map((c) => c.id)) : new Set(), now = new Set(found.closed.map((c) => c.id));
  const wrong = [...[...now].filter((i) => !old.has(i)).map((i) => `leads nowhere and is not closed: ${i}`), ...[...old].filter((i) => !now.has(i)).map((i) => `closed without need: ${i}`)];
  console.log(wrong.join('\n') || 'the list fits this world');
  process.exit(wrong.length ? 1 : 0);
}
writeFileSync(`${cache}/approaches.json`, JSON.stringify(found.approaches)); // for boards.py
writeFileSync(OUT, text);
writeFileSync(`${region}/docs/closed-exits.md`, listing(found));
console.log(`${found.closed.length} closures, ${Math.round(text.length / 1000)} kB, ${found.closed.reduce((k, c) => k + c.beacons.length, 0)} beacons, ${found.closed.reduce((k, c) => k + c.boards.length, 0)} crossed boards, ${found.closed.filter((c) => c.notice).length} signs`);
