// Work on a tile that somebody has passed ends at every stage: the rule itself, the files, the bundles, the workers.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Manifest } from '../../src/core/types';
import { limited } from '../../src/core/fetch-limit';
import { bundled } from '../../src/world/bundles';
import { DressingPlanner } from '../../src/world/dressing';
import { serve } from '../../src/world/files';
import { LEFT_BEHIND, follow, resting, until } from '../../src/world/give-up';
import { picture, setStreaming, tidy, tidyLater } from '../../src/world/tiles/pace';
import { NearStore } from '../../src/world/tiles/near';
import { Waiting } from '../../src/world/tiles/queue';
import { JUMP, LEFT, REACH, givenUp, gap, jumped, lookAhead, notLeft, passed, toLoad, type Anchor, type TileSpot } from '../../src/world/tiles/rules';
import { wayAhead } from '../../src/world/tiles/way';

const world: TileSpot[] = [];
for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) world.push({ id: `${i}_${j}`, x0: i * 500, z0: j * 500 });
const tile = (id: string): TileSpot => world.find((t) => t.id === id)!;
const kmh = (v: number): number => v / 3.6;
/** In the air: straight on, no road. */
const flying = (x: number, z: number, vx: number, vz: number): Anchor => {
  const a = { x, z, vx, vz };
  const v = Math.hypot(vx, vz);
  return v > 14 ? { ...a, way: wayAhead(a, lookAhead(v, REACH) + 500) } : a;
};
const plain = { nearly: false, again: false, high: false };
const later = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
afterEach(() => vi.unstubAllGlobals());

describe('a tile that was begun', () => {
  const heli = [flying(250, -1200, 0, -kmh(190))];

  it('is given up when he has flown past, without any road', () => {
    expect(givenUp(tile('0_-2'), [tile('0_-4')], heli, REACH, plain)).toBe(true);
    expect(givenUp(tile('0_-3'), [tile('0_-4')], heli, REACH, plain)).toBe(false); // below him
    expect(givenUp(tile('0_-4'), [tile('0_-5')], heli, REACH, plain)).toBe(false); // before him
  });

  it('is finished when little is left, when nothing waits ahead, and when it was given up a moment ago', () => {
    expect(givenUp(tile('0_-2'), [tile('0_-4')], heli, REACH, { ...plain, nearly: true })).toBe(false);
    expect(givenUp(tile('0_-2'), [tile('0_-4')], heli, REACH, { ...plain, again: true })).toBe(false);
    expect(givenUp(tile('0_-2'), [], heli, REACH, plain)).toBe(false);
    expect(givenUp(tile('0_-2'), [], heli, REACH, { ...plain, high: true })).toBe(true); // so high nothing ever waits
  });

  it('is given up after a jump, however little is left and whatever was before', () => {
    const there = [flying(5000, 5000, 0, 0)];
    for (const how of [plain, { nearly: true, again: false, high: false }, { nearly: true, again: true, high: false }]) expect(givenUp(tile('0_-2'), [], there, REACH, how)).toBe(true);
  });

  it('is given up across a jump of a tile and a half too, though it is nearly done and was given up before', () => {
    const near = { nearly: true, again: true, high: false };
    const there = [flying(250, 250, 0, 0)];
    expect(gap(tile('2_0'), 250, 250)).toBe(750);
    expect(givenUp(tile('2_0'), [tile('0_0')], there, REACH, near)).toBe(false);
    expect(givenUp(tile('2_0'), [tile('0_0')], there, REACH, { ...near, jumped: true })).toBe(true);
    expect(givenUp(tile('0_0'), [], there, REACH, { ...plain, jumped: true })).toBe(false); // he stands on it
    expect(givenUp(tile('1_0'), [tile('0_0')], there, REACH, { ...near, jumped: true })).toBe(false); // in reach, and nearly done
    expect(givenUp(tile('1_0'), [tile('0_0')], there, REACH, { ...plain, jumped: true })).toBe(true); // the one under him goes first
  });

  it('stays while somebody else is there, and near the limit of loading', () => {
    expect(givenUp(tile('0_-2'), [tile('0_-4')], [...heli, flying(250, -900, 0, 0)], REACH, plain)).toBe(false);
    const walking = [flying(250, REACH.load + 20, 0, 0)]; // 420 m from 0_-1
    expect(gap(tile('0_-1'), 250, REACH.load + 20)).toBeGreaterThan(REACH.load);
    expect(givenUp(tile('0_-1'), [], walking, REACH, plain)).toBe(false);
    expect(passed(tile('0_-1'), walking, REACH)).toBe(false);
  });

  /** Seconds of flight along `at`, one tile built after the other in `takes` seconds. */
  const flight = (at: (s: number) => { x: number; z: number }, seconds: number, takes: number): Map<string, { begun: number; ended: number }> => {
    const seen = new Map<string, { begun: number; ended: number }>();
    const there = new Set<string>();
    const left = new Map<string, number>();
    let now: { t: TileSpot; until: number } | null = null;
    for (let s = 0; s < seconds; s += 0.25) {
      const [p, q] = [at(s), at(s + 0.05)];
      const him = [flying(p.x, p.z, (q.x - p.x) / 0.05, (q.z - p.z) / 0.05)];
      const load = toLoad(world, him, there, REACH, 500, takes);
      if (now && s >= now.until) {
        there.add(now.t.id);
        now = null;
      } else if (now && givenUp(now.t, load.filter((t) => t !== now!.t), him, REACH, { nearly: now.until - s < takes * 0.2, again: s - (left.get(now.t.id) ?? -Infinity) < 60, high: false })) {
        seen.get(now.t.id)!.ended++;
        left.set(now.t.id, s);
        now = null;
      }
      const next = load.find((t) => !there.has(t.id));
      if (!now && next) {
        now = { t: next, until: s + takes };
        const e = seen.get(next.id) ?? { begun: 0, ended: 0 };
        seen.set(next.id, { ...e, begun: e.begun + 1 });
      }
    }
    return seen;
  };

  it('is not begun and ended again and again by somebody who circles', () => {
    for (const [r, v] of [[60, 15], [150, 30], [300, 50], [600, 52]] as const) {
      const seen = flight((s) => ({ x: 480 + r * Math.cos((s * v) / r), z: 480 + r * Math.sin((s * v) / r) }), 180, 4);
      expect(Math.max(...[...seen.values()].map((e) => e.begun)), `radius ${r}`).toBeLessThanOrEqual(2);
    }
  });

  it('is never given up by somebody who hovers', () => {
    const seen = flight((s) => ({ x: 490 + 5 * Math.sin(s), z: 10 + 5 * Math.cos(s) }), 120, 4);
    expect([...seen.values()].every((e) => e.begun === 1 && e.ended === 0)).toBe(true);
  });
});

describe('a jump', () => {
  it('is a step of more than a tile and a half, not a fast drive', () => {
    expect(jumped(null, { x: 9000, z: 0 })).toBe(false); // the first look
    expect(jumped({ x: 0, z: 0 }, { x: kmh(300), z: 0 })).toBe(false); // a picture that took a second
    expect(jumped({ x: 0, z: 0 }, { x: JUMP, z: 1 })).toBe(true);
  });

  it('leaves the parked car behind: nothing is loaded round it any more', () => {
    const [him, car] = [flying(5250, 5250, 0, 0), flying(250, 250, 0, 0)];
    const beside = flying(5250 + LEFT.load, 5250, 0, 0);
    expect(notLeft(him, [car, beside], LEFT.load)).toEqual([beside]);
    const ids = (who: Anchor[]): string[] => toLoad(world, who, new Set(), REACH).map((t) => t.id);
    expect(ids([him, car])).toContain('0_0'); // that was the fault: as urgent as the tile under him
    const now = ids([him, ...notLeft(him, [car], LEFT.load)]);
    expect(now[0]).toBe('10_10');
    expect(now).not.toContain('0_0');
    expect(givenUp(tile('0_0'), [tile('10_10')], [him, car], REACH, plain)).toBe(false);
    expect(givenUp(tile('0_0'), [tile('10_10')], [him], REACH, { nearly: true, again: true, high: false, jumped: true })).toBe(true);
  });

  it('lets taking apart wait until the new place stands', async () => {
    setStreaming(true);
    try {
      await later(5); // the slice of the picture before is over
      let steps = 0;
      const work = (async () => {
        await tidy();
        steps++;
      })();
      tidyLater(true);
      for (let n = 0; n < 3; n++) (picture(), await later());
      expect(steps).toBe(0);
      tidyLater(false);
      picture();
      await work;
      expect(steps).toBe(1);
    } finally {
      tidyLater(false);
      setStreaming(false);
    }
  });
});

describe('waiting and resting', () => {
  it('ends at once with the reason of the signal', async () => {
    const stop = new AbortController();
    const waits = until(new Promise(() => undefined), stop.signal);
    const second = new AbortController();
    follow(stop.signal, second);
    let steps = 0;
    const work = (async () => {
      const rest = resting(() => later(), stop.signal);
      for (;;) (steps++, await rest());
    })();
    await later(5);
    stop.abort(LEFT_BEHIND);
    const n = steps;
    await expect(waits).rejects.toBe(LEFT_BEHIND);
    await expect(work).rejects.toBe(LEFT_BEHIND);
    expect(steps - n).toBeLessThanOrEqual(1);
    expect(second.signal.reason).toBe(LEFT_BEHIND);
    expect(await until(Promise.resolve(3), new AbortController().signal)).toBe(3);
  });
});

/** Answers only when it is told to; notes what was ended. */
function network() {
  const open = new Map<string, () => void>();
  const ended: string[] = [];
  const ask = ((u: string, init?: RequestInit) =>
    new Promise<Response>((yes, no) => {
      open.set(String(u), () => yes(new Response(new Uint8Array(36))));
      init?.signal?.addEventListener('abort', () => (ended.push(String(u)), no(init.signal!.reason)));
    })) as typeof fetch;
  return { ask, open, ended };
}

describe('files', () => {
  it('a request that waits for its turn is not sent any more', async () => {
    const { ask, open } = network();
    const get = limited(ask, 1, 1000, 0);
    const first = get('a');
    const stop = new AbortController();
    const second = get('b', { signal: stop.signal });
    second.catch(() => undefined);
    stop.abort(LEFT_BEHIND);
    open.get('a')!();
    await first;
    await expect(second).rejects.toBe(LEFT_BEHIND);
    expect(open.has('b')).toBe(false);
  });

  it('one with a signal of its own is ended too when it is never answered', async () => {
    const { ask } = network();
    await expect(limited(ask, 1, 10, 0)('a', { signal: new AbortController().signal })).rejects.toThrow('no answer');
  });

  it('a bundle is read on while anybody waits for it, and ended with the last', async () => {
    const { ask, open, ended } = network();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const get = bundled('/w', { path: 'bundle', holds: ['tiles/height.bin', 'tiles/trees.bin'], tiles: { '1_1': '1_1.b' } }, ask, 'http://x/');
    const [a, b] = [new AbortController(), new AbortController()];
    const both = [get('/w/tiles/1_1/height.bin', { signal: a.signal }), get('/w/tiles/1_1/trees.bin', { signal: b.signal })];
    for (const p of both) p.catch(() => undefined);
    await later();
    a.abort(LEFT_BEHIND);
    await expect(both[0]).rejects.toBe(LEFT_BEHIND);
    expect(ended).toEqual([]);
    b.abort(LEFT_BEHIND);
    await expect(both[1]).rejects.toBe(LEFT_BEHIND);
    expect(ended).toEqual(['http://x/w/bundle/1_1.b']);
    open.clear();
    void get('/w/tiles/1_1/height.bin').catch(() => undefined); // wanted again: read again
    await later();
    expect([...open.keys()]).toEqual(['http://x/w/bundle/1_1.b']);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('of a tile read in a hurry are not read again, only its classes; forgotten meanwhile, they are', async () => {
    vi.stubGlobal('XMLHttpRequest', class {
      status = 200;
      responseText = '\0'.repeat(36);
      open(): void {}
      overrideMimeType(): void {}
      send(): void {}
    });
    const { ask, open } = network();
    vi.stubGlobal('fetch', ask);
    let answer!: (c: Uint8Array) => void;
    const classes = (): Promise<Uint8Array> => new Promise((r) => (answer = r));
    const store = new NearStore('w', manifest, { fences: false, kerbs: false, ways: new Map(), classes, ready: function* () {}, come: () => undefined, gone: () => undefined });
    store.now('1_0');
    const whole = store.load('1_0');
    answer(new Uint8Array(1));
    expect((await whole).whole).toBe(true);
    expect(open.size).toBe(0);
    store.now('2_0');
    const second = store.load('2_0');
    store.keep(() => false);
    answer(new Uint8Array(1));
    await vi.waitFor(() => expect([...open.keys()]).toEqual(['w/tiles/2_0/height.bin']));
    open.get('w/tiles/2_0/height.bin')!();
    expect((await second).whole).toBe(true);
  });

  const tiles = Array.from({ length: 16 }, (_, i) => ({ id: `${i}_0`, x0: i * 4, z0: 0, files: { 'height.bin': 36 } }));
  const manifest = { tileSize: 4, samples: 3, tiles, far: { path: 'far' } } as unknown as Manifest;
  it('of tiles near by: those passed are ended, the next is the one needed first', async () => {
    const { ask, open, ended } = network();
    vi.stubGlobal('fetch', ask);
    const come: string[] = [];
    const rank = (id: string): number => (id === '14_0' ? 0 : 1);
    const store = new NearStore('w', manifest, { fences: false, kerbs: false, ways: new Map(), classes: async () => null, rank, ready: function* () {}, come: (id) => void come.push(id), gone: () => undefined });
    const all = tiles.map((t) => store.load(t.id));
    for (const p of all) p.catch(() => undefined);
    await later();
    expect(open.size).toBe(12);
    store.giveUp((id) => id === '3_0' || id === '13_0');
    await expect(all[3]).rejects.toBe(LEFT_BEHIND);
    await expect(all[13]).rejects.toBe(LEFT_BEHIND);
    await later();
    expect(ended).toEqual(['w/tiles/3_0/height.bin']);
    expect(open.size).toBe(13);
    expect(open.has('w/tiles/14_0/height.bin')).toBe(true); // before 12_0, that had waited longer
    const again = store.load('3_0');
    for (let i = 0; i < 20; i++) {
      for (const go of open.values()) go();
      await later();
    }
    expect((await again).whole).toBe(true);
    expect(come.sort()).toEqual(tiles.map((t) => t.id).filter((id) => id !== '13_0').sort());
  });
});

describe('workers', () => {
  it('what has not been sent is taken back', () => {
    const sent: number[] = [];
    const w = new Waiting<number>((q) => sent.push(q), (q) => q, 1);
    for (const q of [1, 2, 3]) w.add(q);
    expect([w.take((q) => q === 2), w.take((q) => q === 1)]).toEqual([true, false]);
    w.answered();
    expect(sent).toEqual([1, 3]);
  });

  it('a job in work ends at its next step and is answered all the same', async () => {
    const out: { ticket: number; error?: string }[] = [];
    const scope = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage: (a: { ticket: number }) => void out.push(a) };
    vi.stubGlobal('self', scope);
    let steps = 0;
    serve(async (q: { ticket: number }, signal) => {
      for (let i = 0; i < 50; i++) (await later(), signal.throwIfAborted(), steps++);
      return { ticket: q.ticket };
    }, () => []);
    scope.onmessage!({ data: { ticket: 4 } });
    await later();
    scope.onmessage!({ data: { cancel: 4 } });
    scope.onmessage!({ data: { cancel: 99 } }); // answered long ago
    await vi.waitFor(() => expect(out).toHaveLength(1));
    expect(out[0]).toEqual({ ticket: 4, error: 'Error: given up' });
    expect(steps).toBeLessThan(5);
  });

  it('a plan of the street kit nobody needs is thrown away, and one asked for again is its own', async () => {
    const sent: Record<string, unknown>[] = [];
    let answer!: (d: unknown) => void;
    vi.stubGlobal('Worker', class {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      constructor() {
        answer = (data) => this.onmessage!({ data });
      }
      postMessage(q: Record<string, unknown>): void {
        sent.push(q);
      }
    });
    vi.stubGlobal('location', { href: 'http://x/' });
    vi.stubGlobal('fetch', () => new Promise(() => undefined));
    const p = new DressingPlanner('/w', { tiles: [] } as unknown as Manifest, [], []);
    const first = ['a', 'b', 'c'].map((id) => p.get(id));
    for (const q of first) q.catch(() => undefined);
    p.leave(['a', 'c']);
    for (const n of [0, 2]) await expect(first[n]).rejects.toBe(LEFT_BEHIND);
    const again = p.get('a');
    answer({ id: 'a', error: 'given up' });
    answer({ id: 'b', part: 'B', ms: 1 });
    answer({ id: 'a', part: 'A', ms: 1 });
    expect(await first[1]).toBe('B');
    expect(await again).toBe('A');
    expect(sent.slice(1).map((q) => q.plan ?? `leave ${String(q.leave)}`)).toEqual(['a', 'b', 'leave a', 'a']);
  });
});
