// Rules of loading the world by distance: what comes, what goes, in which order.
import { describe, expect, it } from 'vitest';
import { SLOTS, slotOf } from '../../src/world/tiles/colours';
import { REACH, REACHES, atStart, flightOf, floorStays, footing, gap, lookAhead, needed, overtaken, retryAfter, nextToLay, speedTowards, toDrop, toLay, toLoad, underFoot, untilGap, type Anchor, type TileSpot } from '../../src/world/tiles/rules';
import { SLOWING, slowed } from '../../src/vendor/ruhrside/loading/course';
import { wayAhead, type Way } from '../../src/world/tiles/way';
import { solidPieces } from '../../src/world/tiles/solids';

const grid = (x0: number, x1: number, z0: number, z1: number): TileSpot[] => {
  const out: TileSpot[] = [];
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) out.push({ id: `${i}_${j}`, x0: i * 500, z0: j * 500 });
  return out;
};
const world = grid(-4, 7, -12, 5);
const at = (x: number, z: number, vx = 0, vz = 0): Anchor => ({ x, z, vx, vz });

describe('tiles by distance', () => {
  it('starts with the tile and its neighbours only', () => {
    expect(atStart(world, [at(250, -750)]).map((t) => t.id).sort()).toEqual(grid(-1, 1, -3, -1).map((t) => t.id).sort());
    expect(atStart(grid(0, 1, -2, -1), [at(250, -750)])).toHaveLength(4);
  });

  it('at a quick start waits for the tiles under somebody and right beside him only', () => {
    const tiles = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => ({ id: `${i}_${j}`, x0: i * 500, z0: j * 500 })));
    const at = (x: number, z: number): Anchor => ({ x, z, vx: 0, vz: 0 }) as Anchor;
    expect(underFoot(tiles, [at(750, 750)]).map((t) => t.id)).toEqual(['1_1']);
    expect(underFoot(tiles, [at(950, 750)]).map((t) => t.id)).toEqual(['1_1', '2_1']);
  });

  it('lays the ground of the most urgent tiles that have none, but not of the one being built', () => {
    const [a, b, c, d, e, f] = [...'abcdef'].map((id) => ({ id, floor: null as object | null }));
    expect(nextToLay([a!, b!], null)).toBe(a);
    expect(nextToLay([a!, b!], a!)).toBe(b);
    b!.floor = {};
    expect(nextToLay([a!, b!, c!], a!)).toBe(c);
    for (const t of [c!, d!, e!]) t.floor = {};
    expect(nextToLay([a!, b!, c!, d!, e!, f!], a!)).toBeNull(); // far down the list: not yet
  });

  it('tries a failed tile again, ever later, and never gives it up', () => {
    expect([1, 2, 3, 7, 50].map(retryAfter)).toEqual([1000, 2000, 4000, 60_000, 60_000]);
  });

  it('loads the nearest first and the way ahead before the way back', () => {
    const none = new Set<string>();
    expect(toLoad(world, [at(250, -750)], none, REACH)[0]!.id).toBe('0_-2');
    const north = toLoad(world, [at(250, -750, 0, -15)], new Set(['0_-2']), REACH).map((t) => t.id);
    expect(north.indexOf('0_-3')).toBeLessThan(north.indexOf('0_-1'));
  });

  it('lets the tiles behind a fast car wait for all that lie ahead', () => {
    for (const v of [22, 30]) {
      const order = toLoad(world, [at(250, -750, 0, -v)], new Set(['0_-2']), REACH);
      const behind = order.findIndex((t) => t.z0 >= -500);
      expect(behind).toBeGreaterThan(-1);
      expect(order.slice(behind).every((t) => t.z0 >= -500)).toBe(true); // after the first one behind, nothing ahead
      expect(order.slice(0, behind).some((t) => t.id === '0_-3')).toBe(true);
    }
  });

  it('presses only for ground that somebody is on or about to reach', () => {
    const [here, next, far] = ['0_-2', '0_-3', '0_-6'].map((id) => world.find((t) => t.id === id)!);
    const car = [at(250, -900, 0, -55)];
    expect(needed(here!, car)).toBe(true);
    expect(needed(next!, car)).toBe(true);
    expect(needed(far!, car)).toBe(false);
    expect(needed(next!, [at(250, -750)])).toBe(false);
  });

  it('has a tile on the way wanted at least 5 s before 250 km/h gets there', () => {
    const v = 250 / 3.6;
    const far = toLoad(world, [at(250, -500 + 5 * v, 0, -v)], new Set(), REACH).map((t) => t.id);
    expect(far).toContain('0_-2');
  });

  it('has the ground there in time at every picture quality', () => {
    const v = 250 / 3.6;
    for (const reach of Object.values(REACHES)) {
      expect(reach.drop).toBeGreaterThan(reach.load + 200); // no loading and dropping in turns
      expect(toLoad(world, [at(250, -500 + 5 * v, 0, -v)], new Set(), reach).map((t) => t.id)).toContain('0_-2');
    }
  });

  it('never drops what it would load again, also when walking to and fro', () => {
    for (let x = 0; x < 1000; x += 37) {
      for (const [vx, vz] of [[0, 0], [69, 0], [0, -69], [-40, 40]] as const) {
        const a = [at(x, -600, vx, vz)];
        const all = new Set(world.map((t) => t.id));
        const drop = new Set(toDrop(world, a, all, REACH).map((t) => t.id));
        for (const t of toLoad(world, a, new Set(), REACH)) expect(drop.has(t.id)).toBe(false);
        for (const id of drop) expect(gap(world.find((t) => t.id === id)!, x, -600, 500)).toBeGreaterThan(REACH.drop);
      }
    }
    expect(REACH.drop - REACH.load).toBeGreaterThan(300);
  });

  it('keeps a world of four tiles whole, wherever one stands', () => {
    const four = grid(0, 1, -2, -1);
    const all = new Set(four.map((t) => t.id));
    for (let x = 0; x <= 1000; x += 50) for (let z = -1000; z <= 0; z += 50) expect(toDrop(four, [at(x, z)], all, REACH)).toEqual([]);
  });

  it('keeps the tile of the parked car', () => {
    const all = new Set(world.map((t) => t.id));
    const drop = toDrop(world, [at(250, -5750), at(250, 250)], all, REACH).map((t) => t.id);
    expect(drop).not.toContain('0_0');
    expect(drop).toContain('0_-5');
  });

  it('in the air: high and fast nothing comes in, near the ground or sinking fast the solids do', () => {
    expect(flightOf(2, 0, 60)).toBe('ground');
    expect(flightOf(150, 0, 55)).toBe('high');
    expect(flightOf(160, 6, 55)).toBe('low'); // 88 m in 12 s: 13 s before it is lower than 80 m
    expect(flightOf(250, 25, 60)).toBe('low');
    expect(flightOf(79, 0, 60)).toBe('low');
    expect(flightOf(100, 0, 60, 'low')).toBe('low'); // no to and fro at the limit
    expect(flightOf(100, 0, 60, 'high')).toBe('high');
    expect(flightOf(120, 0, 60, 'low')).toBe('high');
    expect(flightOf(300, 0, 2)).toBe('low'); // it hovers, or somebody stands on a tower
  });

  it('in the air: the solids of every square within the next 5 s are asked for, the one below first', () => {
    for (const [vx, vz] of [[55, 0], [-40, 45], [20, -60]] as const) {
      const list = footing(world, at(250, -750, vx, vz));
      expect(list[0]!.id).toBe('0_-2');
      for (let s = 0; s <= 5; s += 0.25) {
        const [x, z] = [250 + vx * s, -750 + vz * s];
        expect(list.map((t) => t.id)).toContain(`${Math.floor(x / 500)}_${Math.floor(z / 500)}`);
      }
    }
  });

  describe('for somebody fast', () => {
    const kmh = (v: number): number => v / 3.6;
    const ids = (l: TileSpot[]): string[] => l.map((t) => t.id);
    const none = new Set<string>();
    /** On a straight road. */
    const on = (x: number, z: number, vx = 0, vz = 0): Anchor & { way: Way } => ({ ...at(x, z, vx, vz), way: wayAhead(at(x, z, vx, vz), 1500) });

    it('puts the tiles on the course first, in the order he gets there', () => {
      for (const v of [100, 150, 250]) expect(ids(toLoad(world, [on(250, -750, 0, -kmh(v))], none, REACH)).slice(0, 2)).toEqual(['0_-2', '0_-3']);
      // close to the edge of the tile beside him, which would be the nearest
      expect(ids(toLoad(world, [on(450, -750, 0, -kmh(150))], new Set(['0_-2']), REACH))[0]).toBe('0_-3');
    });

    it('from 130 km/h builds nothing behind him and nothing far beside', () => {
      const list = toLoad(world, [on(250, -750, 0, -kmh(150))], none, REACH);
      expect(list.every((t) => t.id.startsWith('0_') && t.z0 <= -1000)).toBe(true);
      const near = ids(toLoad(world, [on(450, -750, 0, -kmh(150))], none, REACH)); // the strip reaches the next row
      expect(near).toContain('1_-3');
      expect(near.indexOf('0_-3')).toBeLessThan(near.indexOf('1_-2'));
      expect(ids(toLoad(world, [on(250, -750, 0, -kmh(100))], none, REACH))).toContain('1_-2'); // slower: beside him too
    });

    it('from 130 km/h lays only the ground he drives over', () => {
      expect(ids(toLay(world, [on(450, -750, 0, -kmh(150))], REACH)).every((id) => id.startsWith('0_'))).toBe(true);
      expect(ids(toLay(world, [on(450, -750, 0, -kmh(100))], REACH))).toContain('1_-2');
      expect(ids(toLay(world, [on(450, -750)], REACH))).toContain('1_-2');
    });

    it('looks farther ahead the faster he is', () => {
      expect(lookAhead(kmh(250), REACH)).toBeGreaterThan(lookAhead(kmh(130), REACH));
      expect(lookAhead(kmh(130), REACH)).toBeGreaterThan(620);
      expect(lookAhead(1000, REACH)).toBeLessThanOrEqual(1000);
    });

    it('lets a tile wait that he leaves before it could stand', () => {
      const car = [on(250, -900, 0, -kmh(250))]; // 100 m before the end of 0_-2
      expect(ids(toLoad(world, car, none, REACH, 500, 0))[0]).toBe('0_-2');
      expect(ids(toLoad(world, car, none, REACH, 500, 4))[0]).toBe('0_-3');
      expect(ids(toLoad(world, car, none, REACH, 500, 4))).toContain('0_-2');
    });

    it('of tiles that all come too late takes the one he reaches last', () => {
      const list = ids(toLoad(world, [on(250, -750, 0, -kmh(250))], none, REACH, 500, 60));
      expect(list.indexOf('0_-3')).toBeLessThan(list.indexOf('0_-2'));
    });

    it('gives up the tile he has left behind, only when one ahead waits', () => {
      const [behind, here, ahead, beside] = ['0_-2', '0_-3', '0_-4', '1_-3'].map((id) => world.find((t) => t.id === id)!);
      const fast = [on(250, -1200, 0, -kmh(150))];
      expect(overtaken(behind!, [ahead!], fast, REACH)).toBe(true);
      expect(overtaken(behind!, [beside!], fast, REACH)).toBe(false);
      for (const t of [here!, ahead!]) expect(overtaken(t, [ahead!], fast, REACH)).toBe(false);
      expect(overtaken(behind!, [ahead!], [on(250, -1200, 0, -kmh(60))], REACH)).toBe(false);
      expect(overtaken(behind!, [ahead!], [...fast, at(250, -900)], REACH)).toBe(false); // somebody stands there
    });

    it('says when he is where detailed ground is missing', () => {
      const v = kmh(250);
      const there = (...l: string[]) => (t: TileSpot): boolean => l.includes(t.id);
      expect(untilGap(world, [on(250, -750, 0, -v)], there('0_-2'))).toBeCloseTo(225 / v, 5);
      expect(untilGap(world, [on(250, -750, 0, -v)], there())).toBe(0);
      expect(untilGap(world, [on(250, -750, 0, -v)], () => true)).toBe(Infinity);
      expect(untilGap(world, [on(250, -750, 0, -kmh(50))], there())).toBe(Infinity);
    });

    it('keeps ground laid ahead through a bend, and lets it go behind him', () => {
      const ahead = world.find((t) => t.id === '0_-4')!;
      expect(floorStays(ahead, [on(250, -750, kmh(150), -kmh(150))], REACH)).toBe(true);
      expect(floorStays(ahead, [on(250, -3000, 0, -kmh(150))], REACH)).toBe(false);
      expect(floorStays(ahead, [on(250, -1500 + REACH.load + 50)], REACH)).toBe(true); // just out of reach: not to and fro
    });

    it('follows the road through a bend, not the heading', () => {
      // a road north that turns east at z = -900
      const road = (x: number, z: number): { x: number; z: number; dx: number; dz: number } => (z > -890 ? { x: 250, z, dx: 0, dz: 1 } : { x, z: -900, dx: 1, dz: 0 });
      const bend = (x: number, z: number): { x: number; z: number; dx: number; dz: number } => (z > -800 || x > 350 ? road(x, z) : { x, z, dx: Math.SQRT1_2, dz: -Math.SQRT1_2 });
      const car = { ...at(250, -600, 0, -kmh(150)), way: wayAhead(at(250, -600, 0, -kmh(150)), 1500, bend) };
      expect(car.way.at(-1)!.x).toBeGreaterThan(1200);
      const list = ids(toLoad(world, [car], none, REACH));
      expect(list.slice(0, 2)).toEqual(['0_-2', '1_-2']);
      expect(list.indexOf('0_-4')).toBe(-1);
    });

    it('a road that crosses does not lead away', () => {
      const way = wayAhead(at(250, -600, 0, -40), 500, (x) => ({ x, z: -700, dx: 1, dz: 0 }));
      expect(way.every((p) => p.x === 250)).toBe(true);
    });

    it('without a way only distance and heading count', () => {
      expect(ids(toLoad(world, [at(250, -750, 0, -kmh(250))], none, REACH))).toContain('0_-1');
      expect(untilGap(world, [at(250, -750, 0, -kmh(250))], () => false)).toBe(Infinity);
    });

    it('slows him before ground that is not ready, gently and never to a stop', () => {
      const ready = (_: number, z: number): boolean => z > -1000;
      expect(speedTowards(on(250, -100, 0, -kmh(130)), ready)).toBe(Infinity); // still far
      expect(speedTowards(on(250, -750, 0, -kmh(130)), () => true)).toBe(Infinity);
      expect(speedTowards(on(250, -950, 0, -10), ready)).toBe(Infinity); // slow enough
      let [z, v] = [-100, kmh(250)];
      for (let k = 0; k < 6000 && z > -1000; k++) {
        const less = v * slowed(v, speedTowards(on(250, z, 0, -v), ready), 1 / 60);
        expect(v - less).toBeLessThanOrEqual(SLOWING.hard / 60 + 1e-9);
        v = less;
        z -= v / 60;
      }
      expect(v).toBeGreaterThanOrEqual(SLOWING.crawl - 1e-9);
      expect(v).toBeLessThan(SLOWING.crawl + 4);
    });
  });

  it('gives neighbouring tiles different places in the colour picture', () => {
    for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) {
      const near = new Set<number>();
      for (let a = 0; a < SLOTS; a++) for (let b = 0; b < SLOTS; b++) near.add(slotOf(i + a, j + b));
      expect(near.size).toBe(SLOTS * SLOTS);
    }
  });
});

describe('solids in pieces', () => {
  it('gives back every triangle once, in place', () => {
    const vertices = Float32Array.from({ length: 300 }, (_, i) => ((i * 7919) % 101) / 3);
    const indices = Uint32Array.from({ length: 180 }, (_, i) => (i * 37) % 100);
    const corners = (v: Float32Array, idx: Uint32Array): number[][] => Array.from({ length: idx.length / 3 }, (_, k) => [0, 1, 2].flatMap((c) => Array.from(v.subarray(idx[k * 3 + c]! * 3, idx[k * 3 + c]! * 3 + 3))));
    const pieces = solidPieces({ vertices, indices }, { vertices, indices }, 7).map((p) => p());
    const of = (kinds: string[]): number[][] => pieces.filter((p) => kinds.includes(p.kind)).flatMap((p) => corners(p.vertices, p.indices));
    expect(of(['building'])).toEqual(corners(vertices, indices));
    const text = (l: number[][]): string[] => l.map((t) => t.join()).sort();
    expect(text(of(['kerb', 'kerbFace']))).toEqual(text(corners(vertices, indices)));
    for (const p of pieces) expect(p.indices.length).toBeLessThanOrEqual(21);
  });
});
