import { describe, expect, it } from 'vitest';
import data from '../../regions/de-0211-duesseldorf/content/cycle.json';
import { boards, cycleBook, kilometres, postSigns, type CycleData, type CyclePost } from '../../src/world/dressing/cycle-signs';

const all = data as unknown as CycleData;
const book = cycleBook(all);

describe('cycle signs', () => {
  it('has a cell for every plate of every post, on one picture of 2048 by 2048 at most', () => {
    const missing = Object.values(all.posts).flatMap((p) => postSigns(p, 1).faces).filter((f) => !book.cells[f.cell]);
    expect(missing).toEqual([]);
    expect(book.size[1]).toBeLessThanOrEqual(2048);
    expect(Object.values(book.cells).every((c) => c[4] <= 1 && c[5] <= 1)).toBe(true);
  });

  it('shows different boards at different places, and the same at the same place', () => {
    const words = (p: CyclePost): string => postSigns(p, 0).faces.map((f) => f.cell).join();
    const posts = Object.values(all.posts).filter((p) => !p.marker && p.arms?.length);
    expect(new Set(posts.map(words)).size).toBeGreaterThan(posts.length * 0.7);
    expect(words(posts[0]!)).toBe(words(posts[0]!));
  });

  it('writes the far place above the near one, two to a board, without a unit', () => {
    expect([kilometres(0.5), kilometres(7), kilometres(12.4)]).toEqual(['0,5', '7,0', '12']);
    expect(boards([['A', 1], ['B', 2], ['C', 9]])).toEqual([[['C', 9], ['B', 2]], [['A', 1]]]);
    const faces = postSigns({ arms: [[0, [['Itter', 0.5], ['Benrath', 4]]]] }, 0).faces;
    const height = (cell: string): number => faces.find((f) => f.cell === cell)!.y;
    expect(height('cyc:name:Benrath')).toBeGreaterThan(height('cyc:name:Itter'));
    expect(height('cyc:km:0,5')).toBe(height('cyc:name:Itter'));
  });

  it('makes a board a solid with clamps, and slides the plates in under it at its pointed end', () => {
    const faces = postSigns({ arms: [[0, [['Itter', 1]], ['11'], ['Rhein-Route']]] }, 0).faces;
    const solids = faces.filter((f) => f.model === 'box');
    expect(solids.map((f) => f.cell)).toEqual(['cyc:rim', 'cyc:clamp', 'cyc:clamp']);
    expect(solids[0]!.deep).toBeGreaterThan(0.02);
    const [board, next, route] = ['cyc:rim', 'cyc:next:11', 'cyc:route:Rhein-Route'].map((c) => faces.find((f) => f.cell === c)!);
    expect(next!.y).toBeLessThan(board!.y - 0.125);
    // the junction's plate is the outermost
    expect(Math.abs(next!.aside)).toBeGreaterThan(Math.abs(route!.aside));
  });

  it('hangs no two boards of nearly one direction into each other, and none below head height', () => {
    for (const p of Object.values(all.posts).filter((q) => !q.marker)) {
      const hung = postSigns(p, 0).faces.filter((f) => f.cell === 'cyc:rim' || f.cell.startsWith('cyc:next') || f.cell.startsWith('cyc:route'));
      for (const f of hung) expect(f.y).toBeGreaterThan(2.25);
    }
    const [a, b] = postSigns({ arms: [[0, [['Itter', 1]]], [20, [['Benrath', 2]]]] }, 0).faces.filter((f) => f.cell === 'cyc:rim');
    expect(a!.y - b!.y).toBeGreaterThanOrEqual(0.25);
    const [c, d] = postSigns({ arms: [[0, [['Itter', 1]]], [180, [['Benrath', 2]]]] }, 0).faces.filter((f) => f.cell === 'cyc:rim');
    expect(c!.y).toBe(d!.y);
  });

  it('turns both sides of a board along its direction', () => {
    // the arm points east: its two faces look north and south
    const names = postSigns({ arms: [[0, [['Itter', 1]]]] }, 0).faces.filter((f) => f.cell === 'cyc:name:Itter');
    expect(names.map((f) => Math.round(f.go[1]))).toEqual([1, -1]);
    for (const f of names) {
      // where the plate comes to: its own +x turned by `turn`
      expect(Math.cos(f.turn) * f.aside).toBeGreaterThan(0);
    }
  });

  it('points a route plate the way the route goes on', () => {
    // arms to the south and to the east: who comes from the south rides north and turns right
    const [south, east] = postSigns({ marker: 1, arms: [[90, []], [0, []]] }, 0).faces.filter((f) => f.model === 'front');
    expect(south!.cell).toBe('cyc:way:right');
    expect(east!.cell).toBe('cyc:way:left');
  });
});
