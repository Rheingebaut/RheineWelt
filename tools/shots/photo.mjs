// Takes photos (docs/dev/photo-mode.md) at the places of a list, each beside the picture a player gets from the same
// place in the same moment, and measures what a photo costs and whether the game is as before afterwards.
// Hidden browser. Needs a running server with the larger world.
//   PORT=5209 node tools/shots/photo.mjs <folder> [names,…]        list: tools/shots/photo-views.json (VIEWS=<file> for another)
//   PHOTO='{"frames":64}' other options of a photo; PLAIN=no leaves the player's pictures out
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [folder, names] = process.argv.slice(2);
if (!folder) throw new Error('usage: photo.mjs <folder> [names,…]');
const list = JSON.parse(readFileSync(process.env.VIEWS || new URL('./photo-views.json', import.meta.url), 'utf8')).filter((v) => !names || names.split(',').includes(v.name));
const options = JSON.parse(process.env.PHOTO || '{}');
mkdirSync(folder, { recursive: true });

/** Memory of this script's browser with all its processes, megabytes. */
function memory() {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,rss=']).toString().trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  const ours = new Set([process.pid]);
  for (let more = true; more; ) {
    more = false;
    for (const [pid, ppid] of rows) if (ours.has(ppid) && !ours.has(pid)) more = !!ours.add(pid);
  }
  return Math.round(rows.filter(([pid]) => ours.has(pid) && pid !== process.pid).reduce((s, r) => s + r[2], 0) / 1024);
}

const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const problems = [];
const results = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 3 });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text().slice(0, 1500)));
  await page.goto(`http://127.0.0.1:${process.env.PORT || 5174}/?as=player&on=photo&off=${process.env.OFF || 'blaulicht'}`, { timeout: 240000 });
  await page.waitForFunction(() => window.__game?.isReady(), null, { timeout: 300000 });
  await page.evaluate(() => {
    const g = window.__game;
    g.start(true);
    g.holdTime(true);
    g.setQuality('high');
    document.querySelector('#ui').style.display = 'none';
  });
  for (const v of list) {
    const place = await page.evaluate(async (v) => {
      const g = window.__game;
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.freeCamera(null);
      if (v.car && g.player.mode !== 'car') g.player.enterVehicle(true);
      if (!v.car && g.player.mode === 'car') g.player.exitVehicle();
      const put = () => (v.car ? g.placeCar(v.at[0], v.at[1], v.compass ?? 0) : g.teleport(v.at[0], v.at[1], v.compass ?? 0));
      put();
      g.advance(0.3);
      await sleep(1500);
      put();
      if (v.car) g.player.swapCar(v.car);
      g.setDate(v.day, v.hour);
      for (const [state, seconds] of v.weather ?? [['clear', 1]]) {
        g.weather.setWeather(state, { now: true });
        g.advance(seconds);
      }
      // until the world round this place has come: far tiles that cannot be read stay missing for ever
      let [calm, was] = [0, -1];
      for (const end = performance.now() + 90000; calm < 15 && performance.now() < end; await sleep(150)) {
        const s = g.world.stream?.stats();
        const open = (s ? s.missing + (s.coming ? 1 : 0) : 0) + (g.world.overview?.stats().pending ?? 0);
        calm = open === was ? calm + 1 : 0;
        was = open;
      }
      const y = (x, z) => g.world.standAt(x, z) ?? g.player.getPosition().y;
      const at = ([x, up, z]) => [x, v.ground ? y(x, z) + up : up, z];
      g.camera.fov = v.fov;
      g.camera.updateProjectionMatrix();
      g.freeCamera(at(v.free[0]), at(v.free[1]));
      await sleep(1500);
      return { player: g.player.getPosition(), camera: g.camera.position.toArray(), open: was };
    }, v);
    const cost = () => page.evaluate(() => {
      const g = window.__game;
      return { ms: g.benchRender(20) };
    });
    const [before, calm] = [await cost(), memory()];
    // right before the photo: the clouds go on in real time
    if (process.env.PLAIN !== 'no') {
      await page.evaluate(() => window.__game.setPixelRatio(3));
      await page.waitForTimeout(1500);
      writeFileSync(`${folder}/${v.name}-game.png`, await page.screenshot({ type: 'png' }));
    }
    let most = calm;
    const watch = setInterval(() => (most = Math.max(most, memory())), 400);
    const photo = await page.evaluate(async (o) => {
      const { dataUrl, blob, ...report } = await window.__game.photo(o);
      return { report, url: await dataUrl() };
    }, { ...options, ...v.photo });
    clearInterval(watch);
    await page.evaluate(() => window.__game.setPixelRatio(0));
    // once more, small: whatever is made for the first photo of a place is there now, so nothing may be left over
    const second = await page.evaluate(async () => {
      const { before, after } = await window.__game.photo({ width: 640, height: 360, frames: 2 });
      return { before, after };
    });
    writeFileSync(`${folder}/${v.name}-photo.png`, Buffer.from(photo.url.slice(photo.url.indexOf(',') + 1), 'base64'));
    await page.waitForTimeout(1500);
    const result = { name: v.name, ...photo.report, second, frameMs: [before.ms, (await cost()).ms], memoryMb: { before: calm, most, after: memory() }, place };
    results.push(result);
    console.log(JSON.stringify(result));
  }
} finally {
  await browser.close();
}
writeFileSync(`${folder}/report.json`, JSON.stringify({ results, problems }, null, 1));
console.log(problems.length ? `problems: ${[...new Set(problems)].join('\n')}` : 'no errors on the page');
