// Indicators in the running game: they come on in a slow turn, outside and on the panel at once, and every car from a file has them front and back.
import { expect, test, type Page } from '@playwright/test';

const FILES = ['estate', 'hatch', 'sport', 'offroad', 'van', 'taxi', 'streifenwagen', 'car_small_a', 'car_small_b', 'car_hatch_b', 'car_estate_a', 'car_estate_box', 'car_estate_b', 'car_saloon_a', 'car_suv_b', 'car_van_a', 'bus', 'bus_12m'];

async function start(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 240_000 });
  await page.click('#play, #continue');
  await page.waitForFunction(() => (window as any).__game.isStarted());
}

const sit = (page: Page, id: string) =>
  page.evaluate((id) => {
    const g = (window as any).__game;
    g.player.swapCar(id, { x: 521.1, z: -56.2, heading: 0.803 });
    if (g.state().player.mode !== 'car') g.player.enterVehicle(true);
  }, id);

/** Areas of lit amber glass as seen from straight ahead or behind, cm² (a bus also shows its line in amber letters: take what is lit without the indicators off), in the vehicle's own frame: left/right and front/rear. */
const LIT = `(() => {
  const root = window.__game.player.drawn().vehicle.root;
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert();
  const out = { lf: 0, lr: 0, rf: 0, rr: 0 };
  root.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m || !m.emissive || !(m.emissiveIntensity > 0) || m.emissiveIntensity === 2.2) return; // 2.2: the letters of a bus
    const c = m.emissive;
    if (!(c.r > 0.8 && c.g > 0.1 && c.g < 0.6 && c.b < 0.1)) return;
    const p = o.geometry.getAttribute('position'), ix = o.geometry.index, M = back.clone().multiply(o.matrixWorld);
    const V = p.constructor && o.position.constructor;
    const at = (i) => new V().fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(M);
    for (let i = 0; i + 2 < (ix ? ix.count : p.count); i += 3) {
      const [a, b, d] = [at(i), at(i + 1), at(i + 2)];
      out[(a.x < 0 ? 'l' : 'r') + (a.z < 0 ? 'f' : 'r')] += Math.abs(b.sub(a).cross(d.sub(a)).z) * 5000;
    }
  });
  return out;
})()`;

test('every vehicle from a file has indicators front and back, each side for itself', async ({ page }) => {
  test.setTimeout(400_000);
  await start(page);
  const bad: string[] = [];
  for (const id of FILES) {
    await sit(page, id);
    await page.waitForTimeout(1500);
    for (const side of ['l', 'r']) {
      const a: Record<string, number> = await page.evaluate(`(() => { const v = window.__game.player.drawn().vehicle; v.setLamp('ind_l', 0); v.setLamp('ind_r', 0); const off = ${LIT}; v.setLamp('ind_${side}', 1); const a = ${LIT}; v.setLamp('ind_${side}', 0); for (const k in a) a[k] -= off[k]; return a; })()`);
      const other = side === 'l' ? 'r' : 'l';
      console.log('AREA', id, side, JSON.stringify(a, (_, v) => (typeof v === 'number' ? Math.round(v) : v)));
      if (!(a[`${side}f`]! > 20 && a[`${side}r`]! > 20) || a[`${other}f`]! + a[`${other}r`]! > 1) bad.push(`${id} ${side}`);
    }
  }
  expect(bad).toEqual([]);
});

test('a slow turn makes them blink, outside and on the panel at once', async ({ page }) => {
  test.setTimeout(400_000);
  await start(page);
  await page.waitForTimeout(4000);
  for (const id of ['estate', 'van', 'lorry', 'bus', 'saloon_v8'])
    for (const [right, side] of [[-1, 'left'], [1, 'right']] as const) {
      await sit(page, id);
      await page.waitForTimeout(1500);
      const seen = await page.evaluate(
        async ({ right, lit }) => {
          const g = (window as any).__game;
          const log: { at: string | null; out: string; kmh: number }[] = [];
          const off = (0, eval)(lit); // straight on: no indicator yet
          const t0 = performance.now();
          while (performance.now() - t0 < 7000) {
            const kmh = g.player.getSpeed() * 3.6;
            g.setInput({ forward: kmh > 16 ? 0 : 0.6, right });
            await new Promise((r) => requestAnimationFrame(r));
            const a = (0, eval)(lit);
            log.push({ at: g.vehicle().indicators, out: a.lr - off.lr > 1 ? 'left' : a.rr - off.rr > 1 ? 'right' : '', kmh: Math.round(kmh) });
          }
          g.setInput(null);
          return log;
        },
        { right, lit: LIT },
      );
      const flashes = seen.filter((s, i) => s.at && !seen[i - 1]?.at).length;
      const agree = seen.filter((s) => (s.at ?? '') === s.out).length / seen.length;
      console.log('BLINK', id, side, JSON.stringify({ pictures: seen.length, flashes, agree, kmh: Math.max(...seen.map((s) => s.kmh)) }));
      expect([...new Set(seen.map((s) => s.at).filter(Boolean))], `${id} ${side}`).toEqual([side]);
      expect(flashes, `${id} ${side}`).toBeGreaterThan(2);
      // outside it is one picture later at most
      expect(agree, `${id} ${side}`).toBeGreaterThan(0.6);
    }
});
