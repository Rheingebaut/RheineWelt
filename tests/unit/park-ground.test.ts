import { expect, it } from 'vitest';
import { planGround } from '../../src/world/ground-plan';

it('in a park a round bed stays round and a narrow band of paving whole', () => {
  const n = 128;
  const picture = new Uint8Array(n * n).fill(3);
  const band = (x: number, y: number): boolean => Math.abs(Math.hypot(x - 64, y - 64) - 40) < 1.6;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (band(x, y)) picture[y * n + x] = 2;
  const { drawn } = planGround(picture, n, 1, [], { streets: null, buildings: [], roads: [], x0: 0, z0: 0, areas: [{ kind: 'park', rings: [[0, 0, 128, 0, 128, 128, 0, 128]] }, { kind: 'square', rings: [[0, 0, 128, 0, 128, 128, 0, 128]] }] as never });
  for (let a = 0; a < 360; a += 3) expect(drawn![Math.round(64 + 40 * Math.sin(a * Math.PI / 180)) * n + Math.round(64 + 40 * Math.cos(a * Math.PI / 180))], `at ${a} degrees`).toBe(2);
});
