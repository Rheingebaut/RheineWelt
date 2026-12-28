import { describe, expect, it } from 'vitest';
import { sculpt } from '../../../src/game/events/shared/sculpt';
import { horseSculpture, JOINTS, newPose, PIVOTS, STRIDE, walkPose, weightsAt } from '../../../src/game/events/feasts/horse-shape';

const at = (list: Float32Array, name: (typeof JOINTS)[number]) => {
  const i = JOINTS.indexOf(name) * 3;
  return { y: list[i]!, z: list[i + 1]!, turn: list[i + 2]! };
};

describe('the horse', () => {
  it('has a closed skin: every edge belongs to two triangles', () => {
    for (const [coat, tack] of [['white', 'saddle'], ['bay', 'harness'], ['black', 'harness']] as const) {
      const { index } = sculpt(horseSculpture(coat, tack), 0.025);
      const edges = new Map<string, number>();
      for (let i = 0; i < index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
        const [u, v] = [index[i + a]!, index[i + b]!];
        const key = u < v ? `${u} ${v}` : `${v} ${u}`;
        edges.set(key, (edges.get(key) ?? 0) + (u < v ? 1 : -1));
      }
      expect([...edges.values()].filter((n) => n !== 0).length, coat).toBe(0);
    }
  });
  it('stands as it was sculpted when it does not walk', () => {
    const p = newPose();
    walkPose(p, 0.37, 0, 0);
    JOINTS.forEach((name, j) => {
      expect(at(p.list, name).y, name).toBeCloseTo(PIVOTS[j]![0], 1);
      expect(at(p.list, name).z, name).toBeCloseTo(PIVOTS[j]![1], 1);
      expect(Math.abs(at(p.list, name).turn), name).toBeLessThan(0.08);
    });
  });

  it('keeps its hooves where they are while they carry', () => {
    const p = newPose();
    for (const foot of ['FL3', 'FR3', 'HL4', 'HR4'] as const) {
      const beat = { FL3: 0.25, FR3: 0.75, HL4: 0, HR4: 0.5 }[foot];
      const world: number[] = [];
      for (let u = 0.12; u < 0.5; u += 0.04) {
        walkPose(p, beat + u, 1, 0);
        world.push(at(p.list, foot).z - (beat + u) * STRIDE); // it goes towards −z
      }
      expect(Math.max(...world) - Math.min(...world), foot).toBeLessThan(0.05);
    }
  });

  it('bends no joint suddenly', () => {
    const [p, q] = [newPose(), newPose()];
    for (let i = 0; i < 200; i++) {
      walkPose(p, i / 200, 1, 0);
      walkPose(q, (i + 1) / 200, 1, 0);
      p.list.forEach((v, k) => expect(Math.abs(v - q.list[k]!), `${JOINTS[Math.floor(k / 3)]} at ${i / 200}`).toBeLessThan(0.15));
    }
  });

  it('binds each hoof to its own foot and the back to the body', () => {
    expect(weightsAt(-0.15, 0.05, -0.59).joints[0]).toBe(JOINTS.indexOf('FL3'));
    expect(weightsAt(0.15, 0.05, 0.66).joints[0]).toBe(JOINTS.indexOf('HR4'));
    expect(weightsAt(0, 1.5, 0.1).joints[0]).toBe(0);
  });
});
