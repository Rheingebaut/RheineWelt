// Wrote content/ladders/ladders.json: the quay ladders along the river walls of content/riverside/, at most about
// 85 m apart. Ids stay for good: after the first release add ladders to the file by hand, do not write it anew.
//   MAKE_LADDERS=public/world-full pnpm exec vitest run --config regions/de-0211-duesseldorf/tools/ladders/vitest.config.ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import STAGES from '@region/content/ships/fleet.json';
import MARINA from '@region/content/riverside/marina-pontoons.json';
import { setSwitch } from '../../../../src/core/switches';
import { parseBuildingCollision } from '../../../../src/world/heightgrid';
import { banks, type Bank } from '../../../../src/world/riverside/bank';
import { items } from '../../../../src/world/riverside/plan';
import { editTile } from '../../../../src/world/riverside/tile';

/** Each chain is one walk along the water, stretch after stretch. */
const CHAINS: Record<string, string[]> = {
  altstadt: ['beuys-ufer', 'promenade-north', 'castle-steps', 'bastion', 'casemates', 'old-harbour-bank', 'rathausufer-south', 'mannesmann-bank', 'mannesmann-bank-south', 'bank-at-the-bridge'],
  landtag: ['parliament-bank', 'tower-bank', 'tower-bank-west'],
  'marina-nord': ['marina-north', 'marina-north-east'],
  'marina-sued': ['marina-south', 'marina-south-west'],
  hafen: ['trade-harbour', 'trade-harbour-west'],
};
/** A ladder that has its place for good: in front of the castle square. */
const FIXED: [string, number][] = [['castle-steps', 30]];
const APART = 85;
/** Height of every foot: under the river at its lowest (24.93 m, content/water/levels.json). */
const FOOT = 24.5;
/** On stones a ladder begins where their slope gets steeper than this (rise per metre). */
const STEEP = 0.25;

const root = process.env.MAKE_LADDERS;
const round = (v: number): number => Math.round(v * 100) / 100;

it.runIf(root)('writes the ladders', () => {
  setSwitch('riverside', true);
  const buffer = (f: string): ArrayBuffer => {
    const b = readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  };
  for (const id of new Set(banks().map((b) => b.data.tile))) {
    const [ix, iz] = id.split('_').map(Number) as [number, number];
    const heights = { x0: ix * 500, z0: iz * 500, size: 500, samples: 251, heights: new Float32Array(buffer(`${root}/tiles/${id}/height.bin`)) };
    const file = (f: string) => (existsSync(`${root}/${f}`) ? parseBuildingCollision(buffer(`${root}/${f}`)) : null);
    editTile(id, { heights, walls: file(`tiles/${id}/buildings_col.bin`), road: { solid: file(`roads/${id}/collision.bin`) ?? { vertices: new Float32Array(0), indices: new Uint32Array(0) }, hide: new Uint8Array(0) }, ways: null, trees: [], shrubs: [], invented: [], fences: null, kerbs: [], classes: null, whole: true } as never, {});
  }
  const bank = (id: string): Bank => banks().find((b) => b.data.id === id)!;

  /** Can a ladder stand here: no landing stage, pile, hut, pontoon or post in the way? */
  const free = (b: Bank, s: number): boolean => {
    if (s < 3 || s > b.length - 3 || s < (b.data.joined ?? 0) + 3) return false;
    const [edge, stand] = [b.at(s, b.wide(s) + 1), b.at(s, b.wide(s) - 1.1)];
    for (const st of STAGES.stages) {
      const q = b.find(st.x, st.z);
      if (q && q.d > 0 && q.d < b.wide(q.s) + 40 && Math.abs(q.s - s) < st.length / 2 + 4) return false;
    }
    for (const [from, to] of [...(b.data.gates ?? []), ...(b.data.stages ?? [])]) if (s > from! - 2 && s < to! + 2) return false;
    if (b.data.piles?.some(([at]) => Math.abs(at! - s) < 3) || b.data.huts?.some(([at]) => Math.abs(at! - s) < 4)) return false;
    for (const p of [...MARINA.piers, { from: MARINA.stage.slice(0, 2), to: MARINA.stage.slice(2) }] as { from: number[]; to: number[] }[]) {
      for (let t = 0; t <= 1; t += 0.05) if (Math.hypot(p.from[0]! + (p.to[0]! - p.from[0]!) * t - edge.x, p.from[1]! + (p.to[1]! - p.from[1]!) * t - edge.z) < 5) return false;
    }
    return items(b).items.every((o) => {
      const p = b.at(o.s, o.d);
      return o.d < 0 || Math.hypot(p.x - stand.x, p.z - stand.z) > 1.1;
    });
  };

  const made: unknown[] = [];
  for (const [chain, ids] of Object.entries(CHAINS)) {
    const from: number[] = [0];
    for (const id of ids) from.push(from.at(-1)! + bank(id).length);
    const total = from.at(-1)!;
    const fixed = FIXED.filter(([id]) => ids.includes(id)).map(([id, s]) => from[ids.indexOf(id)]! + s);
    // the fixed ones cut the walk into parts, each shared out evenly; at an open end of the walk half a gap is left
    const cuts = [0, ...fixed, total];
    const want: number[] = [...fixed];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, c] = [cuts[i]!, cuts[i + 1]!];
      const [head, tail] = [i > 0, i + 2 < cuts.length];
      const open = (head ? 0 : 0.5) + (tail ? 0 : 0.5);
      const gaps = Math.ceil((c - a) / APART - open) + open;
      const step = (c - a) / gaps;
      for (let u = a + step * (head ? 1 : 0.5); u < c - step * 0.25; u += step) want.push(u);
    }
    want.sort((p, q) => p - q).forEach((u, n) => {
      for (let off = 0; off < 30; off += 0.5) for (const v of off ? [u + off, u - off] : [u]) {
        const i = ids.findIndex((_, k) => v >= from[k]! && v < from[k + 1]!);
        if (i < 0) continue;
        const b = bank(ids[i]!);
        const s = v - from[i]!;
        if (!free(b, s)) continue;
        const w = b.wide(s);
        const at = (d: number, y: number): number[] => {
          const p = b.at(s, d);
          return [round(p.x), round(y), round(p.z)];
        };
        const [tx, tz] = b.dir(s);
        const floor = b.floor(s, w);
        const water = b.data.water;
        const rocks = b.data.quayWall ? 0 : b.data.rocks;
        // upright on a wall; on a bank of stones it lies on them
        let path = [at(w + 0.14, FOOT), at(w + 0.14, floor)];
        if (rocks) {
          const stone = (d: number): number => Math.min(floor, b.surveyed(s, d) + 0.25) + 0.12;
          path = [at(w + rocks + 19, FOOT), at(w + rocks + 4.5, water - 0.38), ...[1, 2 / 3, 1 / 3].map((k) => at(w + rocks * k, stone(w + rocks * k))), at(w + 0.14, floor + 0.1)];
          for (let k = path.length - 2; k >= 0; k--) path[k]![1] = Math.min(path[k]![1]!, path[k + 1]![1]!);
          // Only the steep part shows: where the stones lie flat one walks. From there it goes straight down, under them.
          const rise = (k: number): number => (path[k + 1]![1]! - path[k]![1]!) / Math.hypot(path[k + 1]![0]! - path[k]![0]!, path[k + 1]![2]! - path[k]![2]!);
          // the lowest steep piece above the water; the first piece is under it
          const low = path.findIndex((_, k) => k > 0 && k < path.length - 1 && rise(k) > STEEP);
          if (low > 0) path = [[path[low]![0]!, FOOT, path[low]![2]!], ...path.slice(low)];
        }
        made.push({ id: `ladder-${chain}-${n + 1}`, path, out: [round(-tz), round(tx)], stand: at(w - 1.1, b.floor(s, w - 1.1)) });
        return;
      }
      throw new Error(`no room for ladder ${chain} at ${u.toFixed(0)}`);
    });
  }
  const about = 'Quay ladders out of the water (src/ladders/): `path` from the foot below the lowest water to the edge of the deck as [x, height, z], `out` from the wall to the water, `stand` where one stands on top. Written once by tools/ladders/make.ts; ids stay for good. No open data names single ladders on this bank: places and number are invented.';
  writeFileSync('regions/de-0211-duesseldorf/content/ladders/ladders.json', `{\n  "about": ${JSON.stringify(about)},\n  "ladders": [\n${made.map((l) => `    ${JSON.stringify(l)}`).join(',\n')}\n  ]\n}\n`);
});
