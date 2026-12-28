// The finer car bodies (switch `ruhrsideCars`), to look at and to count: each car alone from two corners, a street with parked
// cars and traffic, the same at night. KINDS = which cars, OFF = parts to leave out (the picture before), SHOTS = folder.
import { expect, test, type Page } from '@playwright/test';
import { loaded } from './_driver';
import { newPrograms, watchPrograms } from './_programs';

/* eslint-disable @typescript-eslint/no-explicit-any */
const OUT = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
const TAG = process.env.TAG ?? (process.env.OFF ? 'before' : 'after');
const NEW = ['crossover', 'electric_car', 'family_van', 'high_roof', 'small_oldtimer', 'old_bus', 'crew_van', 'panel_van', 'parcel_van', 'motorhome', 'tow_truck', 'tanker', 'sweeper'];
const LIST = (process.env.KINDS ?? 'hatch,car_hatch_b,car_saloon_a,car_estate_b,car_suv_b').split(',');
test.use({ viewport: { width: 1920, height: 1080 } });

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${TAG}-${name}.jpg`, type: 'jpeg', quality: 88 });
};
/** Camera beside the car: metres to its right and ahead of its middle, height. */
const eye = (page: Page, right: number, ahead: number, up = 1.1, low = 0.55) =>
  page.evaluate(({ right, ahead, up, low }) => {
    const g = (window as any).__game;
    const [p, h] = [g.player.car.position(), g.player.getHeading()];
    const [s, c] = [Math.sin(h), Math.cos(h)];
    const y = g.world.standAt(p.x, p.z);
    g.freeCamera([p.x + right * c - ahead * s, y + up, p.z - right * s - ahead * c], [p.x, y + low, p.z]);
    g.advance(0.05);
  }, { right, ahead, up, low });
/** Shadows and reflections are not drawn in every picture, so one picture says little: the mean and the most of 48. */
const counts = (page: Page) =>
  page.evaluate(async () => {
    const g = (window as any).__game;
    const list: { triangles: number; calls: number }[] = [];
    for (let i = 0; i < 48; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const { triangles, calls } = g.state().renderer;
      list.push({ triangles, calls });
    }
    const mean = (k: 'triangles' | 'calls') => Math.round(list.reduce((n, v) => n + v[k], 0) / list.length);
    const { geometries, programs } = g.state().renderer;
    return { triangles: mean('triangles'), most: Math.max(...list.map((v) => v.triangles)), calls: mean('calls'), geometries, programs };
  });

test('the cars in the game', async ({ page }) => {
  test.setTimeout(800_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => (m.type() === 'error' || /models: could not|no finer body|WebGLProgram/.test(m.text())) && problems.push(m.text().slice(0, 400)));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/?start=schloss&as=player&weather=clear&off=blaulicht,cyclists,clock${process.env.OFF ? `,${process.env.OFF}` : ''}`);
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    g.advance(0.5);
    g.setPreset('day');
  });
  // a street of the old part of the town with many parked cars
  const road = await page.evaluate(() => {
    const g = (window as any).__game;
    const me = g.player.getPosition();
    let best: any = null;
    for (let dx = -400; dx <= 400; dx += 25) for (let dz = -400; dz <= 400; dz += 25) {
      const r = g.nearestRoad(me.x + dx, me.z + dz, { for: 'car', maxDistance: 12 });
      if (!r) continue;
      const n = g.parked.near(r.x, r.z, 28).length;
      if (!best || n > best.n) best = { x: r.x, z: r.z, heading: r.heading ?? 0, n };
    }
    return best;
  });
  console.log('street', JSON.stringify(road));
  await watchPrograms(page);
  for (const kind of LIST) {
    await page.evaluate(({ kind, road }) => {
      const g = (window as any).__game;
      g.player.swapCar(kind, road);
      g.player.placeCar(road.x, road.z, road.heading);
      if (g.player.mode === 'foot') g.player.enterVehicle(true);
      g.advance(0.6);
    }, { kind, road });
    await loaded(page);
    const far = /bus|motorhome/.test(kind) ? 2.6 : /lorry|fahrzeug|rettung|truck|tanker|sweeper|van|bike/.test(kind) ? 2 : 1; // the big ones from farther away
    await eye(page, -2.9 * far, 3.6 * far, 1.1 * far);
    for (let i = 0; i < 40 && !(await page.evaluate(() => (window as any).__game.player.cars()[0].view.fromFile)); i++) await page.waitForTimeout(250);
    // the fine shape comes a few pictures later
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(400);
      await page.evaluate(() => (window as any).__game.advance(0.05));
    }
    await shot(page, `${kind}-front`);
    await eye(page, 2.9 * far, -3.8 * far, 1.1 * far);
    await shot(page, `${kind}-rear`);
    console.log(kind, JSON.stringify(await counts(page)));
    for (const line of await newPrograms(page)) console.log(`  PROGRAM ${line}`);
  }
  await page.evaluate(() => (window as any).__game.freeCamera(null));
  for (const preset of ['day', 'night'] as const) {
    await page.evaluate((p) => {
      const g = (window as any).__game;
      g.setPreset(p);
      g.advance(8);
    }, preset);
    await loaded(page);
    await shot(page, `street-${preset}`);
    console.log(preset, JSON.stringify(await counts(page)));
  }
  expect(problems).toEqual([]);
});

test('nitro and a respray on every car', async ({ page }) => {
  test.setTimeout(800_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.routeWebSocket(/.*/, () => {});
  const url = `/?start=schloss&as=player&weather=clear&off=blaulicht,cyclists,clock,traffic,walkers${process.env.OFF ? `,${process.env.OFF}` : ''}`;
  const open = async (fresh: boolean) => {
    await page.goto(url);
    await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
    await page.evaluate((fresh) => {
      const g = (window as any).__game;
      g.start(fresh);
      g.holdTime(true);
      g.setPreset('dusk');
      g.advance(0.5);
    }, fresh);
    await loaded(page);
  };
  const cars = LIST.filter((k) => !/bus_12m|^car_|lorry|fahrzeug|rettung/.test(k)); // those one can own
  await open(true);
  // a saved game in which he owns them all, with the biggest bottle and a coat of paint
  await page.evaluate((kinds) => {
    const key = Object.keys(localStorage).find((k) => /save\.v1/.test(k) && localStorage.getItem(k)!.includes('"street"'))!;
    const save = JSON.parse(localStorage.getItem(key)!);
    save.street.owned = ['estate', ...kinds];
    save.street.tune = Object.fromEntries(kinds.map((k) => [k, { engine: 1, tyres: 0, brakes: 0, nitro: 3, paint: 'giftgruen', rims: 'gold' }]));
    localStorage.setItem(key, JSON.stringify(save));
  }, cars);
  await open(false);
  const start = await page.evaluate(() => {
    const g = (window as any).__game;
    const p = g.player.getPosition();
    let best: any = null;
    for (let dx = -300; dx <= 300; dx += 25) for (let dz = -300; dz <= 300; dz += 25) {
      const r = g.nearestRoad(p.x + dx, p.z + dz, { for: 'car', maxDistance: 12 });
      if (r && (!best || Math.hypot(dx, dz) < best.away)) best = { x: r.x, z: r.z, heading: r.heading ?? 0, away: Math.hypot(dx, dz) };
    }
    return best;
  });
  console.log('start', JSON.stringify(start));
  for (const kind of cars) {
    const now = await page.evaluate(({ kind, start }) => {
      const g = (window as any).__game;
      const id = `own-${kind}`;
      if (g.player.mode === 'car') g.player.placeCar(start.x, start.z, start.heading); // nobody gets out while it rolls
      g.advance(1);
      g.player.exitVehicle();
      g.player.addCar(kind, { x: start.x - Math.sin(start.heading) * 30, z: start.z - Math.cos(start.heading) * 30, heading: start.heading }, id);
      g.player.takeCar(id);
      for (const c of [...g.player.cars()]) if (c.id !== id) g.player.removeCar(c.id); // else he gets into the one he stands beside
      g.player.enterVehicle(true);
      g.player.placeCar(start.x, start.z, start.heading);
      g.advance(1);
      return g.player.cars()[0].id;
    }, { kind, start });
    expect(now, 'he sits in it').toBe(`own-${kind}`);
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(300);
      await page.evaluate(() => (window as any).__game.advance(0.05));
    }
    const blow = await page.evaluate(() => {
      const g = (window as any).__game;
      g.setInput({ forward: 1 });
      g.advance(1.2);
      g.hold('sprint', true);
      g.advance(0.6);
      const colours = new Set<string>();
      g.player.drawn().vehicle.root.traverse((o: any) => o.material?.userData?.ownPaint && colours.add(o.material.color.getHexString()));
      const rims = g.player.drawn().vehicle.wheels.filter((w: any) => { let own = false; w.traverse((o: any) => void (own ||= !!o.material?.userData?.ownRim)); return own; }).length;
      return { nitro: g.state().game.street.nitro, colours: [...colours], rims };
    });
    await eye(page, 2.2, -4.6, 1.0, 0.4);
    await shot(page, `nitro-${kind}`);
    await page.evaluate(() => {
      const g = (window as any).__game;
      g.hold('sprint', false);
      g.setInput(null);
      g.freeCamera(null);
      g.advance(0.3);
    });
    console.log('nitro', kind, now, JSON.stringify(blow));
    expect.soft(blow.nitro, `${kind}: nitro`).toMatchObject({ id: `own-${kind}`, on: true });
    if (!/loesch|rettung|sausage/.test(kind)) expect.soft(blow.colours, `${kind}: paint`).toContain('6cc417');
    expect.soft(blow.rims, `${kind}: rims`).toBe(4);
  }
  expect(problems).toEqual([]);
});

test('the bus in the street, and the new cars among the traffic', async ({ page }) => {
  test.setTimeout(800_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => /no finer body|no model for|WebGLProgram/.test(m.text()) && problems.push(m.text().slice(0, 400)));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/?start=schloss&as=player&weather=clear&off=blaulicht${process.env.OFF ? `,${process.env.OFF}` : ''}`);
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    g.setPreset('day');
    g.teleport(672, -1004);
  });
  await loaded(page);
  await watchPrograms(page);
  const found = await page.evaluate(async () => {
    const g = (window as any).__game;
    for (let i = 0; i < 500; i++) {
      g.advance(1);
      if (i % 20 === 0) await new Promise((r) => requestAnimationFrame(r));
      const me = g.player.getPosition();
      const v = g.traffic().ride.vehicles().find((o: any) => o.parts?.[0]?.id === 'bus' && Math.hypot(o.x - me.x, o.z - me.z) < 90);
      if (!v) continue;
      (window as any).__bus = v;
      return i;
    }
    return null;
  });
  console.log('a bus after', found, 's');
  expect(found, 'a bus of 12 m came').not.toBeNull();
  for (const [name, right, ahead, up, preset] of [['front', 4, 11, 1.9, 'day'], ['side', 9.5, 0.5, 1.8, 'day'], ['rear', -4, -11, 2.2, 'day'], ['far', 12, 70, 6, 'day'], ['night', 4, 11, 1.9, 'night']] as const) {
    await page.evaluate(({ right, ahead, up, preset }) => {
      const g = (window as any).__game;
      g.setPreset(preset);
      g.advance(0.05);
      const p = (window as any).__bus.parts[0];
      const [s, c] = [Math.sin(p.heading), Math.cos(p.heading)];
      g.freeCamera([p.x + right * c - ahead * s, p.y + up, p.z - right * s - ahead * c], [p.x, p.y + 1.5, p.z]);
      g.advance(0.05);
    }, { right, ahead, up, preset });
    await page.waitForTimeout(600);
    await shot(page, `street-bus-${name}`);
  }
  await page.evaluate(() => (window as any).__game.setPreset('day'));
  const seen = await page.evaluate(async (kinds) => {
    const g = (window as any).__game;
    const got: string[] = [];
    for (let i = 0; i < 400 && !got.length; i++) {
      g.advance(1);
      if (i % 20 === 0) await new Promise((r) => requestAnimationFrame(r));
      const me = g.player.getPosition();
      const v = g.traffic().sim.vehicles.find((o: any) => kinds.includes(o.kind?.id) && Math.hypot(o.x - me.x, o.z - me.z) < 120);
      if (!v) continue;
      got.push(v.kind.id);
      const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)];
      g.freeCamera([v.x + 3.5 * c - 7 * s, v.y + 1.7, v.z - 3.5 * s - 7 * c], [v.x, v.y + 0.8, v.z]);
      g.advance(0.05);
    }
    return got;
  }, NEW);
  console.log('a new car in the traffic', JSON.stringify(seen));
  await page.waitForTimeout(600);
  await shot(page, 'street-new');
  console.log('bus', JSON.stringify(await counts(page)));
  for (const line of await newPrograms(page)) console.log(`  PROGRAM ${line}`);
  expect(problems).toEqual([]);
});
