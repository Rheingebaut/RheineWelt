// The animals of the town (switch `animals`), as a player gets them: who is where by day, in June and in December, a picture of
// each kind, a car driven into a herd, and no shader built on the way. ONLY=<scene> for one of them; SHOTS=<folder>.
import { expect, test, type Page } from '@playwright/test';
import { loaded } from './_driver';
import { newPrograms, watchPrograms } from './_programs';

/* eslint-disable @typescript-eslint/no-explicit-any */
const JUNE = '2006-06-14';
const DECEMBER = '2005-12-27';
interface Scene { name: string; x: number; z: number; who: string[]; day?: string; hour?: number; far?: number; up?: number }
const SCENES: Scene[] = [
  { name: 'sheep', x: -7177, z: -8395, who: ['sheep'], far: 7 },
  { name: 'cows', x: -7359, z: -9985, who: ['cow'], far: 8 },
  { name: 'horses', x: -7159, z: -8636, who: ['horse'], far: 7, day: DECEMBER, hour: 13 },
  { name: 'farm-turkey', x: -6761, z: -2294, who: ['turkey', 'hen', 'rooster'], far: 3.5 },
  { name: 'farm-geese', x: -2019, z: -5014, who: ['goose', 'hen'], far: 3.5 },
  { name: 'farm-ducks', x: -8682, z: -6414, who: ['duck'], far: 3 },
  { name: 'goats', x: -1663, z: -10740, who: ['goat', 'billy', 'pygmy'], far: 5 },
  { name: 'blacknose', x: -1356, z: -10940, who: ['blacknose', 'heath'], far: 5 },
  { name: 'deer', x: -1400, z: -10770, who: ['doe', 'buck'], far: 9, day: DECEMBER, hour: 13 },
  { name: 'rabbits', x: -6643, z: -7711, who: ['rabbit'], hour: 21, far: 3 },
  { name: 'dog-ground', x: -2550, z: -10294, who: ['shepherd', 'collie', 'labrador', 'russell'], far: 4 },
  { name: 'statue', x: -7966, z: -11740, who: ['statue'], day: DECEMBER, hour: 13, far: 4 },
  { name: 'swans', x: -6702, z: -7696, who: ['swan', 'mallard', 'coot'], far: 5, day: DECEMBER, hour: 13 },
  { name: 'geese-rhine', x: -7100, z: -8100, who: ['goose', 'mallard'], far: 6, day: DECEMBER, hour: 12 },
  { name: 'gulls', x: -6900, z: -8300, who: ['gull'], far: 5, day: DECEMBER, hour: 12 },
  { name: 'crows', x: -7359, z: -9985, who: ['crow'], far: 4, day: DECEMBER, hour: 12 },
];

const begin = async (page: Page, more = ''): Promise<string[]> => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 600)); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/?as=player${more}`);
  await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 400_000 });
  console.log(`warm-up: ${JSON.stringify(await page.evaluate(() => (window as any).__game.warmUp()))}`);
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.start(true);
    g.holdTime(true);
  });
  await loaded(page);
  await watchPrograms(page);
  return errors;
};

test('each kind is at its place', async ({ page }) => {
  test.setTimeout(1_500_000);
  const errors = await begin(page);
  const shots = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
  const missing: string[] = [];
  for (const s of SCENES.filter((k) => !process.env.ONLY || process.env.ONLY.split(',').includes(k.name))) {
    await page.evaluate(({ s, june }) => {
      const g = (window as any).__game;
      g.freeCamera(null);
      g.setDate(s.day ?? june, s.hour ?? 14);
      g.teleport(s.x, s.z, 0);
    }, { s, june: JUNE });
    await loaded(page);
    const seen = await page.evaluate(async ({ s }) => {
      const g = (window as any).__game;
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      const all = () => {
        const a = g.animals();
        return [...a.animals.filter((k: any) => !k.away), ...a.water.map((k: any) => ({ ...k, y: null })), ...(a.statue ? [{ ...a.statue, species: 'statue' }] : []), ...a.flocks.map((k: any) => ({ species: k.sort, x: k.x, z: k.z, y: null }))];
      };
      for (let i = 0; i < 700; i++) {
        g.advance(0.1);
        await frame();
        if (i > 30 && s.who.every((w: string) => all().some((k: any) => k.species === w))) break;
      }
      const out: any[] = [];
      const here = g.animals();
      for (const w of s.who) {
        const me = g.player.getPosition();
        const list = all().filter((k: any) => k.species === w).sort((a: any, b: any) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
        out.push({ who: w, n: list.length, at: list[0] ?? null });
      }
      return { out, drawn: here.drawn, files: here.files, dogs: here.dogs, water: here.water.length, pens: here.pens.map((p: any) => `${p.herd[0]} ${p.there}/${p.herd.length} ${p.room === null ? 'not looked at' : `${Math.round(p.room)} m2`}`) };
    }, { s });
    console.log(`${s.name}: ${JSON.stringify(seen)}`);
    for (const o of seen.out) {
      if (!o.at) {
        missing.push(`${s.name}: ${o.who}`);
        continue;
      }
      await page.evaluate(async ({ o, far }) => {
        const g = (window as any).__game;
        const y = o.at.y ?? g.groundAt?.(o.at.x, o.at.z) ?? g.world.standAt(o.at.x, o.at.z);
        g.freeCamera([o.at.x + far * 0.8, y + 1.2 + far * 0.12, o.at.z + far * 0.6], [o.at.x, y + 0.4, o.at.z]);
        for (let i = 0; i < 6; i++) {
          g.advance(0.1);
          await new Promise((r) => requestAnimationFrame(r));
        }
      }, { o, far: s.far ?? 6 });
      await page.waitForTimeout(1200); // the coats come in
      await page.screenshot({ path: `${shots}/${s.name}-${o.who}.jpg`, type: 'jpeg', quality: 80 });
    }
  }
  const built = await newPrograms(page);
  console.log(`programs: ${JSON.stringify(built)}`);
  console.log(`missing: ${missing.join('; ')}`);
  expect.soft(errors).toEqual([]);
  expect.soft(built).toEqual([]);
  expect(missing).toEqual([]);
});

test('nobody is run over', async ({ page }) => {
  test.setTimeout(900_000);
  const errors = await begin(page);
  await page.evaluate((day) => {
    const g = (window as any).__game;
    g.setDate(day, 14);
    g.player.enterVehicle(true);
    g.placeCar(-7177, -8420, 180);
  }, JUNE);
  await loaded(page);
  const out = await page.evaluate(async () => {
    const g = (window as any).__game;
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    for (let i = 0; i < 60; i++) {
      g.advance(0.25);
      await frame();
    }
    const before = g.animals().animals.filter((a: any) => a.species === 'sheep').length;
    let closest = 99;
    let ran = 0;
    for (let i = 0; i < 240; i++) {
      const p = g.player.getPosition();
      const list = g.animals().animals.filter((a: any) => !a.away);
      const next = list.filter((a: any) => a.species === 'sheep').sort((a: any, b: any) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      for (const a of list) if (Math.abs(g.player.getSpeed()) > 1) closest = Math.min(closest, Math.hypot(a.x - p.x, a.z - p.z));
      ran += list.filter((a: any) => a.mode === 'walk').length ? 1 : 0;
      let turn = 0;
      if (next) {
        const h = g.player.getHeading();
        const to = Math.atan2(-(next.x - p.x), -(next.z - p.z));
        turn = Math.max(-1, Math.min(1, -2 * Math.atan2(Math.sin(to - h), Math.cos(to - h))));
      }
      g.setInput({ forward: 1, right: turn, run: false, jump: false, handbrake: false });
      g.advance(0.1);
      await frame();
    }
    g.setInput(null);
    return { before, after: g.animals().animals.filter((a: any) => a.species === 'sheep').length, gone: g.animals().gone, closest, ran };
  });
  console.log(JSON.stringify(out));
  expect(out.before).toBeGreaterThan(3);
  expect(out.closest).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('without the files only the birds are there', async ({ page }) => {
  test.setTimeout(900_000);
  await page.route('**/vendor/ruhrside/animals/**', (r) => (/\.(bin|webp|glb)/.test(r.request().url()) ? r.fulfill({ status: 404, body: '' }) : r.continue()));
  const errors = await begin(page);
  await page.evaluate(() => (window as any).__game.teleport(-6680, -7560, 0));
  await loaded(page);
  const state = await page.evaluate(async () => {
    const g = (window as any).__game;
    for (let i = 0; i < 60; i++) {
      g.advance(0.25);
      await new Promise((r) => requestAnimationFrame(r));
    }
    const a = g.animals();
    return { files: a.files, animals: a.animals.length, water: a.water };
  });
  console.log(JSON.stringify(state));
  expect(state.files).toBe(false);
  expect(state.animals).toBe(0);
  expect(state.water.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('dogs on a lead, gulls from close by', async ({ page }) => {
  test.setTimeout(900_000);
  const errors = await begin(page);
  const shots = process.env.SHOTS ?? process.env.RIG_OUT ?? 'test-results';
  const look = async (what: 'dog' | 'gull', x: number, z: number, name: string): Promise<void> => {
    await page.evaluate(({ day, x, z }) => {
      const g = (window as any).__game;
      g.freeCamera(null);
      g.setDate(day, 14);
      g.teleport(x, z, 0);
    }, { day: JUNE, x, z });
    await loaded(page);
    const at = await page.evaluate(async (what) => {
      const g = (window as any).__game;
      for (let i = 0; i < 900; i++) {
        g.advance(0.1);
        await new Promise((r) => requestAnimationFrame(r));
        const a = g.animals();
        const p = what === 'dog' ? a.led[0] : a.flocks.find((f: any) => f.sort === 'gull');
        if (!p || i < 60) continue;
        const y = p.y ?? g.world.standAt(p.x, p.z);
        g.freeCamera([p.x + 2.6, y + 1.5, p.z + 2], [p.x, y + 0.5, p.z]);
        for (let k = 0; k < 4; k++) {
          g.advance(0.05);
          await new Promise((r) => requestAnimationFrame(r));
        }
        return p;
      }
      return null;
    }, what);
    console.log(`${name}: ${JSON.stringify(at)}`);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${shots}/${name}.jpg`, type: 'jpeg', quality: 85 });
    expect.soft(at, name).not.toBeNull();
  };
  await look('dog', -6250, -8300, 'lead');
  await look('gull', -6900, -8300, 'gull-near');
  expect(errors).toEqual([]);
});

test('what a herd costs', async ({ page }) => {
  test.setTimeout(900_000);
  await begin(page, '&on=perf');
  for (const [name, x, z] of [['sheep', -7177, -8395], ['goats', -1663, -10735], ['street', -6250, -8300]] as const) {
    await page.evaluate(({ day, x, z }) => {
      const g = (window as any).__game;
      g.setDate(day, 14);
      g.teleport(x, z, 0);
    }, { day: JUNE, x, z });
    await loaded(page);
    const cost = await page.evaluate(async () => {
      const g = (window as any).__game;
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      for (let i = 0; i < 400; i++) {
        g.advance(0.1);
        await frame();
      }
      g.holdTime(false);
      const ms: number[] = [];
      let last: any = null;
      for (let i = 0; i < 240; i++) {
        await frame();
        last = g.perf.last;
        ms.push(last.systems.animals ?? 0);
      }
      g.holdTime(true);
      ms.sort((a, b) => a - b);
      const sum = Object.values(last.draws).reduce((n: any, d: any) => n + d.calls + d.shadowCalls, 0);
      return { drawn: g.animals().drawn, middle: ms[120], p95: ms[228], most: ms[239], allCalls: sum, draws: Object.fromEntries(Object.entries(last.draws).filter(([k]) => /animal|bird|crow|heron|beast/i.test(k))) };
    });
    console.log(`cost ${name}: ${JSON.stringify(cost)}`);
    expect.soft(cost.p95).toBeLessThan(4);
  }
});
