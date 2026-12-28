// What a player gets (`?as=player`), and what single parts cost (docs/dev/perf.md).
//   node tools/perf/player.mjs spots                      places at low, medium, high in turns
//   node tools/perf/player.mjs start [--fresh] [--mbit=50] one start: times, bytes by kind, long tasks, profile
//   node tools/perf/player.mjs drive [--throttle=4]        real-time rides through town and on the motorway
//   node tools/perf/player.mjs hold                       keeps a started game open; the others measure in it with --attach
//   node tools/perf/player.mjs path [--times=3]            fixed line at fixed speed, the car is set
//   node tools/perf/player.mjs still                       two places with all tiles loaded, as a player gets it
//   node tools/perf/player.mjs cost                        profile, memory by kind, every part left out in turns
//   node tools/perf/player.mjs look [--off=] --tag=        pictures of two places, with and without a part
//   node tools/perf/player.mjs parts --off=a,b+c           everything against everything without a; without b and c
// Options: --pixels= (of the screen, per point; 2 as on a Retina screen, 1 as on many laptops), --rounds=, --spots=, --quality=low,medium. Needs the build of tools/perf/build.mjs. Results: test-results/perf/player-*.json
import { appendFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import os from 'node:os';
import { PORT, launch, newShaders, outFile, prepare, serve } from './lib.mjs';

const mode = process.argv[2];
const o = Object.fromEntries(process.argv.slice(3).map((a) => /^--([\w-]+)(?:=(.*))?$/.exec(a)).filter(Boolean).map((m) => [m[1], m[2] ?? true]));
const rounds = Number(o.rounds) || 7;
const file = outFile(`player-${mode}${o.tag ? `-${o.tag}` : ''}.jsonl`);
const load = () => Math.round(os.loadavg()[0]);
const PIXELS = Number(o.pixels) || 2;
const SIZE = { width: 1512, height: 895 };
const doors = new Map();
const door = async (page) => doors.get(page) ?? doors.set(page, await page.context().newCDPSession(page)).get(page);

/** Device pixels per point of the screen (--pixels=). An attached browser forgets them, so they are set again before each measurement. */
async function screen(page) {
  const there = () => page.evaluate(() => window.devicePixelRatio);
  if ((await there()) === PIXELS) return;
  await (await door(page)).send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: PIXELS, mobile: false });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(500);
  if ((await there()) !== PIXELS) throw new Error('the pixels per point of the screen cannot be set to ' + PIXELS);
}

/** Notes a row, with the state of the machine and what is really drawn: pixels per point of the screen and of the picture. */
const say = async (page, row) => {
  const pixels = await page.evaluate(() => {
    const l = window.__game?.look();
    return { screen: window.devicePixelRatio, drawn: l?.pixelRatio, width: l?.width };
  });
  const all = { load: load(), swap: swap(), power: power(), pixels, ...row };
  appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...all })}\n`);
  console.log(JSON.stringify(all));
};

/** A picture of the page; Playwright's own puts the screen of an attached browser back. */
async function shot(page, path) {
  await screen(page);
  const { data } = await (await door(page)).send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
  writeFileSync(path, Buffer.from(data, 'base64'));
}
const sorted = (a) => [...a].sort((p, q) => p - q);
const at = (a, s) => sorted(a)[Math.min(a.length - 1, Math.floor(a.length * s))] ?? 0;
const r1 = (v) => Math.round(v * 10) / 10;

/** `eye`/`to`: a free camera; without: the player stands there. */
const SPOTS = [
  { name: 'start', near: [-6663, -8418], deg: 7 },
  { name: 'avenue', x: 249.5, z: -466, deg: 0, eye: [249.5, -470, 1.3], to: [251, -540, 0.8] },
  { name: 'pond', x: 108.5, z: -1041, deg: 180, eye: [108.5, -1037, 1.7], to: [99, -888, 6] },
  { name: 'oldtown', near: [-6395, -8390], deg: 90 },
  { name: 'motorway', road: [-6150.4, -4438.7] },
].filter((s) => !o.spots || String(o.spots).split(',').includes(s.name));

async function open(browser, { off = '', fresh = false, before = null, url = `http://127.0.0.1:${PORT}/` } = {}) {
  const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: PIXELS });
  const page = await context.newPage();
  page.setDefaultTimeout(1_800_000);
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  await page.addInitScript(prepare);
  // open jobs of the workers, by worker: `quiet` waits for them
  await page.addInitScript(() => {
    window.__jobs = {};
    window.__jobMs = [];
    const Own = window.Worker;
    window.Worker = class extends Own {
      constructor(url, o) {
        super(url, o);
        this.id = `${String(url).split('/').pop()}`;
        this.asked = [];
        this.addEventListener('message', () => {
          window.__jobs[this.id]--;
          window.__jobMs.push([this.id, Math.round(performance.now() - (this.asked.shift() ?? 0))]);
        });
      }
      postMessage(...a) {
        window.__jobs[this.id] = (window.__jobs[this.id] ?? 0) + 1;
        this.asked.push(performance.now());
        return super.postMessage(...a);
      }
    };
  });
  if (fresh) await page.addInitScript(newShaders, String(Math.floor(Math.random() * 1e4)).padStart(4, '0'));
  await before?.(page);
  const t0 = Date.now();
  await page.goto(`${url}?as=player&on=perf${off ? `&off=${off}` : ''}`);
  await page.waitForFunction(() => window.__game?.isReady(), null, { polling: 100 });
  return { page, readyMs: Date.now() - t0 };
}

/** Puts a gate before every draw call: `window.__skip` = parts of the scene that are not drawn, 'shadows' = all shadow passes. */
const gate = (page) =>
  page.evaluate(async () => {
    const g = window.__game;
    const SORTING = /^(world|view driven|vegetation|dressing|tile .*|)$/;
    const known = new WeakMap();
    window.__skip = new Set();
    const partOf = (o) => {
      let part = known.get(o);
      if (part) return part;
      if (!o.parent) return 'finishing';
      const names = [];
      for (let p = o; p?.parent; p = p.parent) names.unshift(p.name);
      const name = names.find((n) => !SORTING.test(n)) ?? 'without a name';
      part = /^(street|structure) .*\//.test(name) || /^structure /.test(name) ? 'streets' : name.replace(/^(landmark|person|props|bridges?|barriers|house shadows|ground)\b.*$/, '$1').replace(/[-_]?\d+.*$/, '').trim() || 'without a name';
      known.set(o, part);
      return part;
    };
    const was = g.scene.onBeforeRender;
    await new Promise((done) => {
      g.scene.onBeforeRender = function (renderer, ...a) {
        g.scene.onBeforeRender = was;
        const own = renderer.renderBufferDirect;
        renderer.renderBufferDirect = (...b) => {
          if (window.__skip.size && ((window.__skip.has('shadows') && g.perf.shadow) || window.__skip.has(partOf(b[4])))) return;
          own.apply(renderer, b);
        };
        done();
        return was?.call(this, renderer, ...a);
      };
      g.benchFrames(1);
    });
  });

const settled = (page) =>
  page.waitForFunction(() => {
    const w = window.__game.world;
    const s = w.stream?.stats();
    const f = w.overview?.stats();
    return (!s || (!s.coming && !s.going && s.missing === 0)) && (!f || (f.missing === 0 && f.pending === 0));
  }, null, { timeout: 120_000, polling: 500 }).catch(() => console.log('did not settle'));

/** No tile coming or missing and nothing answered or asked for five seconds; seconds it took, or what was still open. */
async function quiet(page, limit) {
  const from = Date.now();
  let [was, since] = ['', Date.now()];
  let open;
  while (Date.now() - from < limit * 1000) {
    const [busy, jobs] = await page.evaluate(() => {
      const s = window.__game.world.stream.stats();
      return [!!s.coming || !!s.going || s.missing > 0, `missing ${s.missing}, coming ${s.coming}, jobs ${JSON.stringify(window.__jobs)} ${s.known}`];
    });
    open = jobs;
    if (busy || jobs !== was) [was, since] = [jobs, Date.now()];
    else if (Date.now() - since > 5000) return Math.round((Date.now() - from) / 1000);
    await page.waitForTimeout(500);
  }
  return `not quiet after ${limit}: ${open}`;
}

const begin = (page, { summer = true } = {}) =>
  page.evaluate(async (summer) => {
    const g = window.__game;
    window.__still(false);
    if (!g.isStarted()) g.start(true);
    await new Promise((r) => setTimeout(r, 1500));
    g.holdTime(true);
    if (summer) g.setDate('2026-07-01', 12.7);
    g.weather.setWeather('clear', { now: true });
    g.advance(0.5);
  }, summer);

/** Free camera again after every step, for the player's own camera puts itself back. */
async function stand(page, spot) {
  await page.evaluate((s) => {
    const g = window.__game;
    window.__still(false);
    g.freeCamera(null);
    if (s.start) {
      window.__home ??= { ...g.player.getPosition() };
      g.teleport(window.__home.x, window.__home.z, 7);
    } else if (s.near || s.road) {
      const [x, z] = s.near ?? s.road;
      const a = g.nearestRoad(x, z, { for: s.road ? 'car' : 'foot', maxDistance: 60 }) ?? { x, z, heading: 0 };
      g.teleport(a.x, a.z, s.deg ?? (-a.heading * 180) / Math.PI);
      s.deg ??= (-a.heading * 180) / Math.PI;
    } else g.teleport(s.x, s.z, s.deg);
    g.setCamera({ ...(s.deg !== undefined && { compassDeg: s.deg }), pitch: 0.08 });
    g.advance(0.3);
  }, spot);
  await page.waitForTimeout(1500);
  await settled(page);
  await page.evaluate(() => void window.__game.advance(4));
  await page.waitForTimeout(2500);
  await settled(page);
  await page.evaluate((s) => {
    const g = window.__game;
    if (s.eye) g.freeCamera([s.eye[0], g.world.standAt(s.eye[0], s.eye[1]) + s.eye[2], s.eye[1]], [s.to[0], g.world.standAt(s.to[0], s.to[1]) + s.to[2], s.to[1]]);
    window.__still(true);
  }, spot);
}

const bench = (page, n) =>
  page.evaluate((n) => {
    const g = window.__game;
    window.__still(true);
    g.benchFrames(5);
    const f = g.benchFrames(n);
    const r = g.state().renderer;
    const { draws, systems } = g.perf.last;
    return { all: f.map((x) => x.all), script: f.map((x) => x.script), calls: Object.values(draws).reduce((s, d) => s + d.calls + d.shadowCalls, 0), triangles: Object.values(draws).reduce((s, d) => s + d.triangles + d.shadowTriangles, 0), programs: r.programs, textures: r.textures, geometries: r.geometries, draws, systems, slowSystems: null };
  }, n);

const memory = (page) =>
  page.evaluate(() => {
    globalThis.gc?.();
    const sum = (m) => Math.round([...m.values()].reduce((a, b) => a + b, 0) / 1e6);
    return { heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6), textureMB: sum(window.__gpuBytes.textures), geometryMB: sum(window.__gpuBytes.buffers), targetMB: sum(window.__gpuBytes.targets) };
  });

const digest = (got) => {
  const all = got.map((g) => at(g.all, 0.5));
  return { ms: r1(at(all, 0.5)), least: r1(Math.min(...all)), worstRound: r1(Math.max(...all)), p99: r1(at(got.flatMap((g) => g.all), 0.99)), script: r1(at(got.map((g) => at(g.script, 0.5)), 0.5)), calls: got.at(-1).calls, triangles: got.at(-1).triangles, programs: got.at(-1).programs, textures: got.at(-1).textures };
};

/** Pictures as a player gets them, for some seconds. */
const plain = (page, seconds) =>
  page.evaluate(async (seconds) => {
    const g = window.__game;
    window.__still(false);
    g.holdTime(false);
    await new Promise((r) => setTimeout(r, 1000));
    const f = [];
    await new Promise((done) => {
      let last = performance.now();
      const end = last + seconds * 1000;
      const tick = (now) => {
        f.push([now - last, g.perf.last.ms]);
        last = now;
        if (now < end) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    g.holdTime(true);
    const ms = f.slice(1).map((x) => x[0]).sort((a, b) => a - b);
    const script = f.slice(1).map((x) => x[1]).sort((a, b) => a - b);
    const q = (a, s) => Math.round(a[Math.min(a.length - 1, Math.floor(a.length * s))] * 10) / 10;
    return { fps: Math.round((1000 * ms.length) / ms.reduce((a, b) => a + b, 0)), median: q(ms, 0.5), p99: q(ms, 0.99), worst: q(ms, 1), script: q(script, 0.5) };
  }, seconds);

/** The car is set along a line, so that nothing can stop it. */
const RUNS = {
  benrath: { kmh: 50, seconds: 50, way: [[300, -640], [-150, -3900]] },
  motorway: { kmh: 130, seconds: 35, way: [[-6150.4, -4438.7], [-7299.9, -1184.9]] },
};
const along = (page, run) =>
  page.evaluate(async ({ kmh, seconds, way }) => {
    const g = window.__game;
    const p = g.player;
    const w = g.world;
    const speed = kmh / 3.6;
    const line = g.route({ x: way[0][0], z: way[0][1] }, { x: way[1][0], z: way[1][1] }, { for: 'car' }).points;
    const at = [0];
    for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
    const spot = (m) => {
      let i = 1;
      while (i < line.length - 1 && at[i] < m) i++;
      const t = Math.min(1, (m - at[i - 1]) / (at[i] - at[i - 1] || 1));
      const [a, b] = [line[i - 1], line[i]];
      return { i, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(a.x - b.x, a.z - b.z) };
    };
    const s0 = spot(0);
    if (p.mode !== 'car') {
      g.placeCar(s0.x, s0.z, (-s0.yaw * 180) / Math.PI);
      g.teleport(s0.x + 2, s0.z);
      p.enterVehicle(true);
    }
    g.freeCamera(null);
    window.__still(false);
    g.holdTime(false);
    const frames = [];
    const missingAtStart = w.stream.stats().missing;
    await new Promise((done) => {
      const from = performance.now();
      let last = from;
      let m = 0;
      const tick = (now) => {
        // no more than 0.1 s of way in one picture, as in the game (main.ts): farther would be a jump, after which the grass lays everything at once
        m = Math.min(at[at.length - 1], m + speed * Math.min(0.1, (now - last) / 1000));
        const begun = performance.now();
        const s = spot(m);
        const body = p.car.body;
        const y = body.translation().y;
        const floor = w.standAt(s.x, s.z);
        body.setTranslation({ x: s.x, y: floor !== null && Math.abs(floor - y) < 4 ? Math.max(y, floor + 0.3) : y, z: s.z }, true);
        body.setRotation({ x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) }, true);
        body.setLinvel({ x: -Math.sin(s.yaw) * speed, y: Math.min(0.5, body.linvel().y), z: -Math.cos(s.yaw) * speed }, true);
        const st = w.stream.stats();
        const shown = new Set(st.loaded);
        let ahead = 0;
        for (let k = s.i, px = s.x, pz = s.z; k < line.length && ahead < 1200; k++) {
          const id = w.stream.tileAt(line[k].x, line[k].z);
          if (id && !shown.has(id)) break;
          ahead += Math.hypot(line[k].x - px, line[k].z - pz);
          [px, pz] = [line[k].x, line[k].z];
        }
        frames.push({ mine: performance.now() - begun, ms: now - last, script: g.perf.last.ms, systems: g.perf.last.systems, coming: st.coming, here: shown.has(w.stream.tileAt(s.x, s.z)), ahead, missing: st.missing, m, q: g.look().quality });
        last = now;
        if (now - from < seconds * 1000 && m < at[at.length - 1]) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    g.holdTime(true);
    const f = frames.slice(3);
    const time = (l) => l.reduce((a, x) => a + x.ms, 0);
    const share = (l) => Math.round((1000 * time(l)) / time(f)) / 10;
    const list = (k) => f.map((x) => x[k]).sort((a, b) => a - b);
    const q = (a, s) => Math.round(a[Math.min(a.length - 1, Math.floor(a.length * s))] * 10) / 10;
    const systems = {};
    for (const x of f) for (const [k, v] of Object.entries(x.systems)) systems[k] = (systems[k] ?? 0) + v / f.length;
    return {
      kmh, missingAtStart, ownCost: q(list('mine'), 0.99), metres: Math.round(f.at(-1).m), fps: Math.round((1000 * f.length) / time(f)), median: q(list('ms'), 0.5), p99: q(list('ms'), 0.99), worst: q(list('ms'), 1), script: q(list('script'), 0.5), over33: share(f.filter((x) => x.ms > 34)),
      tileLoading: share(f.filter((x) => x.coming)), judged: share(f.filter((x) => !x.coming && x.ms <= 250)), notDrawnHere: share(f.filter((x) => !x.here)), aheadMedian: q(list('ahead'), 0.5), aheadLeast: q(list('ahead'), 0), missingEnd: f.at(-1).missing, levels: [...new Set(f.map((x) => x.q))],
      systems: Object.fromEntries(Object.entries(systems).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => [k, Math.round(v * 10) / 10])),
    };
  }, run);

const swap = () => execSync('sysctl -n vm.swapusage 2>/dev/null || true').toString().replace(/.*used = (\S+).*/s, '$1');

const power = () => {
  const t = os.platform() === 'darwin' ? execSync('pmset -g batt').toString() : '';
  return `${/AC Power/.test(t) ? 'mains' : /Battery Power/.test(t) ? 'battery' : 'unknown'} ${/(\d+)%/.exec(t)?.[1] ?? '?'} %`;
};
// on battery the processor may be slowed: such numbers are not comparable
if (power().startsWith('battery') && !o.battery) {
  console.log('on battery, nothing measured (--battery measures all the same)');
  process.exit(3);
}

const stop = mode === 'live' || o.attach ? () => {} : await serve();
// `hold` keeps a started game open, and `--attach` measures in it: a start takes minutes on a busy machine
const { chromium } = await import('@playwright/test');
const DOOR = PORT + 1;
const browser = o.attach
  ? await chromium.connectOverCDP(`http://127.0.0.1:${DOOR}`)
  : mode === 'hold'
    ? await chromium.launch({ channel: 'chromium', headless: true, args: [`--remote-debugging-port=${DOOR}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'] })
    : await launch();
const held = async () => {
  const page = browser.contexts()[0].pages()[0];
  page.setDefaultTimeout(1_800_000);
  await screen(page);
  return { page, readyMs: null };
};
const end = async () => {
  if (o.attach) process.exit(0);
  await browser.close();
  stop();
  process.exit(0);
};
console.log('pid', process.pid);

if (mode === 'hold') {
  const { page, readyMs } = await open(browser);
  await say(page, { held: true, readyMs, memory: await memory(page), warmUp: await page.evaluate(() => window.__game.warmUp()) });
  await page.evaluate(() => window.__still(true));
  await new Promise(() => {});
}

if (mode === 'spots') {
  const { page, readyMs } = o.attach ? await held() : await open(browser);
  const proof = await page.evaluate(() => ({ animals: window.__game.animals() !== null, traffic: !!window.__game.traffic, look: window.__game.look() }));
  await say(page, { readyMs, proof, title: await memory(page) });
  for (const season of o.season === 'both' ? ['winter', 'summer'] : [o.season ?? 'summer']) {
    await begin(page, { summer: season === 'summer' });
    for (const spot of SPOTS) {
      await stand(page, spot);
      const got = { low: [], medium: [], high: [] };
      const quality = o.quality ? String(o.quality).split(',') : ['low', 'medium', 'high'];
      for (let r = 0; r < rounds; r++) {
        for (const q of r % 2 ? [...quality].reverse() : quality) {
          await page.evaluate((q) => (window.__still(false), window.__game.setQuality(q)), q);
          await page.waitForTimeout(900);
          got[q].push(await bench(page, 14));
          if (r === 1) await shot(page, outFile(`player-${season}-${spot.name}-${q}.jpg`));
        }
      }
      for (const q of quality) await say(page, { season, spot: spot.name, quality: q, ...digest(got[q]), draws: got[q].at(-1).draws, systems: got[q].at(-1).systems });
      if (o.leave) {
        // what the drawing of each part costs: left out and drawn in turns
        await gate(page);
        for (const q of String(o.leave === true ? 'medium' : o.leave).split(',')) {
          await page.evaluate((q) => (window.__still(false), window.__game.setQuality(q)), q);
          await page.waitForTimeout(1500);
          const first = await bench(page, 6);
          const weight = Object.entries(first.draws).map(([k, d]) => [k, d.calls + d.shadowCalls, d.triangles + d.shadowTriangles]);
          const parts = ['(nothing)', 'shadows', ...weight.filter(([k, c, t]) => k !== 'finishing' && (c > 8 || t > 30000)).sort((a, b) => b[2] - a[2]).slice(0, 16).map(([k]) => k)];
          const specs = { 'no ambient shadow': { ao: 'off' }, 'one device pixel': { pixelRatio: 1 }, 'half the pixels': { pixelRatio: 0.7 }, 'no smoothing': { samples: 0 } };
          for (const part of [...parts, ...Object.keys(specs)]) {
            const [saves, script, all] = [[], [], []];
            for (let r = 0; r < rounds; r++) {
              const t = {};
              for (const on of r % 2 ? [true, false] : [false, true]) {
                await page.evaluate(({ part, on, spec, q }) => {
                  window.__skip.clear();
                  if (!spec) return void (on && window.__skip.add(part));
                  if (on) window.__game.trySpec(spec);
                  else window.__game.setQuality(q);
                }, { part, on, spec: specs[part] ?? null, q });
                t[on] = await bench(page, 8);
              }
              saves.push(at(t[false].all, 0.5) - at(t[true].all, 0.5));
              script.push(at(t[false].script, 0.5) - at(t[true].script, 0.5));
              all.push(at(t[false].all, 0.5));
            }
            await page.evaluate((q) => (window.__skip.clear(), window.__game.setQuality(q)), q);
            const w = weight.find(([k]) => k === part);
            await say(page, { season, spot: spot.name, quality: q, leftOut: part, saves: r1(at(saves, 0.5)), savesScript: r1(at(script, 0.5)), sameSign: Math.round((100 * saves.filter((x) => x > 0).length) / rounds), of: r1(at(all, 0.5)), rounds: saves.map(r1), calls: w?.[1], triangles: w?.[2] });
          }
        }
      }
      await say(page, { season, spot: spot.name, memory: await memory(page), where: await page.evaluate(() => window.__game.player.getPosition()) });
    }
  }
  await end();
}

/** Kind of a file by its address. */
const kind = (path) =>
  /\/vegetation\//.test(path) ? 'trees and plants' : /\/world(-full)?\/tiles\//.test(path) ? (/(webp|jpg|png|ktx2)$/.test(path) ? 'world: ground pictures' : 'world: tiles') : /\/world(-full)?\/houses\//.test(path) ? 'world: houses' : /\/world(-full)?\/roads\//.test(path) ? 'world: roads' : /\/world(-full)?\//.test(path) ? 'world: rest' : /\/overview\//.test(path) ? 'far view' : /\/models\/vehicles|\/vendor\/.*(car|vehicle|jet|amphib)/.test(path) ? 'models: vehicles' : /\/models\//.test(path) ? 'models: rest' : /\/vendor\//.test(path) ? 'vendor (animals, people, cars)' : /\/textures\//.test(path) ? 'textures' : /\/(audio|radio)\//.test(path) ? 'sound' : /\.(js|css|html|wasm)$|\/$/.test(path) ? 'program' : 'other';

if (mode === 'start' || mode === 'live') {
  for (let n = 0; n < (Number(o.times) || 1); n++) {
    const got = new Map();
    const planned = {};
    let cdp;
    let readyAt = 0;
    const { page, readyMs } = await open(browser, {
      fresh: !!o.fresh,
      off: o.off && o.off !== true ? o.off : '',
      url: mode === 'live' ? 'https://rheinewelt.de/0211/' : undefined,
      before: async (page) => {
        // the workers ask for it whenever they plan a tile
        page.context().on('request', (r) => { const m = /tiles\/([^/]+)\/surface\.png/.exec(r.url()); if (m) planned[m[1]] = (planned[m[1]] ?? 0) + 1; });
        cdp = await page.context().newCDPSession(page);
        await cdp.send('Network.enable');
        if (o.mbit) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 30, downloadThroughput: (Number(o.mbit) * 1e6) / 8, uploadThroughput: 2e6 });
        if (o.throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(o.throttle) });
        cdp.on('Network.requestWillBeSent', (e) => got.set(e.requestId, { url: e.request.url, bytes: 0, from: e.timestamp }));
        cdp.on('Network.responseReceived', (e) => Object.assign(got.get(e.requestId) ?? {}, { status: e.response.status, encoding: e.response.headers['content-encoding'] ?? e.response.headers['Content-Encoding'], cache: e.response.headers['cache-control'] ?? e.response.headers['Cache-Control'], cached: e.response.fromDiskCache, protocol: e.response.protocol }));
        cdp.on('Network.loadingFinished', (e) => { const g = got.get(e.requestId); if (g) Object.assign(g, { bytes: e.encodedDataLength, end: e.timestamp, before: !readyAt }); });
        await page.addInitScript(() => {
          window.__long = [];
          new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => [Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] });
          const t = setInterval(() => { if (window.__game?.state().frames >= 1) { window.__firstAt = performance.now(); clearInterval(t); } }, 20);
        });
        if (!o['no-profile'] && mode !== 'live') {
          await cdp.send('Profiler.enable');
          await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
          await cdp.send('Profiler.start');
        }
      },
    });
    readyAt = Date.now();
    const files = [...got.values()].filter((g) => g.before && /^http/.test(g.url));
    const by = {};
    for (const f of files) {
      const k = kind(new URL(f.url).pathname);
      by[k] ??= { files: 0, MB: 0 };
      by[k].files++;
      by[k].MB += f.bytes / 1e6;
    }
    for (const k of Object.values(by)) k.MB = r1(k.MB);
    let busy;
    if (!o['no-profile'] && mode !== 'live') {
      const { profile } = await cdp.send('Profiler.stop');
      const nodes = new Map(profile.nodes.map((x) => [x.id, x]));
      const parent = new Map(profile.nodes.flatMap((x) => (x.children ?? []).map((c) => [c, x.id])));
      const [own, under] = [{}, {}];
      profile.samples.forEach((id, i) => {
        const ms = profile.timeDeltas[i] / 1000;
        const f = nodes.get(id).callFrame;
        own[f.functionName || `?${f.url.split('/').pop()}:${f.lineNumber}`] = (own[f.functionName || `?${f.url.split('/').pop()}:${f.lineNumber}`] ?? 0) + ms;
        const seen = new Set();
        for (let k = id; k !== undefined; k = parent.get(k)) seen.add(nodes.get(k).callFrame.functionName);
        for (const s of seen) if (s) under[s] = (under[s] ?? 0) + ms;
      });
      const top = (m, n) => Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, Math.round(v)]));
      busy = { own: top(own, 40), under: top(under, 90) };
    }
    const seen = await page.evaluate(() => {
      const t = window.__long.filter((l) => l[0] < window.__readyAt);
      return { firstPictureMs: Math.round(window.__firstAt ?? 0), playableMs: Math.round(window.__readyAt), long: { count: t.length, sum: t.reduce((a, l) => a + l[1], 0), longest: [...t].sort((a, b) => b[1] - a[1]).slice(0, 12) }, warmUp: window.__game.warmUp(), programs: window.__game.state().renderer.programs, player: window.__game.animals() !== null };
    });
    const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 40).map((f) => [new URL(f.url).pathname, r1(f.bytes / 1e6)]);
    const heads = {};
    for (const f of files) { const k = `${kind(new URL(f.url).pathname)} ${f.url.split('?')[0].split('.').pop().slice(0, 6)} | ${f.encoding ?? 'plain'} | ${f.cache ?? 'no cache header'} | ${f.protocol}`; heads[k] = (heads[k] ?? 0) + 1; }
    await say(page, { fresh: !!o.fresh, mbit: o.mbit ?? null, throttle: o.throttle ?? null, off: o.off ?? '', readyMs, ...seen, MB: r1(files.reduce((a, f) => a + f.bytes, 0) / 1e6), files: files.length, fromCache: files.filter((f) => f.cached).length, by, planned, memory: await memory(page), largest, heads, busy });
    if (o.again) {
      got.clear();
      readyAt = 0;
      const t0 = Date.now();
      await page.reload();
      await page.waitForFunction(() => window.__game?.isReady(), null, { polling: 100 });
      const f = [...got.values()].filter((g) => /^http/.test(g.url));
      await say(page, { again: true, readyMs: Date.now() - t0, MB: r1(f.reduce((a, x) => a + x.bytes, 0) / 1e6), files: f.length, fromCache: f.filter((x) => x.cached).length, notStored: f.filter((x) => x.bytes > 20000 && !x.cached).slice(0, 20).map((x) => x.url) });
    }
    await page.context().close();
  }
  await end();
}

if (mode === 'drive') {
  const RIDES = {
    town: { kmh: 55, way: [[-6395, -8390], [-6500, -7300], [-7173, -6743]] },
    benrath: { kmh: 55, way: [[300, -640], [-150, -3900]] },
    motorway: { kmh: 130, way: [[-6150.4, -4438.7], [-7299.9, -1184.9], [-9115.5, -1875.8]] },
  };
  const { page, readyMs } = o.attach ? await held() : await open(browser, { off: o.off && o.off !== true ? o.off : '' });
  await begin(page);
  const cdp = await page.context().newCDPSession(page);
  if (o.throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(o.throttle) });
  for (const name of o.rides ? String(o.rides).split(',') : Object.keys(RIDES)) {
    for (const q of String(o.quality ?? 'low,medium,high').split(',')) {
      const { kmh, way } = RIDES[name];
      await stand(page, { road: way[0] });
      await page.evaluate((q) => (window.__still(false), window.__game.freeCamera(null), window.__game.setQuality(q)), q);
      await page.waitForTimeout(3000);
      const settledAt = await page.evaluate(() => window.__game.world.stream.stats().missing);
      const r = await page.evaluate(async ({ kmh, way, seconds }) => {
        const g = window.__game;
        const p = g.player;
        const speed = kmh / 3.6;
        let from = { x: way[0][0], z: way[0][1] };
        const line = [];
        for (const [x, z] of way.slice(1)) {
          line.push(...g.route(from, { x, z }, { for: 'car' }).points);
          from = { x, z };
        }
        const a = g.nearestRoad(way[0][0], way[0][1], { for: 'car' }) ?? { x: way[0][0], z: way[0][1], heading: 0 };
        g.placeCar(a.x, a.z, (-a.heading * 180) / Math.PI);
        g.teleport(a.x + 2, a.z);
        p.enterVehicle(true);
        const frames = [];
        let [next, metres, stuck, still] = [0, 0, 0, 0];
        let was = { ...p.car.position() };
        g.holdTime(false);
        await new Promise((done) => {
          let last = performance.now();
          const end = last + seconds * 1000;
          const tick = (now) => {
            const at = p.car.position();
            const moved = Math.hypot(at.x - was.x, at.z - was.z);
            metres += Math.min(30, moved);
            still = moved < (speed * (now - last)) / 4000 ? still + now - last : 0;
            was = { ...at };
            while (next < line.length - 1 && Math.hypot(line[next].x - at.x, line[next].z - at.z) < 14) next++;
            const s = g.world.stream.stats();
            const own = g.world.stream.tileAt(at.x, at.z);
            let ahead = 0; // metres of the way ahead that lie in tiles that are drawn in full
            for (let k = next, px = at.x, pz = at.z; k < line.length && ahead < 900; k++) {
              const id = g.world.stream.tileAt(line[k].x, line[k].z);
              if (id && !s.loaded.includes(id)) break;
              ahead += Math.hypot(line[k].x - px, line[k].z - pz);
              [px, pz] = [line[k].x, line[k].z];
            }
            frames.push({ here: s.loaded.includes(own), ahead, missing: s.missing, tiles: s.loaded.length, ms: now - last, script: g.perf.last.ms, coming: s.coming, q: g.look().quality, x: Math.round(at.x), z: Math.round(at.z), systems: g.perf.last.systems });
            last = now;
            const [dx, dz] = [line[next].x - at.x, line[next].z - at.z];
            if (still > 1500) {
              stuck++;
              still = 0;
              next = Math.min(line.length - 1, next + 2);
              g.placeCar(line[next].x, line[next].z, (Math.atan2(dx, -dz) * 180) / Math.PI);
              if (p.mode === 'foot') p.enterVehicle(true);
            } else {
              const d = Math.hypot(dx, dz) || 1;
              const v = p.car.body.linvel();
              p.car.body.setLinvel({ x: (dx / d) * speed, y: Math.min(v.y, 1), z: (dz / d) * speed }, true);
              const yaw = Math.atan2(-dx, -dz);
              p.car.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
            }
            if (now < end && next < line.length - 1) requestAnimationFrame(tick);
            else done();
          };
          requestAnimationFrame(tick);
        });
        g.holdTime(true);
        const f = frames.slice(5);
        const time = (l) => l.reduce((a, x) => a + x.ms, 0);
        const ms = f.map((x) => x.ms).sort((a, b) => a - b);
        const script = f.map((x) => x.script).sort((a, b) => a - b);
        const systems = {};
        for (const x of f) for (const [k, v] of Object.entries(x.systems)) systems[k] = (systems[k] ?? 0) + v / f.length;
        const q = (a, s) => Math.round(a[Math.min(a.length - 1, Math.floor(a.length * s))] * 10) / 10;
        return {
          metres: Math.round(metres), stuck, frames: f.length, seconds: Math.round(time(f) / 1000), fps: Math.round((1000 * f.length) / time(f)), median: q(ms, 0.5), p95: q(ms, 0.95), p99: q(ms, 0.99), worst: q(ms, 1), script: q(script, 0.5), script99: q(script, 0.99),
          over33: Math.round((1000 * time(f.filter((x) => x.ms > 34))) / time(f)) / 10, over100: f.filter((x) => x.ms > 100).length, over250: f.filter((x) => x.ms > 250).length,
          tilesComing: Math.round((1000 * time(f.filter((x) => x.coming))) / time(f)) / 10, judged: Math.round((1000 * time(f.filter((x) => !x.coming && x.ms <= 250))) / time(f)) / 10,
          bareTile: Math.round((1000 * time(f.filter((x) => !x.here))) / time(f)) / 10, aheadMedian: Math.round(q(f.map((x) => x.ahead).sort((a, b) => a - b), 0.5)), aheadLeast: Math.round(Math.min(...f.map((x) => x.ahead))), missingMost: Math.max(...f.map((x) => x.missing)), missingEnd: f.at(-1).missing,
          levels: [...new Set(f.map((x) => x.q))], firstLow: f.findIndex((x) => x.q === 'low'),
          systems: Object.fromEntries(Object.entries(systems).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => [k, Math.round(v * 100) / 100])),
          worstFrames: [...f].sort((a, b) => b.ms - a.ms).slice(0, 8).map((x) => ({ ms: Math.round(x.ms), script: Math.round(x.script), coming: x.coming, x: x.x, z: x.z, systems: Object.fromEntries(Object.entries(x.systems).filter(([, v]) => v > 4).map(([k, v]) => [k, Math.round(v)])) })),
        };
      }, { kmh, way, seconds: Number(o.seconds) || 45 });
      await say(page, { ride: name, kmh, quality: q, throttle: o.throttle ?? null, missingAtStart: settledAt, ...r, hidden: await page.evaluate(() => document.hidden), readyMs, memory: await memory(page) });
    }
  }
  await end();
}

if (mode === 'parts') {
  const base = await open(browser);
  await begin(base.page);
  await base.page.evaluate(() => window.__still(true));
  for (const off of ['', ...String(o.off).split(',')].filter((n, i) => i || !o['no-control'])) {
    const t = await open(browser, { off: off.replaceAll('+', ',') });
    await begin(t.page);
    const mem = await memory(t.page);
    for (const spot of SPOTS) {
      for (const p of [base.page, t.page]) {
        await p.bringToFront();
        await stand(p, structuredClone(spot));
      }
      for (const q of String(o.quality ?? 'medium').split(',')) {
        for (const p of [base.page, t.page]) {
          await p.bringToFront();
          await p.evaluate((q) => (window.__still(false), window.__game.setQuality(q)), q);
          await p.waitForTimeout(1500);
          await p.evaluate(() => window.__still(true));
        }
        const got = [[], []];
        for (let r = 0; r < rounds; r++) for (const i of r % 2 ? [1, 0] : [0, 1]) got[i].push(await bench([base.page, t.page][i], 14));
        const diff = got[0].map((g, r) => at(g.all, 0.5) - at(got[1][r].all, 0.5));
        const scripts = got[0].map((g, r) => at(g.script, 0.5) - at(got[1][r].script, 0.5));
        const [a, b] = got.map(digest);
        await say(t.page, { off: off || '(control: nothing off)', spot: spot.name, quality: q, saves: r1(at(diff, 0.5)), savesScript: r1(at(scripts, 0.5)), rounds: diff.map(r1), all: a.ms, without: b.ms, leastAll: a.least, leastWithout: b.least, calls: a.calls - b.calls, triangles: a.triangles - b.triangles, programs: a.programs - b.programs });
      }
    }
    await say(t.page, { off: off || '(control)', readyMs: t.readyMs, memory: mem, baseMemory: await memory(base.page) });
    await t.page.context().close();
  }
  await end();
}

const START = { near: [-6663, -8418], deg: 7 };
const AVENUE = { x: 249.5, z: -466, deg: 0, eye: [249.5, -470, 1.3], to: [251, -540, 0.8] };

if (mode === 'still') {
  const { page } = o.attach ? await held() : await open(browser);
  await begin(page);
  for (const [name, spot] of [['start place', START], ['avenue', AVENUE]]) {
    await page.evaluate(() => (window.__still(false), window.__game.setQuality('medium')));
    await stand(page, structuredClone(spot));
    await page.evaluate(() => window.__still(false));
    const loaded = await quiet(page, 180);
    for (const q of ['medium', 'medium', 'medium', 'low', 'high']) {
      await page.evaluate((q) => (window.__still(false), window.__game.setQuality(q)), q);
      await page.waitForTimeout(3000);
      await screen(page);
      const r = await plain(page, 8);
      const [d] = [await bench(page, 3)];
      await say(page, { still: name, quality: q, quietAfter: loaded, ...r, calls: d.calls, triangles: d.triangles, systems: d.systems });
      await shot(page, outFile(`still-${name.replace(' ', '-')}-${q}.jpg`));
    }
  }
  await end();
}

if (mode === 'path') {
  const { page } = o.attach ? await held() : await open(browser, { off: o.off && o.off !== true ? o.off : '' });
  await begin(page);
  const cdp = await page.context().newCDPSession(page);
  if (o.throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(o.throttle) });
  await page.evaluate(() => (window.__still(false), window.__game.setQuality('medium')));
  if (o.auto) await page.evaluate(() => window.__game.setQuality('auto'));
  for (let n = 0; n < (Number(o.times) || 3); n++) {
    for (const [name, run] of Object.entries(RUNS)) {
      if (o.rides && !String(o.rides).split(',').includes(name)) continue;
      await page.evaluate(([x, z]) => {
        const g = window.__game;
        window.__still(false);
        g.freeCamera(null);
        g.placeCar(x, z, 0);
        if (g.player.mode !== 'car') {
          g.teleport(x + 2, z);
          g.player.enterVehicle(true);
        }
        g.advance(0.3);
      }, run.way[0]);
      const loaded = await quiet(page, Number(o.wait) || 100);
      await screen(page);
      await say(page, { path: name, run: n + 1, throttle: o.throttle ?? null, quietAfter: loaded, ...(await along(page, run)) });
    }
  }
  await end();
}

if (mode === 'cost') {
  const { page } = o.attach ? await held() : await open(browser);
  await begin(page);
  await page.evaluate(() => (window.__still(false), window.__game.setQuality('medium')));
  await stand(page, structuredClone(AVENUE));
  await page.evaluate(() => window.__still(false));
  await say(page, { quietAfter: await quiet(page, 180) });
  // where the script time goes, playing freely
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
  const free = await plain(page, 10);
  const { profile } = await cdp.send('Profiler.stop');
  const nodes = new Map(profile.nodes.map((x) => [x.id, x]));
  const own = {};
  let all = 0;
  profile.samples.forEach((id, i) => {
    const f = nodes.get(id).callFrame;
    const k = `${f.functionName || '(nameless)'} ${f.url.split('/').pop()}:${f.lineNumber}`;
    own[k] = (own[k] ?? 0) + profile.timeDeltas[i] / 1000;
    all += profile.timeDeltas[i] / 1000;
  });
  await say(page, { profile: Object.fromEntries(Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => [k, r1((100 * v) / all)])), unit: 'percent of 10 s', ...free });
  // memory by kind
  const heap = await cdp.send('Runtime.getHeapUsage');
  await say(page, {
    memory: await memory(page), heapMB: Math.round(heap.usedSize / 1e6), besideHeapMB: Math.round((heap.backingStorageSize ?? 0) / 1e6),
    textures: await page.evaluate(() => {
      const by = {};
      for (const [t, n] of window.__gpuBytes.names) {
        const k = n.replace(/[-_]?\d+_-?\d+/g, '#').replace(/-?\d{3,}/g, (d) => d);
        by[k] ??= [0, 0];
        by[k][0]++;
        by[k][1] += (window.__gpuBytes.textures.get(t) ?? 0) / 1e6;
      }
      return Object.entries(by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 40).map(([k, [n, mb]]) => `${n} x ${k}: ${Math.round(mb)} MB`);
    }),
    geometry: await page.evaluate(() => {
      const by = {};
      const seen = new Set();
      window.__game.scene.traverse((m) => {
        if (!m.geometry || seen.has(m.geometry.id)) return;
        seen.add(m.geometry.id);
        let name = '';
        for (let p = m; p?.parent; p = p.parent) if (p.name && !/^(world|view driven|vegetation|dressing|tile )/.test(p.name)) name = p.name;
        const k = name.replace(/[-_ ]?-?\d+.*$/, '') || '(no name)';
        for (const a of [m.geometry.index, ...Object.values(m.geometry.attributes)]) {
          const l = a?.array ?? a?.data?.array;
          if (!l || seen.has(l)) continue;
          seen.add(l);
          by[k] = (by[k] ?? 0) + l.byteLength / 1e6;
        }
      });
      return Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => [k, Math.round(v)]));
    }),
  });
  // what is drawn, left out and drawn in turns
  await gate(page);
  const first = await bench(page, 6);
  const weight = Object.entries(first.draws).map(([k, d]) => [k, d.calls + d.shadowCalls, d.triangles + d.shadowTriangles]).sort((a, b) => b[2] - a[2]);
  await say(page, { quality: 'medium', calls: first.calls, triangles: first.triangles, all: r1(at(first.all, 0.5)), script: r1(at(first.script, 0.5)), systems: first.systems, draws: weight.slice(0, 45) });
  const groups = { 'cars, people, animals': /car|person|people|walker|traffic|tram|bird|animal|cyclist|crow|parked/, 'house details': /^(depth_|win|door|sill|shutter|gutter)/, 'plants (all)': /forest|grass|weed|plant|hedge|shrub|leaf|garden/ };
  const specs = { 'ambient shadow pass': { ao: 'off' }, 'glow (bloom)': { bloom: false }, 'smoothing (2 samples)': { samples: 0 }, 'pixels 0.7': { pixelRatio: 0.7 } };
  const parts = weight.filter(([k, c, t]) => k !== 'finishing' && (c > 15 || t > 25000)).slice(0, 14).map(([k]) => k);
  const tries = [['(nothing, control)', []], ['shadows', ['shadows']], ...Object.entries(groups).map(([k, re]) => [k, weight.map(([n]) => n).filter((n) => re.test(n))]), ...parts.map((k) => [k, [k]]), ['everything', weight.map(([n]) => n)], ...Object.keys(specs).map((k) => [k, null])];
  for (const [name, list] of tries) {
    const [saves, script] = [[], []];
    for (let r = 0; r < rounds; r++) {
      const t = {};
      for (const on of r % 2 ? [true, false] : [false, true]) {
        await page.evaluate(({ list, on, spec }) => {
          window.__skip.clear();
          if (list) for (const k of on ? list : []) window.__skip.add(k);
          else if (on) window.__game.trySpec(spec);
          else window.__game.setQuality('medium');
        }, { list, on, spec: specs[name] ?? null });
        t[on] = await bench(page, 7);
      }
      saves.push(at(t[false].all, 0.5) - at(t[true].all, 0.5));
      script.push(at(t[false].script, 0.5) - at(t[true].script, 0.5));
    }
    await page.evaluate(() => (window.__skip.clear(), window.__game.setQuality('medium')));
    const w = weight.filter(([k]) => list?.includes(k));
    await say(page, { without: name, saves: r1(at(saves, 0.5)), script: r1(at(script, 0.5)), sameSign: Math.round((100 * saves.filter((x) => x > 0).length) / rounds), range: [r1(Math.min(...saves)), r1(Math.max(...saves))], calls: w.reduce((a, k) => a + k[1], 0), triangles: w.reduce((a, k) => a + k[2], 0) });
  }
  await end();
}

if (mode === 'look') {
  // the same two places, for pictures with a part off: --off=cleanGround,garageDrives --tag=off
  const { page } = o.attach ? await held() : await open(browser, { off: o.off && o.off !== true ? o.off : '' });
  await begin(page);
  await page.evaluate(() => (window.__still(false), window.__game.setQuality('medium')));
  for (const [name, spot] of [['street', { x: 606, z: -400, deg: 0 }], ['avenue', AVENUE]]) {
    await stand(page, structuredClone(spot));
    await page.evaluate(() => window.__still(false));
    const loaded = await quiet(page, 90);
    await page.evaluate(([x, z]) => {
      const g = window.__game;
      g.freeCamera([x, g.world.standAt(x, z) + 6, z + 14], [x, g.world.standAt(x, z), z - 14]);
    }, [spot.x, spot.z]);
    await page.waitForTimeout(1500);
    await shot(page, outFile(`look-${name}-${o.tag ?? 'on'}.jpg`));
    await say(page, { look: name, off: o.off ?? '', quietAfter: loaded });
  }
  await end();
}
