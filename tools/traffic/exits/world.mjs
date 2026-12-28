// A joined world as the rule and the places need it: the road network of the route finder, the motorways' lanes, heights, boards.
import { existsSync } from 'node:fs';
import { bytes, json } from '../../races/game.mjs';

export async function readWorld(folder, G) {
  const m = json(`${folder}/manifest.json`), size = m.tileSize;
  const far = await G.Far.read(folder, m, async (f) => ({ json: async () => json(f), arrayBuffer: async () => bytes(f) }));
  if (!far) throw new Error('the world has no far/ that fits its squares: run tools/far.mjs');
  const data = m.tiles.map((t) => ({ id: t.id, roads: far.maps.get(t.id)?.roads ?? [] }));
  const net = new G.RoadNetwork(data.flatMap((t) => t.roads), () => false);
  net.applyFacts(data.flatMap((t) => far.factsOf(t.id, t.roads)), (x, z) => far.groundAt(x, z));
  const lanesFile = `${folder}/${m.motorwayLanes ?? 'motorway-lanes.json'}`;
  const lanes = existsSync(lanesFile) ? new G.MotorwayNet(json(lanesFile)) : null;
  const squares = new Map(m.tiles.map((t) => [t.id, t])), read = new Map();
  const square = (x, z) => {
    const id = `${Math.floor(x / size)}_${Math.floor(z / size)}`;
    if (!squares.has(id)) return null;
    let t = read.get(id);
    if (!t) {
      const solid = new G.RaisedGround(0.003);
      for (const f of [`${folder}/roads/${id}/collision.bin`, `${folder}/tiles/${id}/buildings_col.bin`]) if (existsSync(f)) solid.add(G.parseBuildingCollision(bytes(f)));
      const s = squares.get(id);
      read.set(id, (t = { solid, ground: { x0: s.x0, z0: s.z0, size, samples: m.samples, heights: new Float32Array(bytes(`${folder}/tiles/${id}/height.bin`)) } }));
    }
    return t;
  };
  const world = {
    folder, net, lanes, size,
    has: (x, z) => squares.has(`${Math.floor(x / size)}_${Math.floor(z / size)}`),
    /** Heights of the ground and of every solid surface there; empty = no world. */
    surfaces(x, z) {
      const t = square(x, z);
      if (!t) return [];
      const all = [G.sampleTile(t.ground, x, z)];
      for (let y = t.solid.topAt(x, z); y !== null; y = t.solid.topAt(x, z, y - 0.02)) all.push(y);
      return all.filter((y) => y !== null);
    },
    /** Height of the road surface there, the one nearest to `want`; null = no world. */
    floorAt: (x, z, want) => world.surfaces(x, z).reduce((a, b) => (a === null || Math.abs(b - want) < Math.abs(a - want) ? b : a), null),
    groundAt: (x, z) => far.groundAt(x, z),
  };
  // the survey takes the end of an embankment under a road for a wall across it: where the surface runs on evenly there is none
  world.opened = net.segments.filter((s) => s.walled && LARGE.test(s.road.class) && !s.road.tunnel && even(world, s));
  for (const s of world.opened) s.walled = false;
  return world;
}
const LARGE = /^(motorway|trunk|primary|secondary)/;
/** Steepest step between two looks half a metre apart, how far beside the middle one looks, and between which heights over the road something is in the way. */
const STEP = 0.2, TRACK = 1, [LOW, HIGH] = [0.3, 2.5];
function even(world, s) {
  const n = Math.max(2, Math.ceil(s.len / 0.5)), [ux, uz] = [(s.bx - s.ax) / s.len, (s.bz - s.az) / s.len];
  return [-TRACK, 0, TRACK].every((o) => {
    let y = null;
    for (let k = 0; k <= n; k++) {
      const all = world.surfaces(s.ax + ((s.bx - s.ax) * k) / n - uz * o, s.az + ((s.bz - s.az) * k) / n + ux * o);
      const now = Math.max(...all.filter((v) => y === null || v < y + STEP));
      if (!(y === null ? Number.isFinite(now) : now > y - STEP) || all.some((v) => v > now + LOW && v < now + HIGH)) return false;
      y = now;
    }
    return true;
  });
}
