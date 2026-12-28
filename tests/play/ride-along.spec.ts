// Riding along in the running game, with the keys a player has: into the S6 at Benrath, a stop chosen, the picture steady at
// speed, on to that stop at once; then a tram and a bus, which ask first whether he rides along or drives. SHOTS=<folder> keeps pictures.
import { expect, test, type Page } from '@playwright/test';
import { loaded, open } from './_driver';

/* eslint-disable @typescript-eslint/no-explicit-any */
const shot = async (page: Page, name: string): Promise<void> => {
  await page.waitForTimeout(700);
  if (process.env.SHOTS ?? process.env.RIG_OUT) await page.screenshot({ path: `${process.env.SHOTS ?? process.env.RIG_OUT}/${name}.jpg`, type: 'jpeg', quality: 80 });
};
/** Waits near a place until a vehicle of this sort stands at a stop, and puts him beside its body `body`. */
const beside = async (page: Page, at: { x: number; z: number }, sort: 'sbahn' | 'tram' | 'bus', body: number): Promise<string> => {
  await page.evaluate((p) => (window as any).__game.teleport(p.x, p.z), at);
  await loaded(page);
  return page.evaluate(async ({ sort, body }) => {
    const g = (window as any).__game;
    const seen: Record<string, number> = {};
    for (let i = 0; i < 700; i++) {
      g.advance(1);
      for (const o of g.traffic().ride.vehicles()) if ((o.kind.rail ?? 'bus') === sort) { const k = `${o.service?.line} ${o.service?.to}`; seen[k] = Math.min(seen[k] ?? Infinity, Math.round(Math.hypot(o.x - g.player.getPosition().x, o.z - g.player.getPosition().z))); }
      const me = g.player.getPosition();
      const v = g.traffic().ride.vehicles().find((o: any) => (o.kind.rail ?? 'bus') === sort && o.staying > 7 && o.service.stops.length > 3 && Math.hypot(o.x - me.x, o.z - me.z) < 200);
      if (!v) continue;
      const b = v.boxes()[Math.min(body, v.parts.length - 1)];
      const side = sort === 'sbahn' ? -1 : 1;
      const off = (b.halfWidth + 1.3) * side;
      g.teleport(b.x + Math.cos(b.heading) * off, b.z - Math.sin(b.heading) * off, undefined, b.y + 0.8);
      g.advance(0.1);
      if (g.traffic().ride.vehicles().includes(v)) return `${v.service.line} ${v.service.to}, ${i} s`;
    }
    throw new Error(`no ${sort} came; nearest of each line: ${JSON.stringify(seen)}, he at ${JSON.stringify(g.player.getPosition())}`);
  }, { sort, body });
};
const hint = (page: Page): Promise<string> => page.evaluate(() => (window as any).__hint ?? '');
/** What he rides in, and where the camera is seen from it. */
const ridden = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__game;
    const v = g.traffic().ride.vehicles().find((o: any) => o.carries);
    const p = g.player.getPosition();
    return v ? { line: v.service.line, v: v.v, staying: v.staying, next: v.service.stops[0]?.name ?? null, x: v.x, z: v.z, ahead: g.traffic().ride.ahead(v).map((q: any) => q.name) } : { line: null, x: p.x, z: p.z };
  });
/** Frames for some seconds: how far the camera shifts against the coach from one picture to the next, metres. */
const steady = (page: Page, seconds: number) =>
  page.evaluate(async (seconds) => {
    const g = (window as any).__game;
    const v = g.traffic().ride.vehicles().find((o: any) => o.carries);
    const seen: { t: number; x: number; y: number; z: number; v: number }[] = [];
    const from = performance.now();
    while (performance.now() - from < seconds * 1000) {
      const t = await new Promise<number>((r) => requestAnimationFrame(r));
      const p = v.parts[1] ?? v.parts[0];
      const c = g.camera.position;
      const [dx, dz, cos, sin] = [c.x - p.x, c.z - p.z, Math.cos(p.heading), Math.sin(p.heading)];
      seen.push({ t, x: dx * cos - dz * sin, y: c.y - p.y, z: dx * sin + dz * cos, v: v.v });
    }
    const steps = seen.slice(1).map((q, i) => ({ shift: Math.hypot(q.x - seen[i]!.x, q.y - seen[i]!.y, q.z - seen[i]!.z), dt: q.t - seen[i]!.t }));
    const shifts = steps.map((s) => s.shift).sort((a, b) => a - b);
    const uneven = Math.max(...steps.slice(1).map((s, i) => (Math.abs(s.dt - steps[i]!.dt) / 1000) * seen[i + 1]!.v));
    return { pictures: seen.length, kmh: Math.max(...seen.map((q) => q.v)) * 3.6, most: shifts.at(-1)!, usual: shifts[shifts.length >> 1]!, guess: uneven };
  }, seconds);

test('riding along', async ({ page }) => {
  test.setTimeout(840_000);
  const problems = await open(page, 'perf');
  await page.evaluate(() => (window as any).__game.events.on('hint.show', (h: any) => ((window as any).__hint = h.text)));
  const run = (on: boolean) => page.evaluate((on) => (window as any).__game.holdTime(!on), on);

  console.log('S6:', await beside(page, { x: 672, z: -1004 }, 'sbahn', 1));
  await run(true);
  await page.waitForFunction(() => String((window as any).__hint).includes('einsteigen'), null, { timeout: 8000 });
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyE'); // to ride along, not to drive
  await shot(page, '1-s6-stops');
  await page.keyboard.press('KeyS');
  await page.keyboard.press('KeyS');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__game.traffic().ride.vehicles().find((o: any) => o.carries)?.v > 22, null, { timeout: 90_000 });
  const outside = await steady(page, 6);
  await shot(page, '2-s6-riding');
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(1500);
  const inside = await steady(page, 4);
  await shot(page, '3-s6-inside');
  for (const [name, turn] of [['ahead', 0.95], ['across', 1.7], ['back', 2.6]] as const) {
    const was = await page.evaluate((turn) => { const { cam } = (window as any).__game.player; const { yaw } = cam; cam.yaw += turn; return yaw; }, turn);
    await shot(page, `3b-s6-${name}`);
    await page.evaluate((yaw) => { (window as any).__game.player.cam.yaw = yaw; }, was);
  }
  console.log('steady', JSON.stringify({ outside, inside }), await hint(page));
  const before = await ridden(page);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(600);
  await shot(page, '4-s6-dark');
  await page.waitForFunction(() => !(window as any).__game.player.mover, null, { timeout: 60_000 });
  await shot(page, '5-s6-out');
  const after = await ridden(page);
  const near = await page.evaluate(() => {
    const g = (window as any).__game;
    const p = g.player.getPosition();
    return g.traffic().trains().filter((t: any) => t.line.kind === 'sbahn' && t.v === 0 && t.staying > 0).map((t: any) => t.away(p.x, p.z));
  });
  console.log('skipped', JSON.stringify({ before, after, near }));
  await run(false);

  console.log('tram:', await beside(page, { x: 590, z: -925 }, 'tram', 2));
  await run(true);
  await page.waitForFunction(() => String((window as any).__hint).includes('einsteigen'), null, { timeout: 8000 });
  await page.keyboard.press('KeyE');
  await shot(page, '6-tram-asks');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(600);
  const tram = await ridden(page);
  await page.keyboard.press('KeyQ');
  await shot(page, '7-tram-list-on-board');
  await page.keyboard.press('KeyQ');
  await shot(page, '7b-tram-inside');
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(1200);
  await shot(page, '7c-tram-outside');
  await page.keyboard.press('KeyV');
  await run(false);
  await page.evaluate(() => (window as any).__game.player.mover.stop());

  console.log('bus:', await beside(page, { x: 590, z: -925 }, 'bus', 0));
  await run(true);
  await page.waitForFunction(() => String((window as any).__hint).includes('einsteigen'), null, { timeout: 8000 });
  await page.keyboard.press('KeyE');
  await shot(page, '8-bus-asks');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__game.traffic().ride.vehicles().find((o: any) => o.carries)?.v > 5, null, { timeout: 60_000 });
  const bus = await ridden(page);
  await shot(page, '9-bus-riding');
  await page.keyboard.press('KeyE');
  await page.waitForFunction((was) => { const v = (window as any).__game.traffic().ride.vehicles().find((o: any) => o.carries); return v && v.staying > 0 && Math.hypot(v.x - was.x, v.z - was.z) > 60; }, bus, { timeout: 60_000 });
  await page.waitForTimeout(3000);
  const busThere = await ridden(page);
  await shot(page, '10-bus-there');
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(1200);
  await shot(page, '11-bus-outside');
  console.log(JSON.stringify({ tram, bus, busThere }, null, 1));

  expect(outside.kmh).toBeGreaterThan(75);
  expect(outside.most, 'metres from picture to picture').toBeLessThan(0.05);
  expect(inside.most).toBeLessThan(0.02);
  expect(Math.min(...near), 'the train he came with stands beside him').toBeLessThan(3);
  expect(tram.line).toBe('701');
  expect(busThere.line).toBe(bus.line);
  expect(problems).toEqual([]);
});
