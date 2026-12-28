// The underground (switch `underground`): down the stairs from the street, along the platform, and through the tube on a train.
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';

const OUT = process.env.RIG_OUT ?? 'test-results';

for (const [hall, station] of ['Heinrich-Heine-Allee', 'Oststraße', 'Steinstraße/Königsallee', 'Hauptbahnhof', 'Nordstraße', 'Victoriaplatz/Klever Straße', 'Oberbilk S', 'Oberbilker Markt/Warschauer Straße', 'Ellerstraße', 'Handelszentrum/Moskauer Straße', 'Kettwiger Straße'].entries()) test(`underground: down on foot at ${station}, a train comes, he rides through the tube`, async ({ page }) => {
  test.setTimeout(840_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?on=underground,street,rails,railRide,traffic,fullWorld,stations,streetKit,clock');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
  const plan = await page.evaluate((station) => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    const s = g.underground.halls.find((h: any) => h.s.name === station).s;
    const at = (t: number, u: number) => ({ x: s.x + s.dx * t - s.dz * u, z: s.z + s.dz * t + s.dx * u });
    const end = (f: any, k: 'a' | 'b', d: number) => {
      const v = k === 'a' ? f.a - Math.sign(f.b - f.a) * d : f.b + Math.sign(f.b - f.a) * d;
      const m = (f.m0 * 2 + f.m1) / 3;
      return f.axis === 't' ? at(v, m) : at(m, v);
    };
    const street = s.stairs.filter((f: any) => f.street).map((f: any) => ({ top: end(f, 'b', 3), head: end(f, 'b', 0), foot: end(f, 'a', 1.5), low: f.low, high: f.high }))
      .concat((s.ways ?? []).map(([t0, u0, y, t1, u1]: number[]) => ({ top: at(t0! + Math.sign(t0! - t1!) * 8, u0!), head: at(t0!, u0!), foot: at(t1!, u1!), low: s.floor, high: y })));
    const p = s.levels.flatMap((l: any) => l.platforms.map((q: any) => ({ rail: l.rail, ...at(l.t[0] + 6, q.u[0] + 1.1), far: at(l.t[1], q.u[0] + 1.1), mid: at(0, q.u[0] + 1) })));
    const teleport = street[0].top;
    g.teleport(teleport.x, teleport.z, 0);
    return { street, p, foyer: s.floor, hall: s.ways && [[60, 2, -60, 2], [-30, -2, 60, -2], [108, 0, 131, 8]].map(([a, b, c, d]) => ({ ...at(a!, b!), to: at(c!, d!) })) };
  }, station);
  await loaded(page);
  await page.waitForFunction(() => { const g = (window as any).__game; g.advance(0.1); return g.underground.state().halls.length > 0; }, null, { timeout: 60_000, polling: 300 });
  const deg = (a: { x: number; z: number }, b: { x: number; z: number }) => (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180) / Math.PI;
  const shot = async (name: string) => { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${hall}-${name}.jpg`, type: 'jpeg', quality: 72 }); };
  /** On foot, by his own keys. */
  const walk = (to: { x: number; z: number }) => page.evaluate((to) => {
    const g = (window as any).__game;
    const me = () => g.player.walker.curr;
    for (let i = 0; i < 300 && Math.hypot(to.x - me().x, to.z - me().z) > 0.5; i++) {
      g.setCamera({ compassDeg: (Math.atan2(to.x - me().x, -(to.z - me().z)) * 180) / Math.PI });
      g.setInput({ forward: 1, right: 0 });
      g.advance(0.1);
    }
    g.setInput(null);
    return { ...me(), left: Math.hypot(to.x - me().x, to.z - me().z) };
  }, to);
  const put = (at: { x: number; z: number }, y: number, compassDeg: number, pitch = 0.1) => page.evaluate(({ at, y, compassDeg, pitch }) => {
    const g = (window as any).__game;
    g.player.walker.place(at.x, at.z, 0, y);
    g.setCamera({ compassDeg, pitch, distance: 4 });
    for (let i = 0; i < 12; i++) g.advance(0.1);
    return { ...g.player.walker.curr };
  }, { at, y, compassDeg, pitch });

  // every stair from the street, from outside and down
  const feet: number[] = [];
  for (const [i, q] of plan.street.entries()) {
    await page.evaluate(({ q, d }) => { const g = (window as any).__game; g.teleport(q.top.x, q.top.z, d); g.setCamera({ compassDeg: d, pitch: 0.35, distance: 8 }); g.advance(0.5); }, { q, d: deg(q.top, q.foot) });
    await loaded(page);
    await shot(`street-${i}`);
    const end = await walk(q.foot);
    feet.push(end.y - q.low);
    if (i < 2) await shot(`foot-${i}`);
    console.log(`stair ${i}: ${JSON.stringify(end)}, floor ${q.low}`);
  }
  // hall and platforms
  const f = plan.street[0].foot;
  await put(f, plan.foyer, deg(f, plan.p[0].mid));
  await shot('foyer');
  if (plan.hall) for (const [i, q] of plan.hall.entries()) {
    await put(q, plan.foyer, deg(q, q.to));
    await shot(`hall-${i}`);
  }
  const on: number[] = [];
  for (const [i, q] of plan.p.entries()) {
    on.push((await put(q, q.rail + 1, deg(q, q.far))).y - q.rail - 0.95);
    await shot(`platform-${i}`);
  }
  // a train comes and stops; he stands before its third body
  await page.evaluate(() => (window as any).__game.events.on('hint.show', (h: any) => ((window as any).__hint = h.text)));
  const came = await page.evaluate(({ q }) => {
    const { rail } = q;
    const g = (window as any).__game;
    g.player.walker.place(q.mid.x, q.mid.z, 0, rail + 1);
    for (let i = 0; i < 6000; i++) {
      g.advance(0.1);
      const v = g.traffic().trains().find((o: any) => Math.abs(o.y - rail) < 1 && o.staying > 15 && o.boxes().some((b: any) => Math.hypot(b.x - q.mid.x, b.z - q.mid.z) < 20));
      if (!v) continue;
      const b = v.boxes()[2];
      const side = v.service.stops[0]?.side === 'left' ? -1 : 1;
      for (const s of [side, -side]) {
        const off = (b.halfWidth + 1.1) * s;
        g.player.walker.place(b.x + Math.cos(b.heading) * off, b.z - Math.sin(b.heading) * off, 0, rail + 1);
        for (let k = 0; k < 3; k++) g.advance(0.1);
        if (Math.abs(g.player.walker.curr.y - rail - 0.95) < 0.2) break;
      }
      g.setCamera({ compassDeg: (-b.heading * 180) / Math.PI, pitch: 0.12, distance: 5 });
      return { line: `${v.service.line} ${v.service.to}`, y: v.y, seconds: i / 10, me: { ...g.player.walker.curr } };
    }
    return null;
  }, { q: plan.p.at(-1) });
  await shot('train');
  const hint = await page.evaluate(() => (window as any).__hint);
  console.log('train', JSON.stringify(came), hint);
  // the key asks whether he rides or drives, and then where to: the first answer each time
  for (let i = 0; i < 4 && !(await page.evaluate(() => !!(window as any).__game.player.mover)); i++) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(400);
    await page.evaluate(() => (window as any).__game.advance(0.1));
    if (i === 0) await shot('list');
  }
  const aboard = { mover: await page.evaluate(() => !!(window as any).__game.player.mover) };
  const ride: { x: number; y: number; z: number }[] = [];
  const calls = new Set<string>();
  for (let i = 0; i < 12; i++) {
    ride.push(await page.evaluate(() => { const g = (window as any).__game; g.advance(8); return { ...g.player.walker.curr }; }));
    calls.add(await page.evaluate(() => document.getElementById('ride-plate')?.textContent ?? ''));
    if (i === 7) await page.keyboard.press('KeyV');
    if (i > 2 && i < 9) await shot(`ride-${i}`);
  }
  console.log('ride', ride.map((r) => `${r.x.toFixed(0)},${r.y.toFixed(1)},${r.z.toFixed(0)}`).join(' '));
  console.log('plate', [...calls].join(' | '));
  console.log('state', JSON.stringify(await page.evaluate(() => { const g = (window as any).__game; return { under: g.underground.state(), renderer: g.state().renderer }; })));
  expect(errors).toEqual([]);
  for (const d of feet) expect(Math.abs(d)).toBeLessThan(0.3);
  for (const d of on) expect(Math.abs(d)).toBeLessThan(0.15);
  expect(came).not.toBeNull();
  expect(aboard.mover).toBe(true);
});

for (const station of ['Steinstraße/Königsallee', 'Hauptbahnhof', 'Nordstraße', 'Victoriaplatz/Klever Straße', 'Oberbilk S']) test(`underground parts: every kind of stair, the lift by its key, and the signals at ${station}`, async ({ page }) => {
  test.setTimeout(840_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?on=underground,street,rails,railRide,traffic,fullWorld,stations,streetKit,clock');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 300_000 });
  const name = station.slice(0, 5);
  const shot = async (what: string) => { await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/${name}-${what}.jpg`, type: 'jpeg', quality: 72 }); };
  const s = await page.evaluate((station) => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    g.events.on('hint.show', (h: any) => ((window as any).__hint = h.text));
    const { x, z, dx, dz, floor, stairs, lifts, levels } = g.underground.halls.find((h: any) => h.s.name === station).s;
    g.teleport(x, z, 0);
    return { x, z, dx, dz, floor, stairs, lifts, levels };
  }, station);
  await loaded(page);
  await page.waitForFunction(() => { const g = (window as any).__game; g.advance(0.1); return g.underground.state().halls.length > 0; }, null, { timeout: 60_000, polling: 300 });
  /** At t, u and that height, looking to another place of the station. */
  const look = (from: number[], to: number[], pitch = 0.1) => page.evaluate(({ s, from, to, pitch }) => {
    const g = (window as any).__game;
    const at = ([t, , u]: number[]) => ({ x: s.x + s.dx * t! - s.dz * u!, z: s.z + s.dz * t! + s.dx * u! });
    const [a, b] = [at(from), at(to)];
    if (Math.hypot(a.x - g.player.walker.curr.x, a.z - g.player.walker.curr.z) > 60) g.teleport(a.x, a.z, 0);
    g.player.walker.place(a.x, a.z, 0, from[1]);
    g.setCamera({ compassDeg: (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180) / Math.PI, pitch, distance: 4 });
    for (let i = 0; i < 8; i++) g.advance(0.1);
    return g.player.walker.curr.y - from[1]!;
  }, { s, from, to, pitch });
  const on = (f: any, k: 'a' | 'b', d: number) => {
    const v = k === 'a' ? f.a - Math.sign(f.b - f.a) * d : f.b + Math.sign(f.b - f.a) * d;
    const m = (f.m0 + f.m1) / 2;
    return f.axis === 't' ? [v, k === 'a' ? f.low : f.high, m] : [m, k === 'a' ? f.low : f.high, v];
  };
  const off: Record<string, number> = {};
  const inner = s.stairs.filter((f: any) => !f.street);
  const seen = [...inner.filter((f: any) => f.high - f.low > 8).slice(0, 1), ...s.stairs.filter((f: any) => f.half), ...s.stairs.filter((f: any) => f.trains).filter((_: any, i: number) => [0, 3, 6, 9, 12].includes(i)), ...inner.slice(0, 1)];
  for (const [i, f] of seen.entries()) {
    off[`foot ${i}`] = await look(on(f, 'a', 1.6), on(f, 'b', 0), 0);
    await shot(`stair-${i}-foot`);
    off[`head ${i}`] = await look(on(f, 'b', f.trains ? 0.8 : 1), on(f, f.trains ? 'b' : 'a', f.trains ? 20 : 0), 0.15);
    // at the main station more steps follow up to the railway's platform (src/world/stations/): 0.8 m on he is 0.43 m higher
    if (f.trains && station === 'Hauptbahnhof') off[`head ${i}`]! -= 0.43;
    await loaded(page);
    await shot(`stair-${i}-head`);
  }
  console.log('stairs', JSON.stringify(off));
  // signals at the end of the platform, until one is red and until one is green
  const l = s.levels[0];
  const p = l.platforms[0];
  for (const [i, end] of [1, 0].entries()) {
    const k = p.edges.length ? p.edges[end ? p.edges.length - 1 : 0] : p.u;
    await look([l.t[end] - (end ? 3 : -3), l.rail + 0.95, (end ? k[1] : k[0]) + (end ? -1 : 1)], [l.t[end] + (end ? 25 : -25), 0, end ? k[1] + 1 : k[0] - 1], 0.02);
    await shot(`signal-${i}`);
  }
  const reds = await page.evaluate(() => {
    const g = (window as any).__game;
    let most = 0;
    let near = false;
    for (let i = 0; i < 1800 && !near; i++) {
      g.advance(0.2);
      const red = [...g.traffic().tunnelRed()].map((q: any) => q.split(' ').map(Number));
      most = Math.max(most, red.length);
      const me = g.player.walker.curr;
      near = i > 100 && red.some(([x, z]) => Math.hypot(x - me.x, z - me.z) < 14);
    }
    for (let i = 0; i < 20; i++) g.advance(0.1);
    return most;
  });
  console.log('red signals at one time', reds);
  await shot('signal-red');
  // the lift by its key
  const lift = s.lifts[0];
  let rode: any = null;
  if (lift) {
    for (const side of [1, -1]) {
      await look([lift.t + side * 1.6, lift.doors[0], lift.u], [lift.t, 0, lift.u], 0.1);
      if (/Aufzug/.test((await page.evaluate(() => (window as any).__hint)) ?? '')) break;
    }
    const hint = await page.evaluate(() => (window as any).__hint);
    await shot('lift-0');
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(400);
    await page.evaluate(() => (window as any).__game.advance(0.1));
    if (lift.doors.length > 2) {
      await shot('lift-list');
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(400);
    }
    for (let i = 1; i <= 34; i++) {
      await page.evaluate(() => (window as any).__game.advance(0.6));
      if ([1, 2, 3, 4, 6, 9, 12, 15, 17, 18, 34].includes(i)) await shot(`lift-${i}`);
    }
    rode = { hint, doors: lift.doors, y: await page.evaluate(() => (window as any).__game.player.walker.curr.y), mover: await page.evaluate(() => !!(window as any).__game.player.mover) };
  }
  console.log('lift', JSON.stringify(rode));
  expect(errors).toEqual([]);
  for (const [k, v] of Object.entries(off)) expect(Math.abs(v), k).toBeLessThan(0.25);
  expect(reds).toBeGreaterThan(0);
  if (rode) {
    expect(rode.mover).toBe(false);
    expect(Math.abs(rode.y - rode.doors[0])).toBeGreaterThan(3);
  }
});
