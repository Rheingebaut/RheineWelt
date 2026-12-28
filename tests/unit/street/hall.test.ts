import { describe, expect, it } from 'vitest';
import type { PlayerApi, WorldApi } from '../../../src/core/types';
import type { Door } from '../../../src/game/street/door';
import { createHall, HALL_STANDS } from '../../../src/game/street/hall';
import { isKind, kindOf } from '../../../src/vehicles/kinds';

describe('the special cars by the roundhouse', () => {
  it('are kinds the game knows, each with its own place and room for the doors', () => {
    expect(new Set(HALL_STANDS.map((s) => s.id)).size).toBe(HALL_STANDS.length);
    for (const s of HALL_STANDS) {
      expect(isKind(s.kind), s.kind).toBe(true);
      for (const o of HALL_STANDS) if (o !== s) expect(Math.hypot(o.x - s.x, o.z - s.z), `${s.id}, ${o.id}`).toBeGreaterThan(kindOf(s.kind).profile.frame!.half.x * 2 + 1.6);
    }
  });

  it('come when he is near, go when he is far, and one he took neither goes nor comes twice', () => {
    const [first] = HALL_STANDS;
    const at = { x: first!.x + 1000, y: 0, z: first!.z };
    const [there, locked] = [new Set<string>(), new Set<string>()];
    let put = 0;
    const door = {
      has: (id: string) => there.has(id),
      exhibit: (id: string) => (put++, there.add(id), locked.add(id), true),
      removeLocked: (id: string) => void (locked.delete(id) && there.delete(id)),
    } as unknown as Door;
    const hall = createHall({ player: { getPosition: () => at } as unknown as PlayerApi, world: { standAt: () => 40 } as unknown as WorldApi, door: () => door });
    const wait = (): void => { for (let i = 0; i < 40; i++) hall.update(0.5); };
    wait();
    expect(there.size).toBe(0);
    at.x -= 1000;
    wait();
    expect(there.size).toBe(HALL_STANDS.length);
    const taken = `hall-${first!.id}`;
    locked.delete(taken);
    at.x += 1000;
    wait();
    expect([...there]).toEqual([taken]);
    at.x -= 1000;
    wait();
    expect(there.size).toBe(HALL_STANDS.length);
    expect(put).toBe(HALL_STANDS.length * 2 - 1);
  });
});
