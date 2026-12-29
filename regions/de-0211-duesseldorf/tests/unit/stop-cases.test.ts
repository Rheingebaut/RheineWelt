// The modelled timetable cases, by numbers: file, script and game must have the same places.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boxShape, flagShape } from '../../../../src/world/stops/look';

/** Positions of a mesh of a .glb by name. */
function mesh(file: string, name: string): number[][] {
  const b = readFileSync(`public/models/props/${file}`);
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.toString('utf8', 20, 20 + n));
  const a = j.accessors[j.meshes.find((m: { name: string }) => m.name === name).primitives[0].attributes.POSITION];
  const v = j.bufferViews[a.bufferView];
  const at = 28 + n + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return Array.from({ length: a.count }, (_, i) => [0, 4, 8].map((o) => b.readFloatLE(at + i * (v.byteStride ?? 12) + o)));
}
const span = (p: number[][], k: number): [number, number] => [Math.min(...p.map((q) => q[k]!)), Math.max(...p.map((q) => q[k]!))];
const sheetOf = (g: ReturnType<typeof flagShape>): number[][] => {
  const [p, s] = [g.getAttribute('position'), g.getAttribute('aSheet')];
  return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i), s.getX(i)]).filter((q) => q[3] === 3);
};

describe('modelled timetable cases', () => {
  for (const [look, make] of [['flag', flagShape], ['box', boxShape]] as const) {
    it(`${look}: near by the sign has only the sheet, of the same size, behind the pane and before the board`, () => {
      const sheet = sheetOf(make(true, true, true));
      for (const k of [0, 1]) expect(span(sheet, k)).toEqual(span(sheetOf(make(true, true)), k));
      expect(make(true, true, true).getAttribute('position').count).toBeLessThan(make(true, true).getAttribute('position').count);
      const [z] = span(sheet, 2);
      const pane = span(mesh('stop-case.glb', `${look}.near.glass`), 2)[0];
      expect(pane).toBeLessThan(z - 0.004);
      expect(span(mesh('stop-case.glb', `${look}.near.opaque`), 2)[0]).toBeLessThan(pane - 0.005);
      const board = mesh('stop-case.glb', `${look}.mid.opaque`).filter((p) => Math.abs(p[2]! - z - 0.003) < 1e-4);
      expect(board.length).toBeGreaterThan(3);
    });
  }
});
