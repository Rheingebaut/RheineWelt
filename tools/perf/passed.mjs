// How much loading goes to tiles that nobody sees: a helicopter flight straight across the town, a circle, a climb, a jump
// to another place, and a fast drive, with what players get (`?as=player`).
//   PORT=5211 node tools/perf/passed.mjs [--legs=fly,circle,high,jump,ride] [--height=70] [--kmh=190] [--ride=200] [--name=after] [--no-build]
// It counts from outside, so that it runs on older builds too. Per leg: tiles begun, shown, given up; the time of the workers,
// of the main thread beside the drawing, and the megabytes, each with the share for tiles that were never shown.
// Result: test-results/perf/passed-<name>.json. Times on a busy machine say little; counts do.
import { writeFileSync } from 'node:fs';
import { PORT, args, launch, outFile, serve, stand, throughQueues } from './lib.mjs';

throughQueues('tools/perf/passed.mjs');
const o = args();
const legs = String(o.legs ?? 'fly,circle,high,jump,ride').split(',');
const height = Number(o.height ?? 70);
const name = o.name ?? 'now';

/** Before the game: every worker notes how long it was busy with which tile. */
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
        const q = open.get(e.data?.ticket ?? e.data?.id);
        if (!q) return;
        open.delete(e.data.ticket ?? e.data.id);
        const now = performance.now();
        jobs.push({ ...q, end: now, ms: now - Math.max(q.at, free), waited: Math.max(0, free - q.at), error: e.data.error });
        free = now;
      });
      const post = this.postMessage.bind(this);
      this.postMessage = (q, ...more) => {
        const key = q?.ticket ?? q?.plan;
        const url = typeof q?.url === 'string' ? q.url : '';
        const id = q?.plan ?? /(-?\d+_-?\d+)$/.exec(url)?.[1];
        if (key !== undefined && id) open.set(key, { id, at: performance.now(), kind: q.plan ? 'kit' : 'px' in q ? 'far' : q.classesOnly ? 'classes' : q.streetsOnly ? 'streets' : 'pictures' });
        return post(q, ...more);
      };
    }
  };
}

/** Notes what the loader begins and ends. */
const listen = () => {
  const s = window.__game.world.stream;
  const log = (window.__log = []);
  const note = (what, id, more) => log.push({ t: performance.now(), what, id, ...more });
  const wrap = (on, fn, begin, end) => {
    const own = on[fn].bind(on);
    on[fn] = (t, ...a) => {
      const from = performance.now();
      note(begin, t.id);
      const p = own(t, ...a);
      Promise.resolve(p).then(() => note(end(t), t.id, { ms: performance.now() - from, full: t.state === 'in' && !t.light }), () => note(`${begin} failed`, t.id, { ms: performance.now() - from }));
      return p;
    };
  };
  wrap(s, 'load', 'build', (t) => (t.state === 'in' ? 'in' : 'build ended'));
  wrap(s, 'raise', 'raise', (t) => (t.light ? 'raise ended' : 'raised'));
  wrap(s, 'drop', 'drop', () => 'dropped');
  wrap(s, 'foot', 'foot', () => 'footed');
  wrap(s.near, 'fetch', 'read', () => 'known');
  const lay = s.lay.bind(s);
  s.lay = (t, ...a) => {
    if (!t.laying) {
      note('lay', t.id);
      const p = lay(t, ...a);
      p.then(() => note('laid', t.id), () => note('lay ended', t.id));
      return p;
    }
    return lay(t, ...a);
  };
};

/** One leg: moves whatever he sits in and looks each picture what is there. */
const go = (page, leg) =>
  page.evaluate(async (leg) => {
    const g = window.__game;
    const p = g.player;
    const w = g.world;
    const s = w.stream;
    const c = p.car;
    const speed = leg.kmh / 3.6;
    const from = performance.now();
    (function __calibration() { while (performance.now() < from + 60); })();
    const seen = [];
    let way = leg.way;
    if (leg.road) {
      const at = c.position();
      way = g.route({ x: at.x, z: at.z }, leg.road, { for: 'car' }).points;
    }
    let [next, wedged, was] = [0, 0, { ...c.position() }];
    g.holdTime(false);
    await new Promise((done) => {
      let last = performance.now();
      const tick = (now) => {
        const at = c.position();
        const dt = now - last;
        last = now;
        let [dx, dz] = [0, 0];
        if (leg.circle) {
          const a = ((now - from) / 1000) * (speed / leg.circle);
          [dx, dz] = [Math.cos(a), Math.sin(a)];
        } else {
          while (next < way.length - 1 && Math.hypot(way[next].x - at.x, way[next].z - at.z) < Math.max(14, speed / 3)) next++;
          [dx, dz] = [way[next].x - at.x, way[next].z - at.z];
        }
        const d = Math.hypot(dx, dz) || 1;
        [dx, dz] = [dx / d, dz / d];
        const there = (m) => {
          const t = s.at(at.x + dx * m, at.z + dz * m);
          return !t || t.state === 'in' ? 2 : t.floor ? 1 : 0;
        };
        const building = s.coming;
        const passed = building && (building.x0 + 250 - at.x) * dx + (building.z0 + 250 - at.z) * dz < 0 && !(at.x > building.x0 && at.x < building.x0 + 500 && at.z > building.z0 && at.z < building.z0 + 500);
        // the tile in front of him, not begun, while one behind him is built
        seen.push({ t: now, dt, under: there(0), ahead: there(300), far: there(600), building: building?.id ?? null, laying: s.tiles.find((t) => t.laying)?.id ?? null, blocked: !!passed && there(300) < 2, x: Math.round(at.x), z: Math.round(at.z), up: s.flight });
        const v = c.body.linvel();
        if (leg.height) {
          const h = c.aboveGround?.() ?? c.height;
          c.body.setLinvel({ x: dx * speed, y: Math.max(-6, Math.min(8, (leg.height - h) * 0.8)), z: dz * speed }, true);
        } else {
          wedged = Math.hypot(at.x - was.x, at.z - was.z) < (speed * dt) / 4000 ? wedged + dt : 0;
          was = { ...at };
          if (wedged > 1500) {
            wedged = 0;
            next = Math.min(way.length - 1, next + 2);
            g.placeCar(way[next].x, way[next].z, (Math.atan2(dx, -dz) * 180) / Math.PI);
            if (p.mode === 'foot') p.enterVehicle(true);
          } else c.body.setLinvel({ x: dx * speed, y: Math.min(v.y, 1), z: dz * speed }, true);
        }
        const yaw = Math.atan2(-dx, -dz);
        c.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
        if (now - from < leg.seconds * 1000 && (leg.circle || next < way.length - 1 || Math.hypot(way[next].x - at.x, way[next].z - at.z) > 60)) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    return { from, to: performance.now(), seen };
  }, leg);

/** Milliseconds of the main thread beside the drawing, by the tile that was being built. */
function beside(profile, r) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map(profile.nodes.flatMap((n) => (n.children ?? []).map((c) => [c, n.id])));
  const kind = new Map();
  const kindOf = (id) => {
    if (kind.has(id)) return kind.get(id);
    let k = 'loader';
    for (let n = id; n !== undefined; n = parent.get(n)) {
      const f = nodes.get(n).callFrame.functionName;
      if (['frame', 'tick', '__calibration', '(idle)', '(program)', '(garbage collector)'].includes(f)) k = f;
    }
    kind.set(id, k);
    return k;
  };
  let now = profile.startTime;
  const at = profile.timeDeltas.map((d) => (now += d));
  const mark = profile.samples.findIndex((id) => kindOf(id) === '__calibration');
  const shift = mark < 0 ? 0 : at[mark] / 1000 - r.from;
  const out = {};
  let k = 0;
  for (let i = 0; i < at.length; i++) {
    if (kindOf(profile.samples[i]) !== 'loader') continue;
    const t = at[i] / 1000 - shift;
    while (k < r.seen.length - 1 && r.seen[k + 1].t <= t) k++;
    const id = r.seen[k]?.building ?? r.seen[k]?.laying ?? 'nobody';
    out[id] = (out[id] ?? 0) + profile.timeDeltas[i] / 1000;
  }
  return out;
}

const stop = await serve();
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1512, height: 895 } });
const notes = new Map();
let during = 'start';
const firstIn = {}; // the leg in which a message came first
const note = (t) => (firstIn[t] ??= during, notes.set(t, (notes.get(t) ?? 0) + 1));
const shot = (what) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/passed-${name}-${what}.png` });
page.on('pageerror', (e) => note(`page error: ${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).map((l) => l.trim().replace(/^at |https?:\/\/[^/]*/g, '')).join(' < ')}`));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && note(`${m.type()}: ${m.text().slice(0, 200)}`));
const files = [];
const tileIn = (url) => /(?:^|\/)(-?\d+_-?\d+)(?=[./]|$)/.exec(new URL(url).pathname)?.[1] ?? null;
page.on('requestfinished', async (r) => {
  const a = await r.response().catch(() => null);
  files.push({ at: Date.now(), id: tileIn(r.url()), path: new URL(r.url()).pathname, bytes: Number(a?.headers()['content-length'] ?? 0) });
});
page.on('requestfailed', (r) => files.push({ at: Date.now(), id: tileIn(r.url()), path: new URL(r.url()).pathname, bytes: 0, aborted: r.failure()?.errorText }));
await page.addInitScript(prepare);
await page.goto(`http://127.0.0.1:${PORT}/?start=schloss&as=player`);
await page.waitForFunction(() => window.__game?.isReady(), null, { timeout: 300_000, polling: 200 });
await page.evaluate(() => {
  const g = window.__game;
  g.start(true);
  g.holdTime(true);
  g.setQuality('medium');
  g.weather?.setWeather?.('fair', { now: true });
});
await page.evaluate(listen);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });

const HOME = { x: 750, z: -4750, deg: 180 };
const plans = {
  fly: { kmh: Number(o.kmh ?? 190), height, seconds: 140, way: [{ x: 750, z: 1200 }] },
  circle: { kmh: 110, height, seconds: 45, circle: 150 },
  high: { kmh: 190, height: 160, seconds: 45, way: [{ x: 3400, z: -400 }] },
  ride: { kmh: Number(o.ride ?? 200), seconds: 150, road: { x: -150, z: -3900 } },
};
const out = { at: new Date().toISOString(), name, legs: {} };
const memory = () => page.evaluate(async () => {
  const g = window.__game;
  const i = g.world.stream.host.renderer.info.memory;
  return { geometries: i.geometries, textures: i.textures, solids: g.player.physics.world.colliders.len(), loaded: g.world.stream.stats().loaded.length, errors: g.world.stream.stats().errors, heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6) };
});
let aloft = false;
for (const leg of legs) {
  during = leg;
  if (leg === 'jump') {
    // away in the middle of building: over an unloaded place, then somewhere else
    const from = await page.evaluate(() => performance.now());
    const t0 = Date.now();
    await page.evaluate(async () => {
      const g = window.__game;
      const s = g.world.stream;
      g.holdTime(false);
      for (const [x, z] of [[3750, -3250], [-2250, -5250], [750, -4750]]) {
        g.teleport(x, z, 0);
        const until = performance.now() + 5000;
        while (performance.now() < until) await new Promise((r) => requestAnimationFrame(r));
      }
    });
    await page.waitForFunction(() => { const s = window.__game.world.stream.stats(); return !s.coming && !s.missing && !s.going; }, null, { timeout: 180_000, polling: 300 }).catch(() => note('jump: never settled'));
    out.legs.jump = await sum({ from, to: await page.evaluate(() => performance.now()), seen: [] }, {}, t0);
    aloft = false;
    continue;
  }
  const plan = plans[leg];
  if (plan.height && !aloft) {
    await stand(page, HOME);
    const where = await page.evaluate(({ height, home }) => {
      const g = window.__game;
      const before = g.player.getPosition();
      g.teleport(home.x, home.z);
      g.player.swapCar('helicopter', { x: home.x, z: home.z, heading: Math.PI });
      g.teleport(home.x + 3, home.z);
      g.player.enterVehicle(true);
      const c = g.player.car;
      const b = c.position();
      c.body.setTranslation({ x: home.x, y: b.y + height, z: home.z }, true);
      return { before, car: b, mode: g.player.mode };
    }, { height, home: HOME });
    console.log('start of the flight', JSON.stringify(where));
    aloft = true;
  } else if (!plan.height) {
    aloft = false;
    await page.evaluate(() => {
      const g = window.__game;
      const a = g.nearestRoad(1226, 300, { for: 'car' });
      g.teleport(a.x, a.z);
      g.player.swapCar('hatch', { x: a.x, z: a.z, heading: a.heading });
      g.teleport(a.x + 2, a.z);
      g.player.enterVehicle(true);
    });
    await page.waitForTimeout(1000);
    await page.waitForFunction(() => { const s = window.__game.world.stream.stats(); return !s.coming && !s.missing && !s.going; }, null, { timeout: 180_000, polling: 300 }).catch(() => note('ride: start never settled'));
  }
  const t0 = Date.now();
  await cdp.send('Profiler.start');
  const r = await go(page, plan);
  if (leg === 'fly') await shot('fly');
  const { profile } = await cdp.send('Profiler.stop');
  out.legs[leg] = await sum(r, beside(profile, r), t0);
  console.log(leg, JSON.stringify(out.legs[leg]));
  if (leg === 'ride' && process.env.SHOTS) {
    // slow again: the light tiles near him get their details
    await page.evaluate(() => window.__game.player.car.body.setLinvel({ x: 0, y: 0, z: 0 }, true));
    await page.waitForTimeout(20_000);
    out.slowed = await page.evaluate(() => { const s = window.__game.world.stream.stats(); return { loaded: s.loaded.length, light: s.light.length }; });
    await shot('slowed');
  }
}

/** The leg in numbers. "Never shown": not in the picture, whole or its ground, at any time from its start until now. */
async function sum(r, script, t0) {
  const { log, jobs } = await page.evaluate((from) => ({ log: window.__log.filter((e) => e.t >= from), jobs: window.__jobs.filter((j) => j.end >= from) }), r.from);
  const was = new Set(await page.evaluate(() => window.__game.world.stream.stats().loaded));
  const of = (what) => log.filter((e) => e.what === what);
  const ids = (what) => new Set(of(what).map((e) => e.id));
  const whole = new Set([...ids('in'), ...ids('drop'), ...was]);
  const ground = new Set([...whole, ...ids('laid')]);
  const split = (list, id, n) => {
    const all = list.reduce((s, e) => s + n(e), 0);
    const lost = list.filter((e) => !ground.has(id(e))).reduce((s, e) => s + n(e), 0);
    const bare = list.filter((e) => !whole.has(id(e))).reduce((s, e) => s + n(e), 0);
    return { all: Math.round(all * 10) / 10, neverWhole: Math.round(bare * 10) / 10, neverAnything: Math.round(lost * 10) / 10 };
  };
  // plans of the street kit are for tiles with all their details only
  const full = new Set([...log.filter((e) => (e.what === 'in' && e.full) || e.what === 'raised').map((e) => e.id), ...(await page.evaluate(() => { const s = window.__game.world.stream.stats(); return s.loaded.filter((id) => !s.light.includes(id)); }))]);
  const again = (what) => Math.max(0, ...Object.values(Object.groupBy(of(what), (e) => e.id)).map((l) => l.length));
  const mine = jobs.filter((j) => j.kind !== 'far');
  const sent = files.filter((f) => f.at >= t0 && f.id && !f.path.includes('/overview/'));
  const share = (f) => Math.round((100 * r.seen.filter(f).reduce((s, x) => s + x.dt, 0)) / Math.max(1, r.seen.reduce((s, x) => s + x.dt, 0)));
  const byKind = Object.fromEntries(['classes', 'pictures', 'streets', 'kit'].map((k) => {
    const l = mine.filter((j) => j.kind === k);
    return [k, { jobs: l.length, ...(k === 'kit' && { neverFull: Math.round(l.filter((j) => !full.has(j.id)).reduce((s, j) => s + j.ms, 0) / 100) / 10 }), ended: l.filter((j) => j.error).length, seconds: split(l, (j) => j.id, (j) => j.ms / 1000) }];
  }));
  // was it still in front of him when it came?
  const late = of('in').filter((e) => {
    const at = r.seen.findLast((s) => s.t <= e.t);
    const [i, j] = e.id.split('_').map(Number);
    const n = r.seen.indexOf(at);
    const b = r.seen[Math.max(0, n - 10)];
    return at && b && (i * 500 + 250 - at.x) * (at.x - b.x) + (j * 500 + 250 - at.z) * (at.z - b.z) < 0 && !(Math.floor(at.x / 500) === i && Math.floor(at.z / 500) === j);
  }).length;
  return {
    seconds: Math.round((r.to - r.from) / 1000), pictures: r.seen.length, from: r.seen[0] && [r.seen[0].x, r.seen[0].z], to: r.seen.length ? [r.seen.at(-1).x, r.seen.at(-1).z] : null,
    tiles: {
      read: of('read').length, readTwice: again('read'), readFailed: of('read failed').length,
      groundBegun: of('lay').length, groundLaid: of('laid').length, groundEnded: of('lay ended').length,
      built: of('build').length, cameIn: of('in').length, cameInBehindHim: late, givenUp: of('build ended').length, mostGivenUpOfOne: again('build ended'), mostTriesOfOne: again('build'), mostLaysOfOne: again('lay'), raised: `${of('raised').length} of ${of('raise').length}`,
    },
    buildSeconds: split([...of('in'), ...of('build ended')], (e) => e.id, (e) => e.ms / 1000),
    workerSeconds: byKind, allWorkers: split(mine, (j) => j.id, (j) => j.ms / 1000),
    mainSeconds: split(Object.entries(script), (e) => e[0], (e) => e[1] / 1000),
    megabytes: split(sent, (f) => f.id, (f) => f.bytes / 1e6), files: sent.length, aborted: sent.filter((f) => f.aborted).length,
    far: { jobs: jobs.filter((j) => j.kind === 'far').length, seconds: Math.round(jobs.filter((j) => j.kind === 'far').reduce((s, j) => s + j.ms, 0) / 100) / 10 },
    there: { under: share((s) => s.under === 2), underGround: share((s) => s.under > 0), ahead300: share((s) => s.ahead === 2), ahead300Ground: share((s) => s.ahead > 0), ahead600: share((s) => s.far === 2) },
    aheadWaitedBehindPassed: Math.round(r.seen.filter((s) => s.blocked).reduce((a, s) => a + s.dt, 0) / 100) / 10,
    flight: [...new Set(r.seen.map((s) => s.up))], memory: await memory(),
  };
}

during = 'end';
// home again and quiet: what is left over is lost
await page.evaluate(() => window.__game.teleport(750, -4750, 0));
await page.waitForTimeout(3000);
await page.waitForFunction(() => { const s = window.__game.world.stream.stats(); return !s.coming && !s.missing && !s.going && !s.leaving; }, null, { timeout: 180_000, polling: 500 }).catch(() => note('end: never settled'));
await page.waitForTimeout(2000);
out.end = await memory();
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/passed-${name}.png` });
out.notes = Object.fromEntries(notes);
out.firstIn = firstIn;
writeFileSync(outFile(`passed-${name}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ end: out.end, notes: out.notes }));
await browser.close();
stop();
process.exit(0);
