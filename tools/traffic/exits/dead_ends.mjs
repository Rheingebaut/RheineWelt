// Where a motorway or expressway of a joined world ends in a dead end: carriageways from which nobody gets back to a round.
//   node tools/traffic/exits/dead_ends.mjs <joined world with far/> <cache folder> [--open] [--json <file>]
// A round = a piece of the roads in which one gets from everywhere to everywhere, with 5 km of motorway in it (rule.mjs). A carriageway
// counts as open when one can drive onto it from a round; what lies behind a closure of the region's content/traffic/closed-exits.json does not
// count (`--open` = as if nothing were closed: the list of stretches that wait for a round). Ends with 1 when there is one.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gameModules, json } from '../../races/game.mjs';
import { regionDir } from '../../region.mjs';
import { flood, graphOf, passes, piecesOf } from './rule.mjs';
import { readWorld } from './world.mjs';

const FAST = /^(motorway|trunk)$/, ROUND = 5000;

/** {rounds, ends}: ends = [{road, km, from: [x, z], end: [x, z], why, ways}], the longest first. `shut(segment)` = closed. */
export function deadEnds(net, { shut = () => false, has = () => true, size = 500 } = {}) {
  // a closed piece of road is no road: a round has to be one without it
  const S = net.segments.map((s, i) => (shut(i) ? Object.create(s, { walled: { value: true } }) : s)), left = { nodes: net.nodes, segments: S };
  const g = graphOf(left), rounds = piecesOf(left, g).filter((p) => p.fast >= ROUND), homes = rounds.map((p) => p.node), back = flood(g.back, homes), open = flood(g.on, homes);
  // pieces of carriageway one can drive onto and never leave again
  const lost = [];
  S.forEach((s, i) => { if (FAST.test(s.road.class)) for (const [d, a, b] of [[0, s.a, s.b], [1, s.b, s.a]]) if (passes(s, d) && open[a] && !back[b]) lost.push({ i, a, b }); });
  const from = new Map();
  for (const l of lost) (from.get(l.a) ?? from.set(l.a, []).get(l.a)).push(l);
  const into = new Set(lost.map((l) => l.b)), seen = new Set(), ends = [];
  const walk = (first) => {
    const own = [], todo = [first];
    while (todo.length) {
      const l = todo.pop();
      if (seen.has(l)) continue;
      seen.add(l), own.push(l);
      todo.push(...(from.get(l.b) ?? []));
    }
    if (!own.length) return;
    const last = own.at(-1), p = net.nodes[first.a], q = net.nodes[last.b], r = S[first.i].road;
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => !has(q.x + i, q.z + j)) || [q.x, q.z].some((v) => Math.abs(v / size - Math.round(v / size)) < 1e-4);
    const blocked = S.some((s) => (s.a === last.b || s.b === last.b) && (s.walled || s.barred));
    ends.push({ road: r.ref ?? r.name ?? 'expressway', km: Math.round(own.reduce((k, l) => k + S[l.i].len, 0) / 10) / 100, from: [Math.round(p.x), Math.round(p.z)], end: [Math.round(q.x), Math.round(q.z)], why: blocked ? 'something across the road' : edge ? 'edge of the world' : 'stub', ways: [...new Set(own.map((l) => S[l.i].road.id))] });
  };
  for (const l of lost) if (!into.has(l.a)) walk(l);
  for (const l of lost) walk(l);
  return { rounds, ends: ends.sort((a, b) => b.km - a.km) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, cache, ...rest] = process.argv.slice(2);
  if (!cache) throw new Error('usage: node tools/traffic/exits/dead_ends.mjs <joined world> <cache folder> [--open] [--json <file>]');
  const G = await gameModules(cache, ['/src/world/roads.ts', '/src/world/far.ts', '/src/world/heightgrid.ts', '/src/world/raised.ts', '/src/traffic/motorway/net.ts', '/src/traffic/closure.ts', '/src/world/closed-exits/rules.ts']);
  const world = await readWorld(folder, G);
  const closed = new G.Closure('closed exits', rest.includes('--open') ? { ways: [] } : G.closedStreets(json(`${regionDir(process.cwd())}/content/traffic/closed-exits.json`).closed));
  const { rounds, ends } = deadEnds(world.net, { shut: (i) => closed.closes(world.net.segments[i]), has: world.has, size: world.size });
  console.log(`${rounds.length} networks to drive round in, ${rounds.map((p) => `${Math.round(p.fast / 1000)} km of motorway`).join(', ')}`);
  for (const e of ends) console.log(`${e.road}: ${e.km} km, from (${e.from}) to (${e.end}), ${e.why}`);
  console.log(`${ends.length} dead ends, ${Math.round(ends.reduce((k, e) => k + e.km, 0))} km`);
  if (rest.includes('--json')) writeFileSync(rest[rest.indexOf('--json') + 1], JSON.stringify(ends));
  process.exit(ends.length ? 1 : 0);
}
