// Pictures of the tunnels of an area in the game, headless: along every tube both ways, and from free places.
//   PORT=5262 node tools/bake/full_area/tunnel_look.mjs --world=<world folder> --out=<folder> --box=x0,z0,x1,z1 [--step=30] [--ways=w1,w2] [--spots=<file>]
// --spots: JSON [[name, [x,y,z], [x,y,z] looked at], …]; with it only these are taken. The tubes' floors come from the world's crossings.json.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const o = Object.fromEntries(process.argv.slice(2).map((a) => /^--([\w-]+)(?:=(.*))?$/.exec(a)).map((m) => [m[1], m[2] ?? true]));
const port = Number(process.env.PORT) || 5262;
if (port === 5173) throw new Error('5173 is the port of the built game');
const spots = [];
if (o.spots) spots.push(...JSON.parse(readFileSync(o.spots, 'utf8')));
else {
  const [x0, z0, x1, z1] = o.box.split(',').map(Number), step = Number(o.step ?? 30), ways = o.ways?.split(',');
  for (const t of JSON.parse(readFileSync(`${o.world}/bridges/crossings.json`, 'utf8')).tubes) {
    if (ways && !ways.includes(t.way)) continue;
    const at = [0];
    for (let i = 1; i < t.line.length; i++) at.push(at[i - 1] + Math.hypot(t.line[i][0] - t.line[i - 1][0], t.line[i][2] - t.line[i - 1][2]));
    const L = at.at(-1), pt = (s) => { let i = 1; while (i < at.length - 1 && at[i] < s) i++; const f = (Math.min(Math.max(s, 0), L) - at[i - 1]) / (at[i] - at[i - 1] || 1), [a, b] = [t.line[i - 1], t.line[i]]; return a.map((v, k) => v + (b[k] - v) * f); };
    if (L < 6) continue;
    for (let s = 1; s < L; s += step) for (const back of [0, 1]) {
      const a = pt(s), b = pt(s + (back ? -3 : 3)), l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (l < 0.5 || a[0] < x0 || a[0] > x1 || a[2] < z0 || a[2] > z1) continue;
      spots.push([`${t.way}-${String(Math.round(s)).padStart(3, '0')}${back ? 'b' : 'f'}`, [a[0], a[1] + 2.1, a[2]], [a[0] + (b[0] - a[0]) / l * 20, a[1] + 2.1 + (b[1] - a[1]) / l * 20, a[2] + (b[2] - a[2]) / l * 20]]);
    }
  }
}
mkdirSync(o.out, { recursive: true });
const url = `http://127.0.0.1:${port}/`, up = () => fetch(url).then((r) => r.ok, () => false);
let server = null;
if (!(await up())) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  for (let i = 0; i < 400 && !(await up()); i++) await new Promise((r) => setTimeout(r, 300));
}
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => console.log('page error', e.message));
  await page.goto(`${url}?as=player&off=traffic,walkers,cyclists,blaulicht,weather,clock,career,mapFog`);
  await page.waitForFunction(() => window.__game?.isReady(), null, { timeout: 300_000, polling: 300 });
  await page.evaluate(() => { const g = window.__game; g.start(true); g.holdTime(true); g.setPreset('day'); });
  await page.addStyleTag({ content: 'body * { visibility: hidden !important } body canvas { visibility: visible !important }' });
  let was = null;
  for (const [name, pos, to] of spots) {
    if (!was || Math.hypot(was[0] - pos[0], was[2] - pos[2]) > 60) { await page.evaluate(([x, z]) => window.__game.teleport(x, z, 0), [pos[0], pos[2]]); was = pos; }
    await page.evaluate(([pos, lookAt]) => { window.__game.freeCamera(pos, lookAt); window.__game.advance(0.05); }, [pos, to]);
    for (let i = 0, calm = 0; i < 100 && calm < 3; i++) { calm = (await page.evaluate(() => { const s = window.__game.world.stream.stats(); return s.coming || s.missing; })) ? 0 : calm + 1; await page.waitForTimeout(120); }
    await page.screenshot({ path: `${o.out}/${name}.jpg`, type: 'jpeg', quality: 72 });
    console.log(name, ...pos.map((v) => v.toFixed(1)));
  }
  writeFileSync(`${o.out}/spots.json`, JSON.stringify(spots));
} finally { await browser.close(); server?.kill(); }
process.exit(0);
