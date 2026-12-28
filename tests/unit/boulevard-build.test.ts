import { describe, expect, it } from 'vitest';
import { make, type Job, type Made } from '../../src/world/boulevard/make';
import { FRONTS, left, STORE_FRONTS, things } from '../../src/world/boulevard/plan';

/** Everything of a job is a number, and it is as large as it says. */
function built(job: Partial<Job> & Pick<Job, 'what'>): Made[] {
  const list = make({ id: '', christmas: false, ...job });
  for (const m of list) {
    for (const a of [m.position, m.normal, m.aGlow, m.color, m.aAt]) expect(a.every(Number.isFinite), m.name).toBe(true);
    expect(m.position.length).toBe(m.triangles * 9);
    if (m.moves) expect(m.moves.length).toBe(m.triangles * 36);
  }
  return list;
}
const sum = (list: Made[]): number => list.reduce((n, m) => n + m.triangles, 0);

describe('what the avenue costs in triangles', () => {
  it('fronts and goods', () => {
    const far = FRONTS.map((f) => sum(built({ what: 'front', id: f.id })));
    const near = FRONTS.map((f) => sum(built({ what: 'goods', id: f.id })));
    expect(Math.max(...far)).toBeLessThan(30_000);
    expect(far.reduce((a, b) => a + b)).toBeLessThan(450_000);
    expect(Math.max(...near)).toBeLessThan(60_000);
  });
  it('windows of the store: toy animals move at Christmas, ordinary goods lie still', () => {
    for (const christmas of [true, false]) for (const f of STORE_FRONTS) {
      const windows = built({ what: 'windows', id: f.id, christmas });
      for (const w of windows) expect(w.triangles).toBeLessThan(34_000);
      expect(windows.filter((w) => w.paint === 'moving')).toHaveLength(christmas ? f.bays.filter((b) => b.christmas).length : 0);
      expect(sum(built({ what: 'store', id: f.id, christmas }))).toBeLessThan(60_000);
    }
  });
  it('fountain and pavement', () => {
    expect(sum(built({ what: 'fountain' }))).toBeLessThan(65_000);
    expect(sum(built({ what: 'water' }))).toBeLessThan(5_000);
    expect(sum(built({ what: 'things', things: left(things(), null) }))).toBeLessThan(120_000);
  });
});
