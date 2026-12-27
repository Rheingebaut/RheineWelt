import { describe, expect, it } from 'vitest';
import type { KerbLine } from '../../src/core/types';
import { sheetsOf, withSheets, type Sheet } from '../../src/world/mend/glb';
import { mendRows } from '../../src/world/mend/rows';

type Box = [x0: number, x1: number, z0: number, z1: number];

function sheet(kind: string, ...boxes: Box[]): Sheet {
  const s = { position: [] as number[], normal: [] as number[], uv: [] as number[], uv1: [] as number[], index: [] as number[] };
  for (const [x0, x1, z0, z1] of boxes) {
    const n = s.position.length / 3;
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const) {
      s.position.push(x, 0, z);
      s.normal.push(0, 1, 0);
      s.uv.push(x, z);
      s.uv1.push(0, 1);
    }
    s.index.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  return { kind, position: Float32Array.from(s.position), normal: Float32Array.from(s.normal), uv: Float32Array.from(s.uv), uv1: Float32Array.from(s.uv1), index: Uint32Array.from(s.index) };
}

/** A street along x; its pavement springs sideways by 1.2 m at x = 30. */
const street = (): Sheet[] => [
  sheet('road_asphalt', [0, 60, -5, 0]),
  sheet('verge_grass', [0, 30, 0, 1], [30, 60, 0, 2.2]),
  sheet('pave_slabs', [0, 30, 1, 3], [30, 60, 2.2, 4.2]),
];
const kerbs = [{ line: [0, 0, 60, 0], behind: 'pavement' } as KerbLine];

/** Front and back edge of the paving at a place along the street. */
function edges(sheets: readonly Sheet[], x: number): [number, number] {
  const hit: number[] = [];
  for (const s of sheets) {
    if (!s.kind.startsWith('pave_')) continue;
    for (let k = 0; k < s.index.length; k += 3) {
      const p = [0, 1, 2].map((c) => [s.position[s.index[k + c]! * 3]!, s.position[s.index[k + c]! * 3 + 2]!] as const);
      p.forEach((a, i) => {
        const b = p[(i + 1) % 3]!;
        if (a[0] <= x !== b[0] <= x) hit.push(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]));
      });
    }
  }
  return [Math.min(...hit), Math.max(...hit)];
}

describe('mended pavements', () => {
  it('lead a pavement that springs sideways over in a bend', () => {
    const m = mendRows({ sheets: street(), kerbs, buildings: [] })!;
    expect(m.report.mended.map((q) => q.what)).toEqual(['edge led over']);
    // nowhere more than a third of a metre sideways on half a metre along
    for (let x = 20.1; x < 40; x += 0.5) {
      const [a, b] = [edges(m.sheets, x), edges(m.sheets, x + 0.5)];
      expect(Math.abs(a[0] - b[0]), `front at ${x}`).toBeLessThan(0.34);
      expect(Math.abs(a[1] - b[1]), `back at ${x}`).toBeLessThan(0.34);
      expect(a[1] - a[0], `width at ${x}`).toBeGreaterThan(1.5);
    }
    // the sound pavement to both sides stays where it is
    expect(edges(m.sheets, 5.1)).toEqual([expect.closeTo(1, 2), expect.closeTo(3, 2)]);
    expect(edges(m.sheets, 55.1)).toEqual([expect.closeTo(2.2, 2), expect.closeTo(4.2, 2)]);
  });

  it('leave a straight pavement, and one with a path joining at the spring', () => {
    expect(mendRows({ sheets: [sheet('road_asphalt', [0, 60, -5, 0]), sheet('pave_slabs', [0, 60, 0, 2])], kerbs, buildings: [] })).toBeNull();
    expect(mendRows({ sheets: [...street(), sheet('path_gravel', [28.5, 31.5, 2.5, 9])], kerbs, buildings: [] })).toBeNull();
  });

  it('do not run into a house', () => {
    const house = { ring: [24, 3.3, 29.9, 3.3, 29.9, 9, 24, 9] };
    const m = mendRows({ sheets: street(), kerbs, buildings: [house] });
    if (m) for (let x = 24.1; x < 29.9; x += 0.4) expect(edges(m.sheets, x)[1]).toBeLessThan(3.3);
  });

  it('come back from the file as they were put in, and nothing else goes', () => {
    const json = {
      scenes: [{ nodes: [0, 1, 2] }],
      nodes: [{ mesh: 0, extras: { kind: 'pave_slabs' } }, { mesh: 0, extras: { kind: 'pave_slabs' } }, { mesh: 0, extras: { kind: 'road_asphalt' } }],
      meshes: [{ primitives: [{ attributes: {}, indices: 0, material: 4 }] }],
      accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }],
    };
    let text = JSON.stringify(json);
    while (text.length % 4) text += ' ';
    const file = new ArrayBuffer(28 + text.length);
    const v = new DataView(file);
    [0x46546c67, 2, file.byteLength, text.length, 0x4e4f534a].forEach((n, i) => v.setUint32(i * 4, n, true));
    new Uint8Array(file).set(new TextEncoder().encode(text), 20);
    const made = sheet('pave_slabs', [0, 30, 1, 3]);
    const out = withSheets(file, /^pave_/, [made]);
    const [back, ...more] = sheetsOf(out, /^pave_/);
    expect(more).toEqual([]);
    expect(back!.position).toEqual(made.position);
    expect(back!.index).toEqual(made.index);
    expect(back!.uv1).toEqual(made.uv1);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(out, 20, new DataView(out).getUint32(12, true)))) as typeof json;
    // a node without a mesh leaves the scene: the loader would hand it on as a mesh
    expect(head.scenes[0]!.nodes).toEqual([0, 2]);
    expect(head.nodes[2]!.mesh).toBe(0);
  });
});
