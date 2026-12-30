// What the loader does after a jump to a far place, with what players get (`?as=player`): when the tile under the player
// is begun, has its ground, is whole, and what still goes to the place he left.
//   tools/team/browser-slot.sh env IN_SLOT=1 PORT=5211 node tools/perf/jump.mjs [--to=-6200,-8560,290] [--after=0] [--car] [--slow=4] [--seconds=60] [--name=now]
// `after`: seconds between the start and the jump. `car`: he sits in his car; else it stays behind. `slow`: the main thread
// so many times slower. It runs on the dev server, on older code too: it only looks from outside.
// Result: test-results/perf/jump-<name>.json; with SHOTS=<folder> a picture 10 s after the jump.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { PORT, ROOT, args, launch, outFile } from './lib.mjs';

if (!process.env.IN_SLOT) throw new Error('run it through tools/team/browser-slot.sh, with IN_SLOT=1');
const o = args();
const [x, z, deg] = String(o.to ?? '-6200,-8560,290').split(',').map(Number);
const seconds = Number(o.seconds ?? 60);
const slow = Number(o.slow ?? 1);
const name = o.name ?? 'now';

const taken = await fetch(`http://127.0.0.1:${PORT}/`).then(() => true, () => false);
if (taken) throw new Error(`port ${PORT} is taken: its server may serve other code`);
const server = spawn('pnpm', ['dev'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore', detached: true });
process.on('exit', () => { try { process.kill(-server.pid); } catch { /* gone */ } });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
for (let i = 0; !(await fetch(`http://127.0.0.1:${PORT}/`).then((r) => r.ok, () => false)); i++) {
  if (i > 150) throw new Error('the dev server does not answer');
  await new Promise((r) => setTimeout(r, 200));
}

/** Before the game: notes every job of every worker with its tile, when it was sent and answered. */
function prepare() {
  localStorage.clear();
  const jobs = (window.__jobs = []);
  const Own = window.Worker;
  window.Worker = class extends Own {
    constructor(...a) {
      super(...a);
      const open = new Map();
      let free = 0;
      this.addEventListener('message', (e) => {
        const key = e.data?.ticket ?? e.data?.id;
        const q = open.get(key);
        if (!q) return;
        open.delete(key);
        q.end = performance.now();
        q.ms = q.end - Math.max(q.at, free);
        q.ended = !!e.data.error;
        free = q.end;
      });
      const post = this.postMessage.bind(this);
      this.postMessage = (q, ...more) => {
        const key = q?.ticket ?? q?.plan;
        const id = q?.plan ?? /(-?\d+_-?\d+)$/.exec(typeof q?.url === 'string' ? q.url : '')?.[1];
        if (key !== undefined && id) {
          const job = { id, at: performance.now(), end: null, ms: 0, kind: q.plan ? 'kit' : 'px' in q ? 'far' : q.classesOnly ? 'classes' : q.streetsOnly ? 'streets' : 'pictures' };
          open.set(key, job);
          jobs.push(job);
        }
        return post(q, ...more);
      };
    }
  };
}

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1512, height: 895 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const warnings = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && warnings.push(m.text().slice(0, 200)));
const files = [];
const open = new Map();
const tileIn = (url) => /(?:^|\/)(-?\d+_-?\d+)(?=[./]|$)/.exec(new URL(url).pathname)?.[1] ?? null;
const ours = (r) => tileIn(r.url()) && !r.url().includes('/overview/');
page.on('request', (r) => ours(r) && open.set(r, { id: tileIn(r.url()), at: Date.now() }));
page.on('requestfinished', async (r) => {
  if (!open.has(r)) return;
  const f = { ...open.get(r), end: Date.now(), path: new URL(r.url()).pathname };
  open.delete(r);
  files.push(f);
  f.bytes = Number((await r.response().catch(() => null))?.headers()['content-length'] ?? 0);
});
page.on('requestfailed', (r) => open.delete(r));
await page.addInitScript(prepare);
await page.goto(`http://127.0.0.1:${PORT}/?start=schloss&as=player`);
await page.waitForFunction(() => window.__game?.isReady(), null, { timeout: 300_000, polling: 200 });
if (slow > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
await page.evaluate((car) => {
  const g = window.__game;
  g.start(true);
  g.holdTime(false);
  g.setQuality('medium');
  g.weather?.setWeather?.('fair', { now: true });
  if (car) g.player.enterVehicle(true);
}, !!o.car);
await page.waitForTimeout(Number(o.after ?? 0) * 1000);

const t0 = Date.now();
const from = await page.evaluate(({ x, z, deg }) => {
  const g = window.__game;
  const s = g.world.stream;
  const e = (window.__seen = { from: performance.now(), under: {}, rows: [], came: [], dropped: [], before: s.stats().loaded, building: s.stats().coming });
  g.teleport(x, z, deg);
  const p = g.player.getPosition();
  const home = s.at(p.x, p.z);
  e.tile = home.id;
  let was = new Set(e.before);
  let next = 0;
  const look = () => {
    const t = (performance.now() - e.from) / 1000;
    const st = s.stats();
    const now = new Set(st.loaded);
    for (const id of now) if (!was.has(id)) e.came.push([Math.round(t * 10) / 10, id]);
    for (const id of was) if (!now.has(id)) e.dropped.push([Math.round(t * 10) / 10, id]);
    was = now;
    const mark = (what, on) => on && (e.under[what] ??= Math.round(t * 10) / 10);
    e.pictures = (e.pictures ?? 0) + 1;
    mark('far view', s.overview?.tiles.has(home.id) || home.state === 'in');
    mark('ground begun', home.laying);
    mark('ground laid', home.floor || home.state === 'in');
    mark('begun', s.coming === home || home.state === 'in');
    mark('solid', home.solid);
    mark('in', home.state === 'in');
    mark('whole', home.state === 'in' && !home.light);
    if (t >= next) {
      next = Math.floor(t) + 1;
      const working = window.__jobs.filter((j) => j.end === null && j.kind !== 'far');
      e.rows.push({ t: Math.round(t * 10) / 10, build: st.coming, lay: s.laying?.stop?.signal.aborted ? null : (s.laying?.id ?? null), going: st.going, workers: working.map((j) => `${j.kind} ${j.id}`), waiting: s.asking.reduce((n, a) => n + a.waiting.length, 0), reads: [...s.near.coming.keys()], uploads: s.uploads?.stats.waiting ?? 0, loaded: st.loaded.length, far: s.overview?.stats().shown.length });
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
  return e.from;
}, { x, z, deg });
const flights = [];
const timer = setInterval(() => flights.push({ t: Math.round((Date.now() - t0) / 100) / 10, open: [...open.values()].map((f) => f.id) }), 1000);
if (process.env.SHOTS) {
  await page.waitForTimeout(Math.max(0, 10_000 - (Date.now() - t0)));
  // on a slowed page the picture handed out can be one of seconds ago: the second one is of now
  await page.screenshot();
  await page.screenshot({ path: `${process.env.SHOTS}/jump-${name}-10s.png` });
  console.log('picture taken', (Date.now() - t0) / 1000, 's after the jump');
}
await page.waitForTimeout(Math.max(0, seconds * 1000 - (Date.now() - t0)));
clearInterval(timer);
const { steps, seen, jobs, end } = await page.evaluate((from) => {
  const g = window.__game;
  const p = g.player.getPosition();
  const own = g.world.stream.times.findLast((t) => t.id === window.__seen.tile);
  return { steps: own?.steps.map(([what, at]) => [Math.round((at - from) / 100) / 10, what]), seen: window.__seen, jobs: window.__jobs.filter((j) => j.end >= from && j.kind !== 'far'), end: { ...g.world.stream.stats(), solid: undefined, laid: [...g.world.stream.laid], at: [Math.round(p.x), Math.round(p.z)] } };
}, from);
const old = (id) => { const [i, j] = id.split('_').map(Number); return Math.hypot(i * 500 + 250 - x, j * 500 + 250 - z) > 2500; };
const shown = new Set([...seen.before, ...seen.came.map((c) => c[1]), ...end.loaded, ...end.laid]);
const share = (list, n) => { const sum = (l) => Math.round(l.reduce((s, e) => s + n(e), 0) * 10) / 10; return { all: sum(list), neverShown: sum(list.filter((e) => !shown.has(e.id))), oldPlace: sum(list.filter((e) => old(e.id))) }; };
const came = files.filter((f) => f.end >= t0);
const out = {
  name, slow, car: !!o.car, tile: seen.tile, under: seen.under, pictures: seen.pictures, steps: steps?.map((x) => x.join(' ')).join(', '),
  oldPlace: { loadedBefore: seen.before, buildingAtJump: seen.building, cameAfter: seen.came.filter(([, id]) => old(id)), dropped: seen.dropped.filter(([, id]) => old(id)), lastBuilt: seen.rows.findLast((r) => (r.build && old(r.build)) || (r.lay && old(r.lay)))?.t ?? null, stillLoaded: end.loaded.filter(old) },
  newPlace: seen.came.filter(([, id]) => !old(id)),
  megabytes: share(came, (f) => (f.bytes ?? 0) / 1e6), workerSeconds: share(jobs, (j) => Math.min(j.ms, j.end - from) / 1000),
  twice: share(came.filter((f, i) => came.findIndex((o) => o.path === f.path) < i), (f) => (f.bytes ?? 0) / 1e6), files: came.map((f) => [Math.round((f.end - t0) / 100) / 10, f.path.replace(/^.*world-full\//, ''), f.bytes ?? 0]),
  errors, warnings: [...new Set(warnings)], end, rows: seen.rows.map((r, i) => ({ ...r, downloads: flights[i]?.open.reduce((m, id) => ({ ...m, [id]: (m[id] ?? 0) + 1 }), {}) })),
};
writeFileSync(outFile(`jump-${name}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, rows: undefined, files: undefined, end: { errors: end.errors, forced: end.forced, at: end.at, loaded: end.loaded.length } }, null, 1));
await browser.close();
process.exit(0);
