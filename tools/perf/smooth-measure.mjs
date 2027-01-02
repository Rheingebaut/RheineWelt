// Plays the scenes of `pnpm smooth` and writes down what happened; tools/perf/smooth.mjs starts it and judges the result.
//   [SMOOTH_WORLD=<world folder>] node tools/perf/smooth-measure.mjs [--scenes=walk,race] [--off=<switch,…>] [--profile] [--no-build]
// The scenes and their places: regions/<id>/perf/smooth.json. Result: test-results/perf/smooth-measured.json, pictures beside it in smooth/.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join, resolve } from 'node:path';
import { regionDir } from '../region.mjs';
import { busyWith, countJobs, go, timeBy } from './legs.mjs';
import { DIST, ROOT, args, gpu, held, launch, open, outFile, serve, stand, throughQueues } from './lib.mjs';

const folder = process.env.SMOOTH_WORLD ? resolve(process.env.SMOOTH_WORLD) : join(ROOT, 'public/world-full');
const world = join(folder, 'manifest.json');
if (!existsSync(world)) {
  console.error(`the larger world is not here: ${world} is missing`);
  process.exit(2);
}
throughQueues('tools/perf/smooth-measure.mjs');
const COPY = join(ROOT, 'dist/smooth-world');
const o = args();
const plan = JSON.parse(readFileSync(join(regionDir(ROOT), 'perf/smooth.json'), 'utf8'));
const chosen = o.scenes ? String(o.scenes).split(',') : null;
for (const id of chosen ?? []) if (!plan.scenes.some((s) => s.id === id)) throw new Error(`no scene "${id}"; there are: ${plan.scenes.map((s) => s.id).join(', ')}`);
const scenes = plan.scenes.filter((s) => !chosen || chosen.includes(s.id));
// a link in the build only: the world folder itself is never touched
rmSync(join(DIST, 'world-full'), { force: true });
symlinkSync(completed(), join(DIST, 'world-full'));

/**
 * A world without its worked-out folders (`far/`, `plan/`, `bundle/`: more than a gigabyte to send) gets them here, in a copy
 * and with this tree's own tools, as tools/stable.sh does. So each of two versions also has the ground plans of its own code.
 */
function completed() {
  if (existsSync(join(folder, 'plan')) && existsSync(join(folder, 'far'))) return folder;
  console.log('the world has no ground plans yet: they are worked out now, about nine minutes');
  rmSync(COPY, { recursive: true, force: true });
  const run = (cmd, ...a) => {
    const r = spawnSync(cmd, a, { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`${cmd} ${a[0]} ended with ${r.status}`);
  };
  mkdirSync(COPY, { recursive: true });
  run('cp', process.platform === 'darwin' ? '-RcL' : '-RL', `${folder}/.`, COPY);
  run('chmod', '-R', 'u+w', COPY);
  run('nice', process.execPath, 'tools/far.mjs', '--world', COPY);
  run('nice', process.execPath, 'tools/plan.mjs', COPY, '--jobs', '4');
  // Counter.total is missing in the Python 3.9 of macOS
  run('nice', 'python3', '-c', 'import collections, runpy, sys\ncollections.Counter.total = lambda c: sum(c.values())\nsys.argv = sys.argv[1:]\nrunpy.run_path(sys.argv[0], run_name="__main__")', 'tools/world/bundle.py', COPY, `--start=${plan.newGame.join(',')}`);
  return COPY;
}

/** Before the game: every picture with its length, draw calls, triangles, bytes sent to the graphics card and shader programs. */
function record() {
  const G = WebGL2RenderingContext.prototype;
  const c = { calls: 0, triangles: 0, up: 0, programs: 0 };
  const count = (name, add) => {
    const own = G[name];
    G[name] = function (...a) {
      add(a);
      return own.apply(this, a);
    };
  };
  const three = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0);
  const draw = (mode, n, copies = 1) => {
    c.calls++;
    c.triangles += three(mode, n) * copies;
  };
  count('drawArrays', (a) => draw(a[0], a[2]));
  count('drawElements', (a) => draw(a[0], a[1]));
  count('drawArraysInstanced', (a) => draw(a[0], a[2], a[3]));
  count('drawElementsInstanced', (a) => draw(a[0], a[1], a[4]));
  count('drawRangeElements', (a) => draw(a[0], a[3]));
  const bytes = (v) => v?.byteLength ?? 0;
  count('bufferData', (a) => (c.up += a[4] ? a[4] * (a[1].BYTES_PER_ELEMENT ?? 1) : bytes(a[1])));
  count('bufferSubData', (a) => (c.up += a[4] ? a[4] * (a[2].BYTES_PER_ELEMENT ?? 1) : bytes(a[2])));
  // pictures: four bytes a point where the size of the data does not say
  const picture = (v) => bytes(v) || (v ? (v.width ?? 0) * (v.height ?? 0) * 4 : 0);
  for (const name of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'compressedTexImage3D', 'compressedTexSubImage3D']) count(name, (a) => (c.up += picture(a.findLast((v) => v !== null && typeof v === 'object'))));
  count('linkProgram', () => c.programs++);
  const pics = (window.__pics = []);
  let was = performance.now();
  let [calls, triangles, up, programs] = [0, 0, 0, 0];
  const next = (now) => {
    // what was drawn since the last call belongs to the picture before this one
    pics.push([now, now - was, c.calls - calls, c.triangles - triangles, c.up - up, c.programs - programs]);
    ({ calls, triangles, up, programs } = c);
    was = now;
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

/** What the page notes about tiles while something moves that `go` does not: on foot, in a race, after a jump. */
const play = (page, scene) =>
  page.evaluate(async (scene) => {
    const g = window.__game;
    const p = g.player;
    const s = g.world.stream;
    const from = performance.now();
    const seen = [];
    const out = { from, seen };
    const there = (x, z) => {
      const t = s.at(x, z);
      return !t || t.state === 'in' ? 2 : t.floor ? 1 : 0;
    };
    let way = [];
    if (scene.kind === 'walk') {
      const at = p.getPosition();
      way = g.route({ x: at.x, z: at.z }, { x: scene.to[0], z: scene.to[1] }, { for: 'foot' }).points;
    }
    if (scene.kind === 'race' && !g.game.street.test.start(scene.race)) {
      await new Promise((r) => setTimeout(r, 400));
      return { ...out, to: performance.now(), end: `failed: the race did not start (${p.mode}; ${document.querySelector('#toasts')?.textContent ?? ''})` };
    }
    g.holdTime(false);
    let home = null;
    if (scene.kind === 'jump') {
      g.teleport(scene.to[0], scene.to[1], scene.to[2]);
      const at = p.getPosition();
      home = s.at(at.x, at.z);
    }
    let [next, race, asked, stands, back] = [0, null, 0, 0, 0];
    out.end = await new Promise((done) => {
      let last = performance.now();
      const tick = (now) => {
        const dt = now - last;
        last = now;
        const at = p.getPosition();
        let [dx, dz] = [-Math.sin(p.getHeading()), -Math.cos(p.getHeading())];
        if (scene.kind === 'walk') {
          while (next < way.length - 1 && Math.hypot(way[next].x - at.x, way[next].z - at.z) < 2.5) next++;
          const d = Math.hypot(way[next].x - at.x, way[next].z - at.z) || 1;
          [dx, dz] = [(way[next].x - at.x) / d, (way[next].z - at.z) / d];
          g.setCamera({ compassDeg: (Math.atan2(dx, -dz) * 180) / Math.PI });
          g.setInput({ forward: 1, right: 0, run: true });
          if (next >= way.length - 1 && d < 4) return done('there');
        }
        if (scene.kind === 'race' && now - asked > 200) {
          // asked only now and then: the answer lists far more than the race
          asked = now;
          race = g.game.street.debugState().race;
          if (!race) return done('finished');
          const [v, h] = [p.getSpeed(), p.getHeading()];
          stands = v < 1 && race.phase === 'run' ? stands + 0.2 : 0;
          if (stands > 2) [back, stands] = [now + 2000, 0];
          const want = Math.atan2(-(race.aim.x - at.x), -(race.aim.z - at.z));
          const err = Math.atan2(Math.sin(want - h), Math.cos(want - h));
          const limit = Math.min(Math.sqrt(4.2 * Math.max(10, race.bend)), Math.abs(err) > 0.5 ? 9 : Math.abs(err) > 0.25 ? 15 : 70);
          const reverse = now < back;
          g.setInput({ forward: reverse ? -1 : v > limit + 3 ? -1 : v > limit ? 0 : 1, right: Math.max(-1, Math.min(1, -err * 2)) * (reverse ? -1 : 1) });
          out.total = race.total;
          out.s = race.s;
        }
        if (home) {
          const t = (now - from) / 1000;
          if (home.floor || home.state === 'in') out.ground ??= t;
          if (home.state === 'in' && !home.light) {
            out.whole ??= t;
            if (t > out.whole + 3) return done('whole');
          }
        }
        seen.push({ t: now, dt, under: there(at.x, at.z), ahead: there(at.x + dx * 300, at.z + dz * 300), x: at.x, z: at.z });
        if (now - from < scene.seconds * 1000) requestAnimationFrame(tick);
        else done('time is up');
      };
      requestAnimationFrame(tick);
    });
    g.setInput(null);
    out.to = performance.now();
    return out;
  }, scene);

/** The same moment for every scene: fair weather, the same hour, no police, a whole car. */
const calm = (page, quality) =>
  page.evaluate(({ weather, clock, quality }) => {
    const g = window.__game;
    g.setInput(null);
    g.holdTime(true);
    if (quality) g.setQuality(quality);
    if (g.weather?.enabled) g.weather.setWeather(weather, { now: true });
    g.game.street?.test.clock(clock);
    g.game.street?.test.hit(-1);
    g.game.police?.test?.calm();
  }, { weather: plan.weather, clock: plan.clock, quality });

/** Into a car (or the helicopter, in the air) at the start of the scene; on foot for a walk. */
const getIn = (page, scene) =>
  page.evaluate(({ scene }) => {
    const g = window.__game;
    const p = g.player;
    const [x, z] = scene.from;
    if (p.mode === 'car') p.exitVehicle();
    if (scene.kind === 'walk') return void g.teleport(...scene.from);
    if (scene.height) {
      p.swapCar('helicopter', { x, z, heading: (-scene.from[2] * Math.PI) / 180 });
      g.teleport(x + 3, z);
      p.enterVehicle(true);
      const at = p.car.position();
      return void p.car.body.setTranslation({ x, y: at.y + scene.height, z }, true);
    }
    const to = scene.to ?? scene.from;
    const a = g.route({ x, z }, { x: to[0], z: to[1] }, { for: 'car' })?.points;
    const road = g.nearestRoad(x, z, { for: 'car' });
    const heading = a?.length > 1 ? Math.atan2(-(a[1].x - a[0].x), -(a[1].z - a[0].z)) : road.heading;
    p.swapCar('hatch', { x: road.x, z: road.z, heading });
    g.teleport(road.x + 2, road.z);
    p.enterVehicle(true);
  }, { scene });

/** The processors the other programs of this machine keep busy, 1 = one of them. */
function others() {
  const rows = spawnSync('ps', ['-A', '-o', 'pid=,ppid=,%cpu='], { encoding: 'utf8' }).stdout.trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  const parent = new Map(rows.map(([pid, up]) => [pid, up]));
  const mine = (pid) => {
    for (let p = pid; p > 1; p = parent.get(p) ?? 0) if (p === process.pid) return true;
    return false;
  };
  return rows.reduce((sum, [pid, , cpu]) => sum + (mine(pid) ? 0 : cpu / 100), 0);
}

const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;
const middle = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)] ?? 0;
const load = [];
const watchLoad = () => load.push([Date.now(), others()]);
watchLoad();

const stop = await serve();
// a profile on the disk: without one the browser keeps files in memory only, has no room for the start pack and fetches it in pieces
const profile = join(ROOT, 'dist/smooth-profile');
const fresh = async () => {
  rmSync(profile, { recursive: true, force: true });
  return launch(profile);
};
let browser = await fresh();
// an empty page: does this machine give 60 pictures a second at all right now?
const empty = await browser.newPage();
const rate = await empty.evaluate(() => new Promise((done) => {
  const all = [];
  let was = 0;
  const tick = (now) => {
    if (was) all.push(now - was);
    was = now;
    if (all.length < 180) requestAnimationFrame(tick);
    else done(all.slice(10));
  };
  requestAnimationFrame(tick);
}));
const machine = {
  name: cpus()[0].model, processors: cpus().length, gpu: await gpu(empty),
  emptyPage: { perSecond: Math.round(1000 / (rate.reduce((a, b) => a + b, 0) / rate.length)), longest: round(Math.max(...rate)) },
};
await browser.close();
const timer = setInterval(watchLoad, 5000);
timer.unref();
rmSync(outFile('smooth'), { recursive: true, force: true });
mkdirSync(outFile('smooth'), { recursive: true });

const FAULT = /^(page error|console error|request failed|file missing)/;
browser = await fresh(); // nothing fetched yet, as for a new player
const files = [];
const listen = async (page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await cdp.send('Profiler.start');
  cdp.mark = await page.evaluate(() => { const from = performance.now(); (function __calibration() { while (performance.now() < from + 40); })(); return from; });
  return cdp;
};
let early = null; // the profile of the start begins as soon as the page is there
const t = await open(browser, [], {
  address: plan.address + (o.off ? `&off=${o.off}` : ''), quality: 'medium', weather: plan.weather,
  opened: async (page) => { if (o.profile && scenes[0].kind === 'start') early = await listen(page); },
  before: async (page) => {
    await page.addInitScript(countJobs);
    await page.addInitScript(record);
    const known = new Set();
    page.on('requestfinished', async (r) => {
      const path = new URL(r.url()).pathname;
      // these names never change their content: the browser keeps them and does not ask again
      if (/\/world[^/]*\/(bundle|plan)\//.test(path)) {
        if (known.has(path)) return;
        known.add(path);
      }
      const f = { at: Date.now(), path, bytes: 0 };
      files.push(f);
      f.bytes = Number((await r.response().catch(() => null))?.headers()['content-length'] ?? 0);
    });
  },
});
const { page, notes } = t;
const results = {};
let faults = new Map();
const playScene = async (scene) => {
  const shot = (n) => page.screenshot({ path: join(outFile('smooth'), `${scene.id}-${n}.jpg`), type: 'jpeg', quality: 72 });
  const [began, clock] = [scene.kind === 'start' ? 0 : Date.now(), Date.now()];
  let run;
  let programsBefore = 0;
  let cdp = null;
  if (scene.kind === 'start') {
    await shot(1);
    cdp = early;
    run = await page.evaluate(async (seconds) => {
      window.__game.holdTime(false);
      await new Promise((r) => setTimeout(r, seconds * 1000));
      return { from: window.__readyAt, to: performance.now(), seen: [], end: 'there' };
    }, scene.seconds);
  } else {
    const made = () => page.evaluate(() => window.__pics.reduce((n, p) => n + p[5], 0));
    programsBefore = await made();
    await calm(page, scene.quality ?? 'medium');
    if (scene.kind !== 'jump') {
      await stand(page, { x: scene.from[0], z: scene.from[1], deg: scene.from[2] });
      await getIn(page, scene);
      // the helicopter leaves its damage to the car that takes its place
      await page.evaluate(() => { const g = window.__game; g.game.street?.test.hit(-1); g.advance(0.5); g.game.street?.test.hit(-1); });
      await page.waitForTimeout(800);
    }
    programsBefore = (await made()) - programsBefore;
    await shot(1);
    if (o.profile) cdp = await listen(page);
    await page.waitForTimeout(500);
    const police = setInterval(() => page.evaluate(() => window.__game.game.police?.test?.calm()).catch(() => {}), 3000);
    const leg = { kmh: scene.kmh, seconds: scene.seconds, height: scene.height, road: scene.to && { x: scene.to[0], z: scene.to[1] }, way: scene.way?.map(([x, z]) => ({ x, z })) };
    run = scene.kind === 'drive' ? await go(page, leg) : await play(page, scene);
    clearInterval(police);
    if (scene.kind === 'drive') run.end = run.to - run.from > scene.seconds * 1000 ? 'time is up' : 'there';
  }
  const profiled = cdp && (await cdp.send('Profiler.stop')).profile;
  await shot(2);
  await calm(page);
  // a picture a quarter of a second after the start on: `go` keeps the page busy for a moment before it sets off
  const { pics, jobs } = await page.evaluate(({ from, to }) => ({ pics: window.__pics.filter((p) => p[0] > from && p[0] <= to), jobs: window.__jobs.filter((j) => j.end >= from && j.end <= to) }), { from: run.from + (scene.kind === 'start' || scene.kind === 'jump' ? 0 : 250), to: run.to });
  const col = (k) => pics.map((p) => p[k]);
  const over = (ms) => pics.filter((p) => p[1] > ms).length;
  const seen = run.seen.slice(1);
  const time = seen.reduce((n, s) => n + s.dt, 0) || 1;
  const share = (k) => round((100 * seen.filter((s) => s[k] === 2).reduce((n, s) => n + s.dt, 0)) / time);
  let metres = 0;
  for (let i = 30; i < seen.length; i += 30) metres += Math.hypot(seen[i].x - seen[i - 30].x, seen[i].z - seen[i - 30].z);
  const mine = files.filter((f) => f.at >= began);
  const memory = await held(page);
  const now = new Map([...notes].filter(([k]) => FAULT.test(k)));
  const faultsNow = [...now].filter(([k, n]) => n > (faults.get(k) ?? 0)).map(([k, n]) => `${n - (faults.get(k) ?? 0)} x ${k}`);
  faults = now;
  const during = load.filter(([at]) => at >= (began || Date.now() - 60_000));
  results[scene.id] = {
    title: scene.title, end: run.end, seconds: round((run.to - run.from) / 1000), metres: Math.round(metres), took: Math.round((Date.now() - clock) / 1000), faults: faultsNow, busy: round(during.reduce((n, l) => n + l[1], 0) / Math.max(1, during.length), 2),
    numbers: {
      ...(scene.kind === 'start' && { readySeconds: round(t.readyMs / 1000), files: mine.length, singles: mine.filter((f) => /\/world[^/]*\//.test(f.path) && !/\/(bundle|plan)\//.test(f.path)).length }),
      ...(scene.kind === 'jump' && { groundSeconds: run.ground === undefined ? null : round(run.ground), wholeSeconds: run.whole === undefined ? null : round(run.whole) }),
      over33: over(34), over50: over(50), over100: over(100), longest: Math.round(Math.max(0, ...col(1))),
      ...(['walk', 'drive', 'race'].includes(scene.kind) && { underWhole: share('under'), aheadWhole: share('ahead') }),
      fetchedMB: round(mine.reduce((n, f) => n + f.bytes, 0) / 1e6), uploadWorstMB: round(Math.max(0, ...col(4)) / 1e6),
      programs: col(5).reduce((a, b) => a + b, 0), ...(scene.quality && { programsChange: programsBefore }),
      callsMiddle: middle(col(2)), callsWorst: Math.max(0, ...col(2)), trianglesMiddle: round(middle(col(3)) / 1e6, 2), trianglesWorst: round(Math.max(0, ...col(3)) / 1e6, 2),
      workerSeconds: round(jobs.reduce((n, j) => n + j.ms, 0) / 1000), errors: faultsNow.length, memoryMB: memory.heapMB + memory.textureMB + memory.geometryMB,
    },
    longPictures: pics.filter((p) => p[1] > 50).sort((a, b) => b[1] - a[1]).slice(0, 5).map((p) => {
      const at = run.seen.findLast((s) => s.t <= p[0]);
      return { ms: Math.round(p[1]), second: round((p[0] - run.from) / 1000), at: at ? [Math.round(at.x), Math.round(at.z)] : null, uploadMB: round(p[4] / 1e6), programs: p[5] };
    }),
  };
  if (scene.kind === 'start') {
    // the judged part is over; what comes later in the first half minute is only told
    const late = await page.evaluate(async () => {
      window.__game.holdTime(false);
      const click = window.__startAt;
      await new Promise((r) => setTimeout(r, Math.max(0, click + 30_000 - performance.now())));
      return window.__pics.filter((p) => p[0] > click && p[0] <= click + 30_000).sort((a, b) => b[1] - a[1]).slice(0, 5).map((p) => ({ ms: Math.round(p[1]), afterClick: Math.round((p[0] - click) / 100) / 10 }));
    });
    results[scene.id].numbers.longest30 = late[0]?.ms ?? 0;
    results[scene.id].firstHalfMinute = late;
    await calm(page);
  }
  if (profiled) {
    const long = pics.filter((p) => p[1] > 50).sort((a, b) => b[1] - a[1]).slice(0, 5);
    results[scene.id].busyWith = busyWith(profiled, cdp.mark, long.map((p) => ({ from: p[0] - p[1], to: p[0] })));
    for (const [i, b] of (results[scene.id].busyWith ?? []).entries()) console.log(`profile ${scene.id}, ${Math.round(long[i][1])} ms\n  itself: ${b.own}\n  with what it calls: ${b.under}\n  way: ${b.way}`);
    if (scene.kind === 'start') {
      const loading = timeBy(profiled, cdp.mark, { from: 0, to: run.from });
      writeFileSync(join(outFile('smooth'), 'start-loading.json'), JSON.stringify(loading, null, 1));
    }
    await cdp.detach();
  }
  // what was fetched, with the second it was there: to compare two versions file by file
  writeFileSync(join(outFile('smooth'), `${scene.id}-files.txt`), mine.map((f) => `${round((f.at - (began || mine[0]?.at)) / 1000, 2)} ${f.path} ${f.bytes}`).join('\n'));
  console.log(`scene ${scene.id}: ${JSON.stringify({ end: run.end, ...results[scene.id], title: undefined })}`);
  if (scene.kind === 'race') {
    await page.evaluate(() => window.__game.game.street.test.quit());
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => { const g = window.__game; g.press('menuBack'); });
      await page.waitForTimeout(300);
    }
  }
};
for (const scene of scenes) {
  await playScene(scene).catch((e) => {
    const why = `failed: ${String(e.message).split('\n')[0]}`;
    console.log(`scene ${scene.id}: ${why}`);
    results[scene.id] ??= { title: scene.title, end: why, seconds: 0, metres: 0, faults: [], busy: 0, numbers: {}, longPictures: [] };
  });
}
await browser.close();
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
clearInterval(timer);

const list = (d) => { const f = join(DIST, 'world-full', d); return existsSync(f) ? readdirSync(f).sort() : []; };
const plans = createHash('md5').update(list('plan').join('\n')).digest('hex').slice(0, 10);
const startPack = list('bundle').find((n) => n.startsWith('start.')) ?? null;
const out = {
  at: new Date().toISOString(), code: process.env.CODE ?? null, world: createHash('md5').update(readFileSync(world)).digest('hex').slice(0, 10), plans, startPack, machine,
  busyBefore: round(load[0][1], 2), scenes: results, notes: [...notes].map(([k, n]) => `${n} x ${k}`),
};
writeFileSync(outFile('smooth-measured.json'), JSON.stringify(out, null, 1));
stop();
rmSync(COPY, { recursive: true, force: true });
process.exit(0);
