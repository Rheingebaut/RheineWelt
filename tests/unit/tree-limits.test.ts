import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

type Variant = { id: string; triangles: [number, number, number]; medium?: [number, number, number, number] };
const folder = 'public/vegetation/trees';
const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as { species: Record<string, { variants: Variant[] }> };
const variants = Object.values(manifest.species).flatMap((s) => s.variants);

describe('the model trees keep to their limits', () => {
  it('below high quality a tree has at most 14,000 triangles near, 3,000 in the middle and 600 far', () => {
    for (const v of variants) {
      const [wood, cards, , sprays] = v.medium!;
      expect((wood + cards + sprays) / 3, v.id).toBeLessThanOrEqual(14_000);
      expect(v.triangles[1], v.id).toBeLessThanOrEqual(3000);
      expect(v.triangles[2], v.id).toBeLessThanOrEqual(600);
    }
  });

  it('no file is over 5 MB', () => {
    for (const sub of readdirSync(folder)) {
      if (!statSync(join(folder, sub)).isDirectory()) continue;
      for (const f of readdirSync(join(folder, sub))) expect(statSync(join(folder, sub, f)).size, f).toBeLessThan(5_000_000);
    }
  });

  it('all of them together are not over 54 MB', () => {
    const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
    expect(files.reduce((sum, f) => sum + statSync(join(f.parentPath, f.name)).size, 0)).toBeLessThan(54_000_000);
  });
});
