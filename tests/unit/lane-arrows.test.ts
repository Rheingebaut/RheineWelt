// Arrows on the carriageway, read from the world's real files (WORLD=/folder; ARROWS=/folder for a package of tools/bake/lane_arrows.py
// laid over it): every one points along a lane the traffic drives in that direction.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TileData } from '../../src/core/types';
import { Lanes, type Edge } from '../../src/traffic/lanes';
import { RoadNetwork } from '../../src/world/roads';
import { MARK_UV } from '../../src/world/streets';
import { worldDir } from './helpers';

const dir = worldDir();
const over = process.env.ARROWS;

interface Arrow { x: number; z: number; ux: number; uz: number }

/** One arrow per 5 m piece: where uv is (0.5, 0.5), and the way v grows, which is the way its head lies. */
function arrowsOf(file: string): Arrow[] {
  const b = readFileSync(file);
  const n = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + n).toString()) as { accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number }[]; bufferViews: { byteOffset?: number; byteStride?: number }[]; meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[] };
  const numbers = (i: number, k: number): number[][] => {
    const a = g.accessors[i]!;
    const v = g.bufferViews[a.bufferView]!;
    const size = a.componentType === 5123 ? 2 : 4;
    const at = 28 + n + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, j) => Array.from({ length: k }, (__, c) => {
      const p = at + j * (v.byteStride ?? size * k) + c * size;
      return a.componentType === 5126 ? b.readFloatLE(p) : size === 2 ? b.readUInt16LE(p) : b.readUInt32LE(p);
    }));
  };
  const out: Arrow[] = [];
  for (const m of g.meshes) if (m.name.startsWith('mark_arrow')) for (const p of m.primitives) {
    const [pos, uv, index] = [numbers(p.attributes.POSITION!, 3), numbers(p.attributes.TEXCOORD_0!, 2), numbers(p.indices, 1).map((q) => q[0]!)];
    for (let i = 0; i < index.length; i += 3) {
      const [a, q, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
      const [du1, dv1, du2, dv2] = [uv[q]![0]! - uv[a]![0]!, uv[q]![1]! - uv[a]![1]!, uv[c]![0]! - uv[a]![0]!, uv[c]![1]! - uv[a]![1]!];
      const det = du1 * dv2 - du2 * dv1;
      if (Math.abs(det) < 0.02) continue;
      const step = (k: number): [number, number] => {
        const [e, f] = [pos[q]![k]! - pos[a]![k]!, pos[c]![k]! - pos[a]![k]!];
        return [(e * dv2 - f * dv1) / det, (f * du1 - e * du2) / det]; // per u, per v
      };
      const [[xu, xv], [zu, zv]] = [step(0), step(2)];
      const [fu, fv] = [0.5 - uv[a]![0]!, 0.5 - uv[a]![1]!];
      const l = Math.hypot(xv, zv);
      const arrow = { x: pos[a]![0]! + xu * fu + xv * fv, z: pos[a]![2]! + zu * fu + zv * fv, ux: xv / l, uz: zv / l };
      if (!out.some((o) => Math.hypot(o.x - arrow.x, o.z - arrow.z) < 1)) out.push(arrow);
    }
  }
  return out;
}

const roots = existsSync(join(dir, 'roads')) ? readdirSync(join(dir, 'roads')).filter((t) => existsSync(join(dir, 'roads', t, 'markings.glb'))) : [];

describe('lane arrows', () => {
  it('are read with their head at the far end: the picture begins at its upper edge', () => {
    // symbols, not lines (0) or areas (1): v = 1, the head of the mark, reads the first row of the picture, where the tip is
    expect(MARK_UV).toMatch(/: vec2\( vUvM\.x, 1\.0 - vUvM\.y \)$/);
  });

  it.runIf(roots.length > 0)('point the way the traffic of their lane drives', () => {
    const roads = roots.flatMap((t) => (JSON.parse(readFileSync(join(dir, 'tiles', t, 'data.json'), 'utf8')) as TileData).roads ?? []);
    const cells = new Map<string, Edge[]>();
    for (const e of new Lanes(new RoadNetwork(roads), { x0: -1e6, x1: 1e6, z0: -1e6, z1: 1e6 }).edges) {
      for (let i = Math.floor((Math.min(e.ax, e.bx) - 12) / 50); i * 50 < Math.max(e.ax, e.bx) + 12; i++) for (let j = Math.floor((Math.min(e.az, e.bz) - 12) / 50); j * 50 < Math.max(e.az, e.bz) + 12; j++) {
        const k = `${i}_${j}`;
        const list = cells.get(k);
        if (list) list.push(e);
        else cells.set(k, [e]);
      }
    }
    let [seen, oneway] = [0, 0];
    const [against, left, aside]: [string[], string[], string[]] = [[], [], []];
    for (const t of roots) {
      const own = over && join(over, 'roads', t, 'markings.glb');
      for (const a of arrowsOf(own && existsSync(own) ? own : join(dir, 'roads', t, 'markings.glb'))) {
        const on = (cells.get(`${Math.floor(a.x / 50)}_${Math.floor(a.z / 50)}`) ?? []).flatMap((e) => {
          const [dx, dz] = [a.x - e.ax, a.z - e.az];
          const [along, right] = [dx * e.ux + dz * e.uz, dz * e.ux - dx * e.uz];
          return along > -2 && along < e.len + 2 && Math.abs(right) < 11 ? [{ e, right, same: e.ux * a.ux + e.uz * a.uz }] : [];
        }).filter((q) => Math.abs(q.same) > 0.9).sort((p, q) => Math.abs(p.right) - Math.abs(q.right));
        if (!on.length) continue; // a road the traffic does not use
        seen++;
        const near = on[0]!;
        if (near.e.oneway) oneway++;
        // on the paving of a road the map knows; its other direction may be closed to the traffic, so either edge of it will do
        const under = on.filter((q) => Math.abs(q.right) < q.e.road.width / 2 + 1.2);
        const place = `${a.x.toFixed(1)}, ${a.z.toFixed(1)} on ${near.e.road.id}`;
        if (!under.length) aside.push(place);
        else if (under.every((q) => q.e.oneway && q.same < 0)) against.push(place);
        else if (!under.some((q) => (q.e.oneway ? q.same > 0 : q.right * Math.sign(q.same) > -q.e.road.width / 4 - 0.3))) left.push(place);
      }
    }
    console.log(`lane arrows: ${seen} beside a driven lane, ${oneway} of them on one-way roads and halves of divided ones; against a one-way road ${against.length}, far left on a two-way road ${left.length}, beyond the width in the map ${aside.length}`, { against: against.slice(0, 9), left: left.slice(0, 9) });
    expect(seen).toBeGreaterThan(5);
    expect(against).toEqual([]);
    // uneven roads (one lane there, three back) have arrows left of the middle, so a few are no fault
    expect(left.length).toBeLessThanOrEqual(seen * 0.005);
  }, 60000);
});
