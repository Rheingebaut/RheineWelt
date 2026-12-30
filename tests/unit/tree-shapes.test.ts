import { describe, expect, it } from 'vitest';
import { Neighbours, pickTree, ROOMY, shapesFor, type VegetationManifest } from '../../src/world/vegetation/pick-tree';

const variants = [8, 14, 22].flatMap((height, size) => ROOMY.concat('slim').map((shape, k) => ({ id: `lime_${'sml'[size]}${k + 1}`, size, shape, height, crownRadius: height * 0.27, triangles: [], nodes: [], camera: { shape: 'cylinder' as const } })));
const manifest = { species: { lime: { file: '', scale: [0.6, 1.4], variants } }, impostors: { color: '', normal: '', views: 8, rows: 1 }, treeRules: { latin: { Tilia: 'lime' }, rules: [] } } as unknown as VegetationManifest;
const row = (): ReturnType<typeof pickTree>[] => {
  const near = new Neighbours();
  return Array.from({ length: 40 }, (_, i) => pickTree(manifest, { id: `row${i}`, x: i * 9, y: 0, z: 3, h: i % 3 ? 20 : 15, r: 5, kind: 'broadleaf', species: 'Tilia cordata' }, 'avenue', near));
};

describe('shapes of trees in a row', () => {
  it('gives no tree the shape of the one beside it or of the next but one, whatever their sizes', () => {
    const shape = row().map((t) => variants[t.variant]!.shape);
    shape.forEach((s, i) => { if (i > 0) expect(s).not.toBe(shape[i - 1]); if (i > 1) expect(s).not.toBe(shape[i - 2]); });
    expect(new Set(shape).size).toBe(4);
  });
  it('keeps the size that fits the height, and is the same on every visit', () => {
    expect(row()).toEqual(row());
    for (const [i, t] of row().entries()) expect(variants[t.variant]!.size).toBe(i % 3 ? 2 : 1);
  });
  it('puts slim trees between houses and the broad, old and twin-stemmed ones where there is room', () => {
    const tree = { h: 14, r: 3 };
    expect(shapesFor(tree, 'street', true, true)).toEqual(['slim']);
    expect(shapesFor(tree, 'avenue', true, true)).toEqual(['slim']);
    expect(shapesFor(tree, 'park', false, false)).toEqual(ROOMY);
    expect(shapesFor(tree, 'garden', false, false)).toEqual(ROOMY);
    expect(shapesFor({ h: 14, r: 5 }, 'avenue', false, true)).toContain('old');
    // a planted row is of one age, and an old tree's flat roots need level ground
    expect(shapesFor(tree, 'avenue', false, true)).toEqual(['whole', 'twin']);
    expect(shapesFor(tree, 'park', false, false, true)).toEqual(['whole', 'twin', 'leaning']);
    // the survey measured a broad crown: straight, but never leaning over the street
    expect(shapesFor({ h: 14, r: 6 }, 'street', true, true)).toEqual(['whole']);
  });
});
