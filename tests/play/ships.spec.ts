// Ships on the Rhine (switch `ships`): they sail, and are solid for the player's boat and for a swimmer, and nobody comes to harm.
import { expect, test } from '@playwright/test';
import { loaded } from './_driver';

test('ships: under way, solid for a boat, a swimmer is taken aside, the stages go before high water', async ({ page }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('/?on=ships,fullWorld,swimming,crash,riverLevel,riverside');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 240_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    const p = g.ships.way.at(28300, -40);
    g.teleport(p.x, p.z, 0);
  });
  await loaded(page);
  const out = await page.evaluate(() => {
    const g = (window as any).__game;
    const { way } = g.ships;
    /** Puts a barge upstream-bound with its bow 25 m below the player and lets it come; where the player is against the hull all along. */
    const meet = (name: string, me: { x: number; z: number }, seconds: number, at: () => { x: number; y: number; z: number }) => {
      const s = way.nearest(me.x, me.z).s as number;
      const p = way.at(s + 80);
      g.ships.put(name, p.x, p.z, -1);
      let [deepest, rise, solid, last] = [-99, 0, false, [0, 0]];
      const y0 = at().y;
      const o0 = g.ships.state().find((q: any) => q.name === name);
      for (let i = 0; i < seconds * 4; i++) {
        g.advance(0.25);
        const o = g.ships.state().find((q: any) => q.name === name);
        const q = at();
        const [dx, dz] = [q.x - o.x, q.z - o.z];
        const across = Math.abs(dx * Math.cos(o.heading) - dz * Math.sin(o.heading));
        const along = Math.abs(-dx * Math.sin(o.heading) - dz * Math.cos(o.heading));
        last = [across, -dx * Math.sin(o.heading) - dz * Math.cos(o.heading)];
        // metres inside the straight part of the hull
        if (along < 35) deepest = Math.max(deepest, 5.7 - across);
        rise = Math.max(rise, Math.abs(q.y - y0));
        solid ||= o.solid;
      }
      const o1 = g.ships.state().find((q: any) => q.name === name);
      return { last, deepest, rise, solid, sailed: Math.hypot(o1.x - o0.x, o1.z - o0.z) / seconds };
    };
    const lane = way.at(28300, way.lane(28300, -1) + 2);
    g.teleport(lane.x, lane.z, 0);
    g.advance(1);
    const swam = g.player.wet.swims as boolean;
    const swimmer = meet('Änne', lane, 60, () => g.state().player.walker);
    const still = g.player.wet.swims as boolean;
    // a motor boat in the way, across the bow
    const b = way.at(27600, way.lane(27600, -1) + 2);
    g.teleport(b.x, b.z, 0);
    g.placeCar(b.x, b.z, 200);
    g.player.enterVehicle(true);
    g.player.swapCar('motorboat', { x: b.x, z: b.z, heading: 1 });
    g.advance(1);
    const kind = g.state().player.car.kind as string;
    const boat = meet('Drei Brüder', b, 60, () => g.player.car.position());
    const after = { mode: g.player.mode as string, up: g.state().player.car.up as number, damage: g.player.car.damage ?? null };

    // at full throttle into the side of a barge, on and on, and off again
    const name = 'Ruhrgold';
    const p = way.at(25900); // nobody close ahead for whom it would slow down
    g.ships.put(name, p.x, p.z, -1);
    g.advance(0.1);
    const barge = () => g.ships.state().find((q: any) => q.name === name);
    /** Metres of the boat's middle to the barge's middle line, and forward of its middle. */
    const from = () => {
      const [o, q] = [barge(), g.player.car.position()];
      const [dx, dz] = [q.x - o.x, q.z - o.z];
      return { across: Math.abs(dx * Math.cos(o.heading) - dz * Math.sin(o.heading)), along: -dx * Math.sin(o.heading) - dz * Math.cos(o.heading) };
    };
    const o0 = barge();
    const start = { x: o0.x - Math.cos(o0.heading) * 45, z: o0.z + Math.sin(o0.heading) * 45 };
    g.teleport(start.x, start.z, 0);
    g.player.swapCar('motorboat', { ...start, heading: Math.atan2(-(o0.x - start.x), -(o0.z - start.z)) });
    g.advance(0.2);
    const y0 = g.player.car.position().y as number;
    const ram = { nearest: 99, fastest: 0, blow: 0, rise: 0, up: 1, pushed: 0, trace: [] as string[] };
    let before = 0;
    for (let i = 0; i < 250; i++) {
      const [o, q] = [barge(), g.player.car.position()];
      const [h, v] = [g.player.getHeading(), g.player.getSpeed()];
      const err = Math.atan2(-(o.x - q.x), -(o.z - q.z)) - h;
      g.setInput({ forward: 1, right: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(err), Math.cos(err)) * 2)) });
      g.advance(0.1);
      const { across, along } = from();
      if (Math.abs(along) < 35) ram.nearest = Math.min(ram.nearest, across);
      ram.fastest = Math.max(ram.fastest, v);
      ram.blow = Math.max(ram.blow, before - v);
      if (across < 9.5) ram.pushed += 0.1;
      before = v;
      ram.rise = Math.max(ram.rise, Math.abs(g.player.car.position().y - y0));
      ram.up = Math.min(ram.up, g.state().player.car.up);
      if (i % 25 === 0) ram.trace.push(`${across.toFixed(1)} ${along.toFixed(1)} ${v.toFixed(1)}`);
    }
    const o1 = barge();
    const sailed = Math.hypot(o1.x - o0.x, o1.z - o0.z) / 25;
    for (let i = 0; i < 80; i++) (g.setInput({ forward: -1, right: 0 }), g.advance(0.1));
    g.setInput(null);
    const rammed = { ...ram, sailed, off: from().across, mode: g.player.mode as string, dead: g.state().player.car.dead ?? null, crash: g.crash() };

    // from mark I on pontoons and gangways are away; the gate stays on the quay until that is under water
    g.teleport(-6684, -8372, 0);
    const levels: Record<string, unknown> = {};
    for (const rise of [0, 3, 3.5, 4.8, 0]) {
      g.river.set(rise);
      g.advance(1);
      g.freeCamera([-6676, 38.5, -8405], [-6708, 31, -8350]);
      g.advance(0.1);
      levels[`${Object.keys(levels).length}: ${rise}`] = g.ships.stages().find((q: any) => q.id === 'altstadt');
    }
    return { rammed, levels, swam, still, swimmer, kind, boat, ...after };
  });
  console.log(JSON.stringify(out));
  expect(out.swam && out.still).toBe(true);
  expect(out.kind).toBe('motorboat');
  for (const o of [out.swimmer, out.boat]) {
    expect(o.solid).toBe(true);
    expect(o.sailed).toBeGreaterThan(2);
    expect(o.sailed).toBeLessThan(3);
    // not run over: out of the hull's way in the end, and never inside it
    expect(o.last[0]).toBeGreaterThan(5.5);
    expect(o.deepest).toBeLessThan(0.6);
    expect(o.deepest).toBeGreaterThan(-20);
    expect(o.rise).toBeLessThan(1.5);
  }
  // the boat met the hull, was stopped by it, went neither into it nor under it, and got away again
  expect(out.rammed.fastest).toBeGreaterThan(4);
  expect(out.rammed.nearest).toBeGreaterThan(5.7);
  expect(out.rammed.nearest).toBeLessThan(9);
  expect(out.rammed.pushed).toBeGreaterThan(2);
  expect(out.rammed.up).toBeGreaterThan(0.6);
  expect(out.rammed.rise).toBeLessThan(1.5);
  expect(out.rammed.sailed).toBeGreaterThan(1.8);
  expect(out.rammed.off).toBeGreaterThan(out.rammed.nearest + 2);
  expect(out.rammed.mode).toBe('car');
  const there = { id: 'altstadt', away: false, gangway: true, gate: true };
  expect(out.levels).toEqual({ '0: 0': there, '1: 3': there, '2: 3.5': { ...there, away: true, gangway: false }, '3: 4.8': { ...there, away: true, gangway: false, gate: false }, '4: 0': there });
  expect(out.mode).toBe('car');
  expect(out.up).toBeGreaterThan(0.7);
  expect(errors).toEqual([]);
});
