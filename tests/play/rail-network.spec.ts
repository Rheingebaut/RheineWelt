// The rail network in the running game: one gets into an S8 with the player's key, it runs across the town and halts at every
// stop; a 707 runs to its end at Unterrath and comes back. SHOTS=<folder> keeps pictures.
import { expect, test, type Page } from '@playwright/test';
import { loaded } from './_driver';

/** As `open` of the driver, but from the default start: the run needs only the city, not the south. */
async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('/?as=player&off=clock');
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 240_000 });
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
    g.advance(0.5);
  });
  return problems;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const shot = async (page: Page, name: string): Promise<void> => {
  await page.waitForTimeout(900);
  const dir = process.env.SHOTS ?? process.env.RIG_OUT;
  if (dir) await page.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 80 });
};

/** Waits at a place until a train of this line stands there, and keeps it from being taken away. */
const waitFor = async (page: Page, at: { x: number; z: number }, line: string, to: string): Promise<string> => {
  await page.evaluate((p) => (window as any).__game.teleport(p.x, p.z), at);
  // a slow machine takes longer than one wait for a part of the town it has not seen
  for (let i = 0; i < 6 && !(await page.evaluate((p) => (window as any).__game.world.isLoaded(p.x, p.z), at)); i++) await loaded(page);
  await loaded(page);
  return page.evaluate(async ({ line, to }) => {
    const g = (window as any).__game;
    for (let i = 0; i < 900; i++) {
      g.advance(1);
      const me = g.player.getPosition();
      const v = g.traffic().trains().find((o: any) => o.line.ref === line && o.line.to === to && o.staying > 3 && o.away(me.x, me.z) < 250);
      if (v) {
        (window as any).__train = v;
        return `${v.display}, came after ${i} s`;
      }
    }
    throw new Error(`no ${line} to ${to} came; there are ${JSON.stringify(g.traffic().trains().map((t: any) => t.display))}, he at ${JSON.stringify(g.player.getPosition())}, loaded ${g.world.isLoaded(g.player.getPosition().x, g.player.getPosition().z)}, ${JSON.stringify(g.world.stream?.stats())}`);
  }, { line, to });
};

/** Stands him off the train's side (`side` 1 = right of travel) or before its front, looking at it. */
const look = async (page: Page, ahead: number, side: number, body = 0) => {
  await page.evaluate(({ ahead, side, body }) => {
    const g = (window as any).__game;
    const t = (window as any).__train;
    const b = t.boxes()[body];
    const [fx, fz] = [-Math.sin(b.heading), -Math.cos(b.heading)];
    const front = { x: b.x + fx * b.halfLength, z: b.z + fz * b.halfLength };
    const at = { x: front.x + fx * ahead - fz * side, z: front.z + fz * ahead + fx * side };
    const compass = (Math.atan2(front.x - at.x, -(front.z - at.z)) * 180) / Math.PI;
    g.teleport(at.x, at.z, compass, b.y + 1.5);
    g.setCamera({ compassDeg: compass, pitch: 0.02, firstPerson: true });
    g.advance(0.05);
  }, { ahead, side, body });
};

/** Lets the train run to the end of its way; returns the stops it halted at and the longest it stood elsewhere. */
const toTheEnd = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__game;
    const t = (window as any).__train;
    t.carries = true; // not taken away while nobody is near
    const halts: string[] = [];
    let [stuck, worst, where, seconds] = [0, 0, '', 0];
    for (; seconds < 2400 && t.path.length - t.end > 30; seconds++) {
      g.advance(1);
      const stop = t.line.stops.find((s: any) => Math.abs(s.s + t.kind.length / 2 - t.end) < 12);
      if (t.v < 0.2 && stop && halts.at(-1) !== stop.name) halts.push(stop.name);
      stuck = t.v < 0.2 && !stop ? stuck + 1 : 0;
      if (stuck > worst) [worst, where] = [stuck, `${t.reason} at ${t.x.toFixed(0)}, ${t.z.toFixed(0)}`];
    }
    t.carries = false;
    return { halts, worst, where, seconds, left: t.path.length - t.end, stops: t.line.stops.map((s: any) => s.name) };
  });

test('the S8 from one edge to the other', async ({ page }) => {
  test.setTimeout(840_000);
  const problems = await open(page);
  console.log(await waitFor(page, { x: -159, z: -7479 }, 'S8', 'Mönchengladbach'));
  await look(page, 8, -5);
  await shot(page, 's8-1-gerresheim-board');
  await look(page, -20, -8, 1);
  await shot(page, 's8-2-gerresheim-platform');
  // in with the player's own key: beside the second coach, on the platform's side
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.events.on('hint.show', (h: any) => ((window as any).__hint = h.text));
    const t = (window as any).__train;
    const b = t.boxes()[1];
    const side = t.line.stops.find((s: any) => s.name.includes('Gerresheim'))?.side === 'left' ? -1 : 1;
    const off = (b.halfWidth + 1.3) * side;
    g.teleport(b.x + Math.cos(b.heading) * off, b.z - Math.sin(b.heading) * off, undefined, b.y + 0.8);
    g.setCamera({ firstPerson: false });
    t.staying = 30;
    g.advance(0.2);
    g.holdTime(false);
  });
  await page.waitForFunction(() => String((window as any).__hint).includes('einsteigen'), null, { timeout: 15_000 });
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyE'); // to ride along
  await shot(page, 's8-3-stops-to-choose');
  await page.keyboard.press('KeyE'); // "Einfach mitfahren": the train goes on
  await page.waitForTimeout(400);
  const boarded = await page.evaluate(() => !!(window as any).__train.carries);
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.holdTime(true);
    g.player.mover?.stop();
    g.advance(0.5);
  });
  const run = await toTheEnd(page);
  console.log('S8', JSON.stringify(run));
  for (const [name, at] of [['bilk', { x: -6340, z: -6297 }], ['hamm', { x: -8826, z: -6682 }]] as const) {
    console.log(await waitFor(page, at, 'S8', 'Mönchengladbach'));
    await look(page, -25, -9, 1);
    await shot(page, `s8-4-${name}`);
  }
  expect(boarded).toBe(true);
  const from = run.stops.indexOf('Düsseldorf-Gerresheim');
  expect(run.halts.filter((h: string) => run.stops.indexOf(h) > from)).toEqual(run.stops.slice(from + 1));
  expect(run.worst, run.where).toBeLessThan(90);
  expect(problems).toEqual([]);
});

test('the 707 to Unterrath, and back', async ({ page }) => {
  test.setTimeout(840_000);
  const problems = await open(page);
  console.log(await waitFor(page, { x: -7949, z: -6874 }, '707', 'Unterrath S'));
  await look(page, 6, 2.2);
  await shot(page, '707-1-board');
  await look(page, -12, 7, 2);
  await shot(page, '707-2-side');
  const run = await toTheEnd(page);
  console.log('707', JSON.stringify(run));
  // beside the end it changes ends and comes back
  await page.evaluate(() => (window as any).__game.teleport(-6263, -12950));
  await loaded(page);
  const back = await page.evaluate(() => {
    const g = (window as any).__game;
    for (let i = 0; i < 240; i++) {
      g.advance(1);
      const t = g.traffic().trains().find((o: any) => o.line.ref === '707' && o.line.to === 'Medienhafen' && o.away(-6263, -12970) < 120);
      if (t) return `${t.display} at ${t.x.toFixed(0)}, ${t.z.toFixed(0)} after ${i} s`;
    }
    return null;
  });
  console.log('back', back);
  expect(run.halts.length).toBeGreaterThan(run.stops.length - 4);
  expect(run.worst, run.where).toBeLessThan(120);
  expect(back).not.toBeNull();
  expect(problems).toEqual([]);
});

test('the face of a tram', async ({ page }) => {
  const problems = await open(page);
  console.log(await waitFor(page, { x: -7949, z: -6874 }, '707', 'Unterrath S'));
  // in the carriageway before it, head on: line, end stop and the fleet number
  await page.evaluate(() => ((window as any).__train.carries = true)); // or the jump takes it away
  await look(page, 8, 0.8);
  await shot(page, '707-3-face');
  expect(problems).toEqual([]);
});
