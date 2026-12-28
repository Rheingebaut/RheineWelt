// A walker goes every route of the ways into the stations, from the street to the platform; what stops them is told.
import { existsSync, readFileSync } from 'node:fs';
import { Physics } from '../../src/player/physics';
import { Walker } from '../../src/player/walker';
import { HeightField, parseBuildingCollision, type HeightTile } from '../../src/world/heightgrid';
import { cutOutlines } from '../../src/world/dressing/plan';
import { cutTriangles } from '../../src/world/openings';
import { RaisedGround } from '../../src/world/raised';
import { solids, STATIONS } from '../../src/world/stations/plan';
import { openings, solidWay, WAYS, type Way } from '../../src/world/stations/ways';

export const WORLD = 'public/world-full';

export function walkWays(ways: readonly Way[] = WAYS): string[] {
  const open = openings();
  const trouble: string[] = [];
  for (const w of ways) {
    const p = new Physics();
    const field = new HeightField();
    const raised = new RaisedGround();
    const read = (f: string): ArrayBuffer | null => {
      if (!existsSync(`${WORLD}/${f}`)) return null;
      const b = readFileSync(`${WORLD}/${f}`);
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    };
    const seen = new Set<string>();
    for (const { line } of w.routes) for (let i = 0; i < line.length; i += 2) for (const [ox, oz] of [[-40, -40], [40, -40], [-40, 40], [40, 40]] as const) {
      const [ix, iz] = [Math.floor((line[i]! + ox) / 500), Math.floor((line[i + 1]! + oz) / 500)];
      const id = `${ix}_${iz}`;
      const heights = seen.has(id) ? null : read(`tiles/${id}/height.bin`);
      seen.add(id);
      if (!heights) continue;
      const t: HeightTile = { x0: ix * 500, z0: iz * 500, size: 500, samples: 251, heights: new Float32Array(heights) };
      field.add(t);
      const holes = open.of(t.x0, t.z0, 500);
      const walls = read(`tiles/${id}/buildings_col.bin`);
      const street = read(`roads/${id}/collision.bin`);
      const road = street && cutTriangles(parseBuildingCollision(street), holes);
      const whole = walls && parseBuildingCollision(walls);
      const house = whole && open.clearWalls({ vertices: whole.vertices, indices: cutOutlines(whole.vertices, whole.indices, open.goneOf(t.x0, t.z0, 500)) }, t.x0, t.z0, 500);
      if (road) raised.add(road, id);
      p.addTile({ id, ...t, buildingVertices: house?.vertices ?? null, buildingIndices: house ? Uint32Array.from(house.indices) : null, openings: holes, ...(road && { streetVertices: road.vertices, streetIndices: Uint32Array.from(road.indices) }) });
    }
    const add = (id: string, s: { ground: { vertices: Float32Array; indices: Uint32Array }; walls: { vertices: Float32Array; indices: Uint32Array }; boxes: Parameters<Physics['addObjects']>[2]; posts?: Parameters<Physics['addObjects']>[1] }): void => {
      p.openTile(id);
      p.addMesh(id, { ...s.ground, kind: 'kerb' });
      p.addMesh(id, { ...s.walls, kind: 'building' });
      p.addObjects(id, s.posts ?? [], s.boxes);
    };
    for (const q of WAYS.filter((o) => o.station === w.station)) {
      const s = solidWay(q);
      add(`way ${q.name}`, s);
      if (q.parts.some((o) => o.u)) raised.add(s.ground, q.name);
    }
    for (const q of STATIONS.find((s) => s.name === w.station)!.platforms) {
      const s = solids(q);
      add(q.id, s);
      raised.add(s.ground, q.id);
    }
    p.step();
    const standAt = (x: number, z: number, from = Infinity): number | null => {
      const g = field.groundAt(x, z);
      if (g === null) return null;
      const hole = open.has(x, z);
      const top = raised.topAt(x, z, from + 2);
      const low = hole || from + 2 < g ? open.floors.topAt(x, z, from + 2) : null;
      return low !== null ? (hole ? Math.max(low, top ?? low) : low) : Math.max(g, top ?? g);
    };
    for (const route of w.routes) {
      const { from, to } = route;
      // from a bridge: the other way round, because the test knows no decks to start on
      const down = w.parts.some((q) => q.u) && route.line.length > 0 && w.clear.length > 0;
      const line = down ? route.line.flatMap((_, i, l) => (i % 2 ? [] : [l[l.length - 2 - i]!, l[l.length - 1 - i]!])) : route.line;
      const at = (i: number): { x: number; z: number } => ({ x: line[i * 2]!, z: line[i * 2 + 1]! });
      // the street lies under the bridge: he starts on the ground, not on what is above it
      let most = down ? Infinity : field.groundAt(at(0).x, at(0).z)! - 1.5;
      const me = new Walker(p, (x, z, from) => standAt(x, z, Math.min(from ?? Infinity, most)), () => field.bounds, at(0).x, at(0).z, 0);
      most = Infinity;
      const label = `${w.station}: ${from} to ${to}`;
      for (let i = 1; i < line.length / 2; i++) {
        let left = Math.hypot(at(i).x - me.curr.x, at(i).z - me.curr.z);
        const most = left * 80 + 180;
        for (let k = 0; k < most && left > 0.4; k++) {
          const [dx, dz] = [at(i).x - me.curr.x, at(i).z - me.curr.z];
          left = Math.hypot(dx, dz);
          me.fixedUpdate({ x: dx / left, z: dz / left, run: false, jump: false }, 1 / 60);
          p.step();
        }
      if (left > 0.41) {
          trouble.push(`${label}: stuck before point ${i} at ${me.curr.x.toFixed(1)}, ${me.curr.y.toFixed(2)}, ${me.curr.z.toFixed(1)}`);
          break;
        }
      }
      const platform = down ? [Math.max(...w.parts.flatMap((q) => q.f))] : STATIONS.find((s) => s.name === w.station)!.platforms.filter((q) => q.tracks === to).flatMap((q) => q.y); // a platform slopes
      if (Math.min(...platform.map((y) => Math.abs(y - me.curr.y))) > 0.6) trouble.push(`${label}: ends at a height of ${me.curr.y.toFixed(2)}`);
      me.setEnabled(false);
    }
    p.free();
  }
  return trouble;
}
