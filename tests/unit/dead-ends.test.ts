// No open motorway or expressway may end in a dead end: from every carriageway one gets back into a round (tools/traffic/exits/dead_ends.mjs). The
// rule on made roads, and the world of the region with its closures (WORLD=/folder of a joined world, or public/world-full).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import data from '@region/content/traffic/closed-exits.json';
import type { RoadLine } from '../../src/core/types';
import { Closure } from '../../src/traffic/closure';
import { MotorwayNet } from '../../src/traffic/motorway/net';
import { closedStreets, type ClosedExit } from '../../src/world/closed-exits/rules';
import * as far from '../../src/world/far';
import * as heightgrid from '../../src/world/heightgrid';
import { RaisedGround } from '../../src/world/raised';
import { RoadNetwork } from '../../src/world/roads';
// @ts-expect-error a tool without types
import { deadEnds } from '../../tools/traffic/exits/dead_ends.mjs';
// @ts-expect-error a tool without types
import { readWorld } from '../../tools/traffic/exits/world.mjs';

interface End { road: string; km: number; from: [number, number]; end: [number, number]; why: string }
const road = (id: string, line: number[], cls = 'motorway'): RoadLine => ({ id, ref: id, class: cls, width: 8, line, oneway: true }) as RoadLine;
const ROUND = [road('there', [0, 0, 3000, 0]), road('turn', [3000, 0, 3000, -40]), road('back', [3000, -40, 0, -40]), road('turn2', [0, -40, 0, 0])];
const names = (roads: RoadLine[], shut?: (net: RoadNetwork) => (i: number) => boolean): string[] => {
  const net = new RoadNetwork(roads);
  return (deadEnds(net, { shut: shut?.(net) }).ends as End[]).map((e) => e.road);
};

describe('dead ends', () => {
  it('a closed round has none, a carriageway that leaves it and stops is one, also behind another road', () => {
    expect(names(ROUND)).toEqual([]);
    expect(names([...ROUND, road('stub', [3000, 0, 5000, 0])])).toEqual(['stub']);
    expect(names([...ROUND, road('slip', [3000, 0, 3300, 50], 'motorway_link'), road('beyond', [3300, 50, 6000, 50])])).toEqual(['beyond']);
  });

  it('what lies behind a closure does not count, nor what nobody gets to', () => {
    expect(names([...ROUND, road('stub', [3000, 0, 5000, 0])], (net) => (i) => net.segments[i]!.road.id === 'stub')).toEqual([]);
    expect(names([...ROUND, road('coming in', [-3000, 0, 0, 0])])).toEqual([]);
  });
});

const DIR = [process.env.WORLD ?? '', join(import.meta.dirname, '../../public/world-full')].find((d) => d.startsWith('/') && existsSync(join(d, 'far/facts.json')) && existsSync(join(d, 'motorway-lanes.json'))) ?? '';

it.skipIf(!DIR)('no open motorway of the region ends in a dead end (else: another round, or tools/traffic/closed_exits.mjs again)', async () => {
  const world = await readWorld(DIR, { ...far, ...heightgrid, RaisedGround, RoadNetwork, MotorwayNet });
  const closed = new Closure('closed exits', closedStreets(data.closed as unknown as ClosedExit[]));
  const { ends, rounds } = deadEnds(world.net, { shut: (i: number) => closed.closes(world.net.segments[i]), has: world.has, size: world.size });
  expect(rounds.length).toBeGreaterThan(0);
  expect((ends as End[]).map((e) => `${e.road}: ${e.km} km from (${e.from}) to (${e.end}), ${e.why}`)).toEqual([]);
}, 120_000);
