// All the boards of a parade have room on the painter's one sheet, and a full sheet stops nothing.
import { expect, it, vi } from 'vitest';
import parade from '@region/content/carnival/parade.json';
import type { FloatDef } from '../../../src/game/events/carnival/wagon';
import { Lettering, Shelves } from '../../../src/game/events/shared/paint';

const floats = Object.values(import.meta.glob<FloatDef>('/regions/de-0211-duesseldorf/content/carnival/floats/*.json', { eager: true, import: 'default' }));

it('the boards of the parade fit at a size one can read', () => {
  // widths as in stands.ts and wagon.ts: grandstands, the commentator's desk, the stalls, the guests' wagons
  const square = [...parade.square.stands.map((s) => [s.text, 9]), [parade.square.desk.text, 5], ...parade.square.stalls.map((s) => [s.text, 6])];
  const guests = parade.units.flatMap((u) => ('text' in u ? [[`${u.text} ${(u as { colours?: string[] }).colours}`, 6.4]] : []));
  const signs = floats.flatMap((f) => f.signs.map(({ text, wide, ink, ground, font }) => [JSON.stringify([text, wide, ink, ground, font]), wide]));
  const all = new Map([...guests, ...square, ...signs] as [string, number][]);
  const sheet = new Shelves();
  const high = [...all].map(([text, wide]) => [text, wide, sheet.place(wide)?.h ?? 0] as const);
  for (const [text, wide, h] of high) expect(h, text).toBeGreaterThanOrEqual(Math.min(80, Math.floor(2048 / wide)));
});

it('boards do not overlap, and on a full sheet the answer is null', () => {
  const sheet = new Shelves();
  const got = Array.from({ length: 400 }, (_, i) => sheet.place(1 + (i % 9)));
  const boards = got.filter((b) => b !== null);
  expect(got).toContain(null);
  for (const a of boards) {
    expect(a.x + a.w).toBeLessThanOrEqual(2048);
    expect(a.y + a.h).toBeLessThanOrEqual(2048);
    for (const b of boards) if (a !== b) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
  }
});

it('the same board in two places is painted once; a full sheet gives a plain board and a warning', () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const sheet = new Lettering();
  const board = { text: 'A', ink: '#000000', ground: '#ffffff', wide: 11 };
  expect(sheet.paint({ ...board, at: [1, 0, 0] } as typeof board)).toBe(sheet.paint({ ...board, at: [-1, 0, 0] } as typeof board));
  expect(Array.from({ length: 80 }, (_, i) => sheet.paint({ ...board, text: `B${i}` }))).toContain(null);
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
  vi.unstubAllGlobals();
});
