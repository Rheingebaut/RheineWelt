// The amphibious car (switch `amphibian`) with the player's own keys: get in at its place on the bank, drive into the
// river, swim, turn, climb out. PLACE=<id in content/water/amphibians.json>, SHOTS=<folder>
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { loaded } from './_driver';
import { newPrograms, watchPrograms } from './_programs';

const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
type Place = { id: string; name: string; x: number; z: number; nose: number };
const places = JSON.parse(readFileSync('regions/de-0211-duesseldorf/content/water/amphibians.json', 'utf8')) as Place[];
const place = places.find((p) => p.id === (process.env.PLACE ?? 'oberkassel'))!;

test('into the river, swims, turns and comes out again', async ({ page }) => {
  test.setTimeout(700_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?as=player&off=traffic,walkers,cyclists,blaulicht,weather,clock');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
  });
  // three steps to the left of it, where the driver's door would be
  const a = (place.nose * Math.PI) / 180;
  await page.evaluate(([x, z, nose]) => (window as any).__game.teleport(x, z, nose), [place.x - Math.cos(a) * 2.2, place.z - Math.sin(a) * 2.2, place.nose]);
  await loaded(page);
  const shot = async (name: string): Promise<void> => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 85 });
  };
  const state = (): Promise<any> => page.evaluate(() => {
    const g = (window as any).__game;
    const c = g.player.car;
    return { mode: g.player.mode, kind: c?.profile.id ?? null, ...(c && { ...c.position(), depth: c.depth, swim: c.swim, wash: c.wash, sunk: c.sunk, up: c.upY(), heading: c.heading(), speed: c.speed() }), walker: g.state().player.walker };
  });
  const drive = (input: object, seconds: number, until: 'swims' | 'land' | 'never' = 'never'): Promise<number> => page.evaluate(([input, seconds, until]) => {
    const g = (window as any).__game;
    g.setInput(input);
    let t = 0;
    for (; t < (seconds as number); t += 0.1) {
      g.advance(0.1);
      const c = g.player.car;
      if ((until === 'swims' && c.swim >= 1) || (until === 'land' && c.swim === 0 && c.depth <= 0)) break;
    }
    g.setInput({});
    return t;
  }, [input, seconds, until] as const);

  await page.evaluate(() => (window as any).__game.advance(2));
  await watchPrograms(page);
  await shot('1-at-its-place');
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.press('interact');
    g.advance(2);
  });
  const start = await state();
  await shot('2-in-it');
  const t = await drive({ forward: 1 }, 25, 'swims');
  await shot('3-going-in');
  const wet = await state();
  await drive({ forward: 1 }, 0.5);
  await shot('3b-splash');
  await drive({ forward: 1 }, 6);
  const swims = await state();
  await shot('4-swimming');
  await page.evaluate(() => {
    const g = (window as any).__game;
    const p = g.player.car.position();
    const f = g.player.car.forward();
    g.freeCamera([p.x + f.x * 6 - f.z * 5, p.y + 2.2, p.z + f.z * 6 + f.x * 5], [p.x, p.y, p.z]);
  });
  await shot('5-from-ahead');
  await page.evaluate(() => {
    const g = (window as any).__game;
    const p = g.player.car.position();
    const f = g.player.car.forward();
    g.freeCamera([p.x - f.x * 16 - f.z * 9, p.y + 9, p.z - f.z * 16 + f.x * 9], [p.x - f.x * 5, p.y - 1, p.z - f.z * 5]);
  });
  await shot('5b-wake-from-above');
  const wash = await page.evaluate(() => (window as any).__game.wash());
  console.log('WASH', JSON.stringify(wash));
  await page.evaluate(() => (window as any).__game.freeCamera(null));
  await drive({ forward: 1, right: 1 }, 4.2);
  const turned = await state();
  await shot('6-turned');
  // over the side in the middle of the river: he swims, the car stays afloat where it is, and he gets in again
  await page.evaluate(() => {
    const g = (window as any).__game;
    // nobody gets out faster than 10 km/h (src/player/leaving.ts): slower first
    g.setInput({ forward: -1 });
    for (let t = 0; t < 10 && g.player.tooFastToLeave(); t += 0.1) g.advance(0.1);
    g.setInput({});
    g.press('interact');
    g.advance(4);
  });
  const lies = await page.evaluate(() => {
    const g = (window as any).__game;
    const c = g.player.cars()[0].car;
    const p = { ...c.position() };
    return { mode: g.player.mode, water: g.state().player.water ?? null, x: p.x, z: p.z, swim: c.swim, sunk: c.sunk, walker: g.state().player.walker };
  });
  await shot('8-over-the-side');
  const stays = await page.evaluate(() => {
    const g = (window as any).__game;
    const c = g.player.cars()[0].car;
    g.advance(10);
    const p = { ...c.position() };
    return { x: p.x, z: p.z, swim: c.swim, sunk: c.sunk, up: c.upY(), walker: g.state().player.walker };
  });
  console.log(JSON.stringify({ lies, stays }));
  expect(lies.mode).toBe('foot');
  expect(lies.water.state).toBe('swim');
  expect(lies.swim).toBe(1);
  expect(Math.hypot(stays.x - lies.x, stays.z - lies.z)).toBeLessThan(0.7);
  expect(stays.swim).toBe(1);
  // the current has taken him along: put beside it again, he gets in with the key, out of the water
  const again = await page.evaluate(() => {
    const g = (window as any).__game;
    const c = g.player.cars()[0].car;
    const [p, f] = [c.position(), c.forward()];
    g.player.walker.place(p.x + f.z * 1.9, p.z - f.x * 1.9, 0);
    g.advance(0.3);
    const water = g.state().player.water.state;
    g.press('interact');
    g.advance(0.5);
    return { water, mode: g.player.mode, kind: g.player.car.profile.id };
  });
  expect(again).toEqual({ water: 'swim', mode: 'car', kind: 'amphibian' });
  await page.waitForTimeout(600);
  // back to the bank it came from: steers for it as a driver would
  const back = await page.evaluate(([x, z]) => {
    const g = (window as any).__game;
    let t = 0;
    for (; t < 90; t += 0.1) {
      const c = g.player.car;
      const p = c.position();
      const want = Math.atan2(-(x! - p.x), -(z! - p.z));
      const off = Math.atan2(Math.sin(want - c.heading()), Math.cos(want - c.heading()));
      g.setInput({ forward: 1, right: Math.max(-1, Math.min(1, -off * 2)) });
      g.advance(0.1);
      if (c.swim === 0 && c.depth <= 0 && t > 3) break;
    }
    g.setInput({});
    return t;
  }, [place.x, place.z]);
  const out = await state();
  await shot('7-out-again');
  for (const line of await newPrograms(page)) console.log('PROGRAM', line);
  console.log(JSON.stringify({ start, t, wet, swims, turned, back, out }));
  expect(start.kind).toBe('amphibian');
  expect(wet.swim).toBe(1);
  expect(swims.sunk).toBeGreaterThan(0.4); // fast, it rides a little higher
  expect(swims.wash).toBeGreaterThan(4);
  expect(wash).toMatchObject({ seen: true, spray: true });
  expect(wash.marks).toBeGreaterThan(10);
  expect(Math.abs(Math.sin((turned.heading - swims.heading) / 2))).toBeGreaterThan(0.4);
  expect(out.swim).toBe(0);
  expect(out.mode).not.toBe('foot');
  expect(problems).toEqual([]);
});

for (const p of places) {
  test(`${p.id}: stands on firm land, and straight ahead it swims`, async ({ page }) => {
    test.setTimeout(400_000);
    await page.routeWebSocket(/.*/, () => {});
    await page.goto('/?as=player&off=traffic,walkers,cyclists,blaulicht,weather,clock');
    await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
    const a = (p.nose * Math.PI) / 180;
    await page.evaluate(() => {
      const g = (window as any).__game;
      g.start(true);
      g.holdTime(true);
    });
    await loaded(page);
    await page.waitForTimeout(1500);
    await watchPrograms(page); // before one comes into sight
    await page.evaluate(([x, z, nose]) => {
      const g = (window as any).__game;
      g.teleport(x, z, nose);
    }, [p.x - Math.cos(a) * 2.2, p.z - Math.sin(a) * 2.2, p.nose]);
    await loaded(page);
    await page.evaluate(() => (window as any).__game.advance(2));
    await page.waitForTimeout(1500); // the black after a jump across the map
    await page.screenshot({ path: `${OUT}/place-${p.id}.jpg`, type: 'jpeg', quality: 70 });
    const s = await page.evaluate(() => {
      const g = (window as any).__game;
      g.press('interact');
      g.advance(1.5);
      const c = g.player.car;
      const stood = { mode: g.player.mode, kind: c?.profile.id, depth: c?.depth, wheels: c?.wheelsOnGround() };
      g.setInput({ forward: 0.6 });
      let t = 0;
      let clear = Infinity; // metres from its middle to that of the nearest other vehicle, on the way in
      for (; t < 25 && c.swim < 1; t += 0.1) {
        g.advance(0.1);
        for (const o of g.player.cars()) if (o.car !== c) clear = Math.min(clear, Math.hypot(o.car.position().x - c.position().x, o.car.position().z - c.position().z));
      }
      g.setInput({});
      return { ...stood, clear: Math.min(999, Math.round(clear * 10) / 10), t: Math.round(t * 10) / 10, swim: c.swim };
    });
    await page.waitForTimeout(600); // the dip to black on getting in
    await page.screenshot({ path: `${OUT}/place-${p.id}-water.jpg`, type: 'jpeg', quality: 70 });
    console.log(p.id, JSON.stringify(s));
    // its own, and the shadow of kerbs; the world that came into sight on the way has others
    const built = await newPrograms(page);
    for (const line of built) console.log('PROGRAM', line);
    expect(built.filter((l) => /amphibian|propeller|position3 color4;|SHADOW of street solid/.test(l))).toEqual([]);
    expect(s).toMatchObject({ mode: 'car', kind: 'amphibian', depth: 0, wheels: 4, swim: 1 });
    expect(s.clear, 'nothing lies in the way').toBeGreaterThan(5);
  });
}
