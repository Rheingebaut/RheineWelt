// The farm fields (switch `fields`) on the west bank: from the road, from field tracks and from the air, clear and in
// snow. Hidden browser, needs a running server.  PORT=5298 node tools/shots/fields.mjs <folder> <on|off> [name,…]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [out = process.env.RIG_OUT ?? 'test-results/fields', state = 'on', only] = process.argv.slice(2);
const wanted = (name) => !only || only.split(',').some((o) => name.startsWith(o));
mkdirSync(out, { recursive: true });

/** Eye and target: x, metres above the ground, z. */
const VIEWS = [
  ['road-wheat', [-7761, 1.6, -2059], [-7715, 0, -2108]],
  ['road-catch-crop', [-8372, 1.6, -6080], [-8386, 0.3, -6142]],
  ['road-rape', [-4188, 1.6, -908], [-4130, 0, -938]],
  ['track-plough', [-9158, 1.7, -4575], [-9230, 0, -4560]],
  ['track-maize', [-9259, 1.7, -4643], [-9279, 0, -4705]],
  ['track-greens', [-7303, 1.7, -2483], [-7265, 0, -2540]],
  ['track-wheat', [-8138, 1.7, -2539], [-8097, 0, -2588]],
  ['near-wheat', [-8118, 1.5, -2563], [-8113, 0, -2569]],
  ['air-150', [-7700, 150, -1950], [-7300, 0, -2420]],
  ['air-150-flat', [-8900, 150, -4300], [-9250, 0, -4800]],
  ['air-motorway', [-8250, 60, 420], [-8173, 0, 5]], // a square of the motorway corridors
  ['air-60', [-7560, 60, -2230], [-7360, 0, -2480]],
];

const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const seen = new Set();
const report = { state, messages: [], views: {} };
const note = (t) => { if (!seen.has(t) && seen.size < 30) { seen.add(t); report.messages.push(t); console.log(t); } };
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && note(`[${m.type()}] ${m.text().slice(0, 1500)}`));
page.on('pageerror', (e) => note(`[pageerror] ${e.message}`));

await page.goto(`http://127.0.0.1:${process.env.PORT || 5174}/?as=player&${state === 'on' ? 'on' : 'off'}=fields`);
await page.waitForFunction(() => window.__game?.isReady(), null, { timeout: 300_000 });
await page.evaluate(() => {
  const g = window.__game;
  g.start(true);
  g.holdTime(true);
  g.weather.setWeather('clear', { now: true });
  g.setPreset('day');
  g.advance(0.5);
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.show = async (eye, at) => {
    const t0 = performance.now();
    if (g.player.mode === 'car') g.player.exitVehicle();
    g.teleport(eye[0], eye[2], 0);
    g.advance(0.2);
    while (!g.world.isLoaded(eye[0], eye[2]) && performance.now() - t0 < 100_000) { await window.wait(300); g.advance(0.05); }
    const y = (p) => [p[0], (g.world.groundAt(p[0], p[2]) ?? 35) + p[1], p[2]];
    g.freeCamera(y(eye), y(at));
    while ((g.world.stream.stats().missing > 0 || g.world.overview.stats().missing > 0) && performance.now() - t0 < 100_000) { await window.wait(300); g.advance(0.05); }
    for (let i = 0; i < 25; i++) { g.advance(0.05); await new Promise((r) => requestAnimationFrame(r)); }
    return { loaded: g.world.isLoaded(eye[0], eye[2]), seconds: Math.round((performance.now() - t0) / 100) / 10, crops: g.world.fields?.crops.drawn ?? null, stream: g.world.stream.stats() };
  };
});
for (const [name, eye, at] of VIEWS) {
  if (!wanted(name)) continue;
  report.views[name] = await page.evaluate(([e, a]) => window.show(e, a), [eye, at]);
  await page.screenshot({ path: `${out}/${name}-${state}.jpg`, type: 'jpeg', quality: 88 });
  const { stream, ...rest } = report.views[name];
  console.log(name, JSON.stringify(rest), `missing ${stream.missing} errors ${stream.errors}`);
  if (/^(near-wheat|track-greens|track-plough|track-maize|air-150)$/.test(name) && state === 'on') {
    await page.evaluate(async () => {
      const g = window.__game;
      g.weather.setWeather('overcast', { now: true });
      g.weather.setSnowCover(0.75);
      for (let i = 0; i < 12; i++) { g.advance(0.1); await new Promise((r) => requestAnimationFrame(r)); }
    });
    await page.screenshot({ path: `${out}/${name}-snow.jpg`, type: 'jpeg', quality: 88 });
    await page.evaluate(() => { const w = window.__game.weather; w.setSnowCover(0); w.setWeather('clear', { now: true }); window.__game.advance(1); });
  }
}
if (state === 'on' && wanted('season')) {
  for (const day of ['2006-07-15', '2006-10-20', '2006-01-15']) {
    for (const [name, eye, at] of VIEWS.filter(([n]) => n === 'near-wheat' || n === 'air-60')) {
      await page.evaluate((d) => { window.__game.setDate(d, 14); window.__game.advance(1); }, day);
      const got = await page.evaluate(async ([e, a]) => {
        const r = await window.show(e, a);
        const [g, t0] = [window.__game, performance.now()];
        const { fieldsShown } = await import('/src/world/fields/tiles.ts');
        const old = () => g.world.stream.tiles.filter((t) => t.state === 'in' && t.painted !== null && t.painted !== fieldsShown()).length;
        while (old() && performance.now() - t0 < 60_000) { await window.wait(200); g.advance(0.3); }
        for (let i = 0; i < 40; i++) { g.advance(0.1); await window.wait(50); }
        return { crops: r.crops, old: old(), shown: fieldsShown(), seconds: Math.round((performance.now() - t0) / 100) / 10 };
      }, [eye, at]);
      console.log('season', day, name, JSON.stringify(got));
      await page.screenshot({ path: `${out}/${name}-${day}.jpg`, type: 'jpeg', quality: 88 });
    }
  }
}
writeFileSync(`${out}/report-${state}.json`, JSON.stringify(report, null, 1));
await browser.close();
