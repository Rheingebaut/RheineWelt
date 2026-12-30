// Every tree of the vegetation has a picture for the distance; without one it is gone beyond about 70 m.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('every model tree has a row of its own kind in the sheet of far pictures', () => {
  const m = JSON.parse(readFileSync('public/vegetation/trees/manifest.json', 'utf8')) as { far: { rows: number }; species: Record<string, { variants: { id: string; impostor: { row: number; size: number } }[] }> };
  for (const s of Object.values(m.species))
    for (const v of s.variants) {
      expect(v.impostor.row, v.id).toBeGreaterThanOrEqual(0);
      expect(v.impostor.row, v.id).toBeLessThan(m.far.rows * ((m as { far: { blocks?: number } }).far.blocks ?? 1));
      expect(v.impostor.size, v.id).toBeGreaterThan(1);
    }
});
