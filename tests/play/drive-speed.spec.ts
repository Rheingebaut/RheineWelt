// A measurement, not a test: is the road there at 200 km/h? The eye and the point the world loads round go along a
// fixed line across the town for 80 s (the last dozen beyond the edge of the map, which do not count), as a player gets the game. Prints the seconds without any ground under it, the
// median time from a square being wanted to there being ground to drive on, and the pictures drawn. Works on a dev
// server and on a built copy, old ones too:
//   MEASURE=1 PORT=5173 pnpm exec playwright test tests/play/drive-speed.spec.ts
// The figures only mean something on a quiet machine.
import { test } from '@playwright/test';

test('drive at 200 km/h', async ({ page }) => {
  test.skip(!process.env.MEASURE, 'a measurement: set MEASURE=1');
  test.setTimeout(900_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/?as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
  });
  await page.waitForTimeout(8000);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game;
    const stream = g.world.stream;
    const gl = document.createElement('canvas').getContext('webgl2')!;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const from = [600, -350] as const, to = [4600, -2350] as const, speed = 200 / 3.6;
    const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [ux, uz] = [(to[0] - from[0]) / d, (to[1] - from[1]) / d];
    const me = { x: from[0] as number, z: from[1] as number, vx: ux * speed, vz: uz * speed };
    stream.sink.anchors = () => [me];
    // a build without ground of its own counts a square once it is there whole
    const ground = (): boolean => (stream.isLaid ? stream.isLaid(me.x, me.z) : stream.isLoaded(me.x, me.z));
    const before = new Set(stream.times);
    const seen = new Set<any>();
    const start = performance.now();
    let last = start, frames = 0, bare = 0, outside = 0;
    const missed: Record<string, number> = {};
    await new Promise<void>((done) => {
      const tick = (): void => {
        const now = performance.now();
        const gone = Math.min(d, ((now - start) / 1000) * speed);
        me.x = from[0] + ux * gone;
        me.z = from[1] + uz * gone;
        const y = (g.world.roughStandAt(me.x, me.z) ?? 40) + 3;
        g.freeCamera([me.x, y, me.z], [me.x + ux * 50, y - 1, me.z + uz * 50]);
        // where the map ends there is nothing to load
        if (stream.tileAt(me.x, me.z) === null) outside += now - last;
        else if (!ground()) {
          bare += now - last;
          const id = stream.tileAt(me.x, me.z);
          missed[id] = (missed[id] ?? 0) + (now - last) / 1000;
        }
        last = now;
        frames++;
        for (const t of stream.times) if (!before.has(t)) seen.add(t);
        if (gone < d) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    const took = [...seen]
      .map((t) => t.drivable ?? (t.steps.find((s: [string, number]) => s[0] === 'shown')?.[1] ?? NaN) - t.asked)
      .filter((v) => !Number.isNaN(v))
      .sort((a, b) => a - b);
    return {
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown',
      seconds: (performance.now() - start) / 1000,
      bare: bare / 1000,
      outside: outside / 1000,
      missed: Object.entries(missed).map(([id, s]) => `${id} ${s.toFixed(1)} s`).join(', '),
      median: took.length ? took[took.length >> 1]! / 1000 : null,
      squares: took.length,
      frames,
      programs: g.state().renderer.programs,
    };
  });
  console.log(`renderer: ${r.renderer}`);
  console.log(`without ground: ${r.bare.toFixed(1)} of ${(r.seconds - r.outside).toFixed(0)} s on the map (target < 5): ${r.missed || '-'}`);
  console.log(`time to drivable, median: ${r.median?.toFixed(1) ?? '-'} s over ${r.squares} squares (target < 2)`);
  console.log(`pictures: ${r.frames} (${(r.frames / r.seconds).toFixed(0)} a second), shader programs ${r.programs}`);
});
