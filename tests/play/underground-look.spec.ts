// How the underground looks (switch `underground`): platforms from fixed places, the tube from the cab and from a window, what a
// station costs, and that nothing down there builds a shader. STATIONS=<name;name>
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';
import { newPrograms, watchPrograms } from './_programs';

/* eslint-disable @typescript-eslint/no-explicit-any */
const OUT = process.env.RIG_OUT ?? 'test-results';
const NAMES = (process.env.STATIONS ?? 'Heinrich-Heine-Allee').split(';');

for (const station of NAMES) test(`underground look: ${station}`, async ({ page }) => {
  test.setTimeout(840_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?as=player');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  await watchPrograms(page);
  const short = station.split(/[/ ]/)[0]!;
  const shot = async (what: string) => { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${short}-${what}.jpg`, type: 'jpeg', quality: 78 }); };
  const views = await page.evaluate((station) => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    const { s } = g.underground.halls.find((h: any) => h.s.name === station);
    const l = s.levels[0];
    const at = (t: number, y: number, u: number): [number, number, number] => [s.x + s.dx * t - s.dz * u, y, s.z + s.dz * t + s.dx * u];
    const p = l.platforms[0];
    const mid = (p.u[0] + p.u[1]) / 2;
    const [t0, t1] = l.t;
    const eye = l.rail + 0.95 + 1.65;
    const stair = s.stairs.find((f: any) => !f.street && f.axis === 't' && Math.abs(f.low - l.rail - 0.95) < 0.1);
    const way = stair ? Math.sign(stair.b - stair.a) : 1;
    const m = stair ? (stair.m0 + stair.m1) / 2 : mid;
    const foyer = s.foyers[0];
    g.teleport(s.x, s.z, 0);
    g.player.walker.place(s.x + s.dx * (t0 + 3) - s.dz * (mid + 1), s.z + s.dz * (t0 + 3) + s.dx * (mid + 1), 0, l.rail + 1);
    return {
      along: [at(t0 + 16, eye, mid + 1), at(t0 + 28, eye - 0.4, mid - 0.8)],
      back: [at(t1 - 16, eye, mid - 1), at(t1 - 30, eye + 0.6, mid + 0.5)],
      wall: [at(t0 + 14, eye, mid + (p.tracks[0] ? 1.2 : -1.2)), at(t0 + 21, eye - 0.2, mid + (p.tracks[0] ? -8 : 8))],
      stair: stair ? [at(stair.a - way * 5, eye, m - 1.2), at(stair.b, eye + 2, m)] : [at(0, eye, mid), at(10, eye, mid)],
      foyer: [at(foyer[0] + 4, s.floor + 1.7, (foyer[2] + foyer[3]) / 2 + 1.5), at(foyer[0] + 16, s.floor + 1.2, (foyer[2] + foyer[3]) / 2)],
    } as Record<string, [[number, number, number], [number, number, number]]>;
  }, station);
  await loaded(page);
  await page.waitForTimeout(2000);
  console.log('programs built by the jump there', (await newPrograms(page)).join('\n'));
  const cost: Record<string, unknown> = {};
  for (const [name, [from, to]] of Object.entries(views)) {
    // the boards are read, the pieces of the tube come one per picture
    await page.evaluate(({ from, to }) => { const g = (window as any).__game; g.freeCamera(from, to); g.advance(1); }, { from, to });
    await page.waitForTimeout(3500);
    await shot(name);
    cost[name] = await page.evaluate(() => { const { renderer } = (window as any).__game.state(); return [renderer.calls, renderer.triangles, renderer.programs]; });
    cost[`${name} without`] = await page.evaluate(async () => {
      const g = (window as any).__game;
      g.underground.group.visible = false;
      await new Promise((r) => setTimeout(r, 600));
      const { renderer } = g.state();
      g.underground.group.visible = true;
      return [renderer.calls, renderer.triangles];
    });
  }
  const state = await page.evaluate(() => (window as any).__game.underground.state());
  console.log('cost', JSON.stringify(cost), 'state', JSON.stringify({ ...state, stations: 0 }));
  expect(state.waiting).toBeGreaterThan(3);
  expect(state.boards.join()).toMatch(/U\d\d /);

  // into the next train
  const came = await page.evaluate(async (station) => {
    const g = (window as any).__game;
    g.freeCamera(null);
    const { s } = g.underground.halls.find((h: any) => h.s.name === station);
    for (let i = 0; i < 9000; i++) {
      g.advance(0.1);
      if (i % 50 === 0) await new Promise((r) => requestAnimationFrame(r));
      const v = g.traffic().trains().find((o: any) => s.levels.some((l: any) => Math.abs(o.y - l.rail) < 1) && o.staying > 12 && o.boxes().some((b: any) => Math.hypot(b.x - s.x, b.z - s.z) < 45));
      if (!v) continue;
      const b = v.boxes()[2];
      const side = v.service.stops[0]?.side === 'left' ? -1 : 1;
      for (const k of [side, -side]) {
        const off = (b.halfWidth + 1.1) * k;
        g.player.walker.place(b.x + Math.cos(b.heading) * off, b.z - Math.sin(b.heading) * off, 0, v.y + 1);
        for (let n = 0; n < 3; n++) g.advance(0.1);
        if (Math.abs(g.player.walker.curr.y - v.y - 0.95) < 0.2) break;
      }
      g.setCamera({ compassDeg: (-b.heading * 180) / Math.PI, pitch: 0.12, distance: 5 });
      return `${v.service.line} ${v.service.to}`;
    }
    return null;
  }, station);
  console.log('train', came);
  await shot('train');
  for (let i = 0; i < 4 && !(await page.evaluate(() => !!(window as any).__game.player.mover)); i++) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(400);
    await page.evaluate(() => (window as any).__game.advance(0.1));
  }
  await page.keyboard.press('KeyV');
  /** From the seat of the driver, and out of a window on the right: the camera is put there by hand. */
  for (let i = 0; i < 6; i++) {
    const seen = await page.evaluate((i) => {
      const g = (window as any).__game;
      g.freeCamera(null);
      g.advance(i ? 7 : 26);
      const me = g.player.walker.curr;
      const v = g.traffic().trains().map((o: any) => ({ o, d: Math.min(...o.boxes().map((b: any) => Math.hypot(b.x - me.x, b.z - me.z))) })).sort((a: any, b: any) => a.d - b.d)[0]?.o;
      if (!v) return null;
      const b = v.boxes()[0];
      const [fx, fz] = [-Math.sin(b.heading), -Math.cos(b.heading)];
      const nose = b.halfLength + 0.4;
      const eye = [b.x + fx * nose, v.y + 2.35, b.z + fz * nose];
      if (i % 3 === 0) g.freeCamera(eye, [eye[0] + fx * 20, eye[1] - 1.1, eye[2] + fz * 20]);
      if (i % 3 === 1) { const o = b.halfWidth + 0.12; g.freeCamera([b.x - fz * o, v.y + 2.3, b.z + fx * o], [b.x - fz * 4 + fx * 5, v.y + 2.0, b.z + fx * 4 + fz * 5]); }
      return { x: b.x, y: v.y, z: b.z, v: v.v };
    }, i);
    console.log('ride', i, JSON.stringify(seen));
    await page.waitForTimeout(2500);
    await shot(`tube-${i}-${['cab', 'window', 'own'][i % 3]}`);
  }
  const fresh = await newPrograms(page);
  console.log('programs built down there', fresh.length, fresh.join('\n'));
  expect(errors).toEqual([]);
  expect(came).not.toBeNull();
  expect(fresh).toEqual([]);
});
