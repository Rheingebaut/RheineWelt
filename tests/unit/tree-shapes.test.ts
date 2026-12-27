import { describe, expect, it } from 'vitest';
import { Neighbours, pickTree, type VegetationManifest } from '../../src/world/vegetation/pick-tree';

const variants = [8, 14, 22].flatMap((height, size) => [1, 2, 3, 4].map((k) => ({ id: `lime_${size}${k}`, size, height, crownRadius: height * 0.27, triangles: [], nodes: [], camera: { shape: 'cylinder' as const } })));
const manifest = { species: { lime: { file: '', scale: [0.6, 1.4], variants } }, impostors: { color: '', normal: '', views: 8, rows: 1 }, treeRules: { latin: { Tilia: 'lime' }, rules: [] } } as unknown as VegetationManifest;
const row = (): ReturnType<typeof pickTree>[] => {
  const near = new Neighbours();
  return Array.from({ length: 40 }, (_, i) => pickTree(manifest, { id: `row${i}`, x: i * 9, y: 0, z: 3, h: i % 3 ? 20 : 15, r: 5, kind: 'broadleaf', species: 'Tilia cordata' }, 'avenue', near));
};

describe('shapes of trees in a row', () => {
  it('gives no tree the shape of the one beside it or of the next but one, whatever their sizes', () => {
    const shape = row().map((t) => t.variant % 4);
    shape.forEach((s, i) => { if (i > 0) expect(s).not.toBe(shape[i - 1]); if (i > 1) expect(s).not.toBe(shape[i - 2]); });
    expect(new Set(shape).size).toBe(4);
  });
  it('keeps the size that fits the height, and is the same on every visit', () => {
    expect(row()).toEqual(row());
    for (const [i, t] of row().entries()) expect(variants[t.variant]!.size).toBe(i % 3 ? 2 : 1);
  });
});
