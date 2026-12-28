// Pictures of the stop signs and the lane arrows in the four first tiles; WORLD=city looks in the city centre instead, WORLD=full
// (both linked) in both. The city world alone has no tiles of the first four.
import { expect, test } from '@playwright/test';

const [city, south] = [/city|full/.test(process.env.WORLD ?? ''), process.env.WORLD !== 'city'];
/** Stops: name and place. */
const STOPS: [string, number, number][] = [...(south ? ([['benrath', 418, -996]] as [string, number, number][]) : []), ...(city ? ([['centre', -5897, -7550]] as [string, number, number][]) : [])];
/** Arrows: the place, and the way the lane goes (x, z). */
type Way = [string, number, number, number, number];
const ARROWS: Way[] = [...(south ? ([['benrath', 418, -880, -1, 0]] as Way[]) : []), ...(city ? ([['centre', -5848, -7266, 0.04, -1], ['centre2', -5890, -7464, 0.09, -1]] as Way[]) : [])];

test('stop signs and lane arrows', async ({ page }, info) => {
  test.setTimeout(800_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/?on=streetKit,signs,stopSigns${city ? ',fullWorld' : ''}`);
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 240_000, polling: 500 });
  await page.evaluate(() => (window as any).__game.start(true));
  const go = async (x: number, z: number): Promise<void> => {
    await page.evaluate(([x, z]) => (window as any).__game.teleport(x, z, 0), [x, z]);
    await page.waitForFunction(([x, z]) => (window as any).__game.world.isLoaded(x, z), [x, z], { timeout: 120_000, polling: 500 });
    await page.waitForTimeout(city ? 12_000 : 6000);
  };
  for (const [name, x, z] of STOPS) {
    await go(x, z);
    const signs = await page.evaluate(([x, z]) => {
      const d = (window as any).__game.world.dressing;
      const parts = d.parts ? [...d.shown].map((id: string) => d.parts.get(id)) : [d.plan];
      return parts.flatMap((p: any) => p.objects).filter((o: any) => o.model === 'sign-stop-post').sort((a: any, b: any) => Math.hypot(a.x - x!, a.z - z!) - Math.hypot(b.x - x!, b.z - z!)).slice(0, 2).map((o: any) => ({ id: o.id, x: o.x, y: o.y, z: o.z, r: o.rotation }));
    }, [x, z]);
    console.log(name, JSON.stringify(signs));
    expect(signs.length && Math.hypot(signs[0].x - x, signs[0].z - z), `metres to the stop sign of ${name}`).toBeLessThan(12);
    expect(signs.length).toBeGreaterThan(0);
    for (const [i, s] of signs.entries()) for (const [far, night] of [[2.6, false], [9, false], [4, true]] as const) {
      await page.evaluate(({ s, far, night }) => {
        const g = (window as any).__game;
        g.setPreset(night ? 'night' : 'day');
        const [fx, fz] = [Math.sin(s.r), Math.cos(s.r)];
        g.teleport(s.x + fx * (far + 4), s.z + fz * (far + 4), 0);
        g.freeCamera([s.x + fx * far + fz * far * 0.35, s.y + 1.8, s.z + fz * far - fx * far * 0.35], [s.x, s.y + 1.9, s.z]);
      }, { s, far, night });
      await page.waitForTimeout(5000);
      await page.screenshot({ path: info.outputPath(`stop-${name}-${i}-${far}${night ? '-night' : ''}.png`) });
      await page.evaluate(() => (window as any).__game.freeCamera(null));
    }
  }
  await page.evaluate(() => (window as any).__game.setPreset('day'));
  for (const [name, x, z, ux, uz] of ARROWS) {
    await go(x, z);
    for (const [view, back, up] of [['driver', 14, 3], ['above', 1, 28]] as const) {
      await page.evaluate(([x, z, ux, uz, back, up]) => {
        const g = (window as any).__game;
        const y = g.world.groundAt(x, z);
        g.freeCamera([x - ux * back, y + up, z - uz * back], [x, y, z]);
      }, [x, z, ux, uz, back, up] as [number, number, number, number, number, number]);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: info.outputPath(`arrows-${name}-${view}.png`) });
    }
    await page.evaluate(() => (window as any).__game.freeCamera(null));
  }
  expect(errors).toEqual([]);
});
