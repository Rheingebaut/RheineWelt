import { describe, expect, it } from 'vitest';
import type { TreeRecord } from '../../src/world/layers';
import { besideLine, findRows, straightenRows } from '../../src/world/tree-rows';

const tree = (x: number, z: number, more: Partial<TreeRecord> = {}): TreeRecord => ({ x, y: 0, z, h: 15, r: 4, kind: 0, species: 0, flags: 1, room: Infinity, seed: 0, ...more });
const wobble = [0.9, -0.7, 0.4, -1.0, 0.8, 0.1, -0.6, 1.0, -0.9, 0.5, -0.2, 0.7];
const zigzag = (n: number): TreeRecord[] => wobble.slice(0, n).map((w, i) => tree(i * 10 + wobble[(i + 5) % 12]! * 0.8, w));
const off = (row: TreeRecord[]): number => Math.max(...row.map((_, i) => Math.abs(besideLine(row, i).side)));

describe('rows of trees', () => {
  it('puts a zigzag on one line at even distances', () => {
    const row = zigzag(12);
    expect(findRows(row)).toHaveLength(1);
    const before = off(row);
    straightenRows(row);
    expect(before).toBeGreaterThan(0.6);
    expect(off(row)).toBeLessThan(0.2);
    const gaps = row.slice(1).map((t, i) => t.x - row[i]!.x);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1.2);
  });

  it('keeps two rows of an avenue apart, and a bend a bend', () => {
    const at = (r: number, i: number): TreeRecord => tree(Math.sin(i * 0.05) * r, r - Math.cos(i * 0.05) * r);
    const both = [...Array.from({ length: 14 }, (_, i) => at(200, i)), ...Array.from({ length: 14 }, (_, i) => ({ ...at(209, i), z: at(209, i).z - 9 }))];
    const was = both.map((t) => ({ ...t }));
    expect(findRows(both).map((r) => r.length)).toEqual([14, 14]);
    straightenRows(both);
    both.forEach((t, i) => expect(Math.hypot(t.x - was[i]!.x, t.z - was[i]!.z)).toBeLessThan(0.1));
  });

  it('leaves the gap of a missing tree, single trees, and trees at the edge of a carriageway', () => {
    const row = Array.from({ length: 9 }, (_, i) => tree(i * 9 + (i > 4 ? 7 : 0), 0));
    straightenRows(row);
    expect(row[5]!.x - row[4]!.x).toBeGreaterThan(15);
    const lone = zigzag(12).map((t) => ({ ...t, flags: 0 }));
    expect(straightenRows(lone.map((t) => ({ ...t })))).toEqual(lone);
    const tight = zigzag(12).map((t) => ({ ...t, room: 1.2 }));
    expect(straightenRows(tight.map((t) => ({ ...t })))).toEqual(tight);
  });

  it('gives a row the kind most of its known trees have', () => {
    const row = Array.from({ length: 9 }, (_, i) => tree(i * 9, 0, { species: i % 2 ? 3 : i === 4 ? 5 : 0 }));
    expect(straightenRows(row).map((t) => t.species)).toEqual(Array(9).fill(3));
    const one = Array.from({ length: 9 }, (_, i) => tree(i * 9, 0, { species: i === 4 ? 5 : 0 }));
    expect(straightenRows(one).map((t) => t.species)).toEqual(Array(9).fill(0));
  });
});
