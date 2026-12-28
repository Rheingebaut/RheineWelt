// History boards: the content is whole, reading counts once, quiet places earn nothing, and every board stands free.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TileData } from '../../src/core/types';
import { faults, nearest, noteRead, readRecord, tally, titleOf, type Award, type Board } from '../../src/game/history/rules';
import { insideRing } from '../../src/world/lines';
import { PROFILES } from '../../src/world/routing/profiles';
import { regionDir } from '../../tools/region.mjs';

const root = join(import.meta.dirname, '../..');
const dir = join(regionDir(root), 'content/history');
const files = readdirSync(join(dir, 'boards')).filter((f) => f.endsWith('.json'));
const boards = files.map((f) => JSON.parse(readFileSync(join(dir, 'boards', f), 'utf8')) as Board);
const { awards } = JSON.parse(readFileSync(join(dir, 'awards.json'), 'utf8')) as { awards: Award[] };

const board = (id: string, more: Partial<Board> = {}): Board => ({ id, title: id, when: '1900', x: 0, z: 0, to: 0, text: ['x'], sources: ['y'], review: 'draft', ...more });

describe('content', () => {
  it.for(boards.map((b, i) => [files[i]!, b] as const))('%s is whole', ([file, b]) => {
    expect(faults(b)).toEqual([]);
    expect(file).toBe(`${b.id}.json`);
  });

  it('finds faults', () => {
    expect(faults(board('A b', { sources: [], text: ['kurz'] }))).toEqual(['id', '1 words', 'no source']);
  });

  it('two boards never share the key', () => {
    for (const a of boards) for (const b of boards) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} ${b.id}`).toBeGreaterThan(8);
  });
});

describe('reading', () => {
  const tiers: Award[] = [{ id: 'two', at: 2, title: 'Zwei', cents: 1 }, { id: 'nine', at: 9, title: 'Neun', cents: 1 }, { id: 'all', at: 'all', title: 'Alle', cents: 1 }];
  const some = [board('a'), board('b'), board('c'), board('still', { quiet: true }), board('later', { waits: 'not built' })];

  it('gives each title once', () => {
    const r = readRecord(null);
    expect(noteRead(some, tiers, r, 'a')).toEqual([]);
    expect(noteRead(some, tiers, r, 'a')).toEqual([]);
    expect(noteRead(some, tiers, r, 'b').map((a) => a.id)).toEqual(['two']);
    expect(noteRead(some, tiers, r, 'c').map((a) => a.id)).toEqual(['all']);
    expect(titleOf(tiers, r)).toBe('Alle');
    // a board that comes later pays no title twice
    expect(noteRead([...some, board('d')], tiers, r, 'd')).toEqual([]);
  });

  it('counts quiet places apart, and earns nothing there', () => {
    const r = readRecord({ read: ['a'], found: ['a'] });
    expect(noteRead(some, tiers, r, 'still')).toEqual([]);
    expect(tally(some, r)).toEqual({ read: 1, of: 3 });
    expect(tally(some, r, true)).toEqual({ read: 1, of: 1 });
  });

  it('survives a broken save and keeps ids it does not know', () => {
    expect(readRecord('x')).toEqual({ found: [], read: [], awards: [] });
    expect(readRecord({ read: ['gone', 3, 'gone'], found: null })).toEqual({ found: [], read: ['gone'], awards: [] });
  });

  it('takes the nearest board in reach', () => {
    const two = [board('far', { x: 2 }), board('near', { x: 1 })];
    expect(nearest(two, 0, 0, 2.6)?.id).toBe('near');
    expect(nearest(two, 0, 9, 2.6)).toBe(null);
  });
});

/** Metres from a point to a line of x, z pairs. */
function toLine(x: number, z: number, l: readonly number[]): number {
  let best = Infinity;
  for (let i = 0; i + 3 < l.length; i += 2) {
    const [ax, az, bx, bz] = [l[i]!, l[i + 1]!, l[i + 2]!, l[i + 3]!];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    best = Math.min(best, Math.hypot(ax + t * (bx - ax) - x, az + t * (bz - az) - z));
  }
  return best;
}

describe('places', () => {
  const worlds = [...(process.env.WORLDS ?? '').split(':'), join(root, 'public/world-full'), join(root, 'public/world')].filter((d) => d && existsSync(join(d, 'manifest.json')));

  it.for(boards.filter((b) => !b.waits).map((b) => [b.id, b] as const))('%s stands free', ([, b], ctx) => {
    const ids = [...new Set([-20, 20].flatMap((dx) => [-20, 20].map((dz) => `${Math.floor((b.x + dx) / 500)}_${Math.floor((b.z + dz) / 500)}`)))];
    const file = (w: string, id: string): string => join(w, 'tiles', id, 'data.json');
    const world = worlds.find((w) => ids.every((id) => existsSync(file(w, id))));
    if (!world) return ctx.skip('no world with this place');
    const data = ids.map((id) => JSON.parse(readFileSync(file(world, id), 'utf8')) as TileData);
    const wrong: string[] = [];
    for (const h of data.flatMap((d) => d.buildings)) if (insideRing(b.x, b.z, h.ring) || toLine(b.x, b.z, [...h.ring, h.ring[0]!, h.ring[1]!]) < 0.8) wrong.push(`house ${h.id}`);
    for (const r of data.flatMap((d) => d.roads)) if (!r.tunnel && r.class in PROFILES.car.cost && toLine(b.x, b.z, r.line) < r.width / 2 + 1.2) wrong.push(`road ${r.name ?? r.id}`);
    for (const r of data.flatMap((d) => d.rails ?? [])) if (!r.tunnel && toLine(b.x, b.z, r.line) < 2.6) wrong.push(`rails ${r.id}`);
    expect(wrong).toEqual([]);
  });

  it('no race course has a point at a board', () => {
    const via = (JSON.parse(readFileSync(join(regionDir(root), 'content/races/candidates.json'), 'utf8')) as { via: [number, number][] }[]).flatMap((c) => c.via);
    expect(via.length).toBeGreaterThan(0);
    for (const b of boards) for (const [x, z] of via) expect(Math.hypot(b.x - x, b.z - z), b.id).toBeGreaterThan(4);
  });
});

it('the titles rise', () => {
  const numbers = awards.map((a) => a.at).filter((n): n is number => n !== 'all');
  expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  expect(new Set(awards.map((a) => a.id)).size).toBe(awards.length);
});
