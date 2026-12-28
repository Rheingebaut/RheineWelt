// What the farm fields (switch `fields`) cost: two pages, with and without it, in turns at places in the farmland and on
// a flight along the ground at 200 km/h. Milliseconds count only on a quiet machine, counters always.
//   node tools/perf/farmland.mjs [--rounds=6] [--quality=high] [--swap] [--no-build]
// --swap opens the page with the fields first: the difference must stay the same.
import { writeFileSync } from 'node:fs';
import { args, launch, open, outFile, serve, throughQueues } from './lib.mjs';

throughQueues('tools/perf/farmland.mjs');
const o = args();
const rounds = Number(o.rounds) || 6;
/** What stands still, so that both pages show the same. */
const STILL = ['overview', 'fullWorld', 'barriers', 'streetKit', 'signs', 'graves', 'unkraut', 'gaerten', 'winterTrees', 'weather'];
/** Eye and target: x, metres above the ground, z. */
const PLACES = {
  'in young wheat': [[-8118, 1.5, -2563], [-8080, 0, -2610]],
  'in the cabbages': [[-7290, 1.5, -2500], [-7265, 0, -2540]],
  'road between fields': [[-7761, 1.5, -2059], [-7715, 0, -2108]],
  'helicopter at 60 m': [[-7560, 60, -2230], [-7360, 0, -2480]],
  'helicopter at 150 m': [[-7700, 150, -1950], [-7300, 0, -2420]],
  'in the town': [[606, 1.6, -400], [606, 1.6, -500]],
};
const med = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];

const stop = await serve();
const browser = await launch();
const pages = {};
const both = [['without', STILL], ['with', [...STILL, 'fields']]];
for (const [label, on] of o.swap ? both.reverse() : both) {
  const t = await open(browser, on, { quality: o.quality ?? 'high', weather: 'clear' });
  pages[label] = t;
  await t.page.evaluate(() => {
    const g = window.__game;
    window.look = async (eye, at) => {
      window.__still(false);
      g.teleport(eye[0], eye[2], 0);
      const y = (p) => [p[0], (g.world.groundAt(p[0], p[2]) ?? 35) + p[1], p[2]];
      const t0 = performance.now();
      while (performance.now() - t0 < 90_000 && (!g.world.isLoaded(eye[0], eye[2]) || g.world.stream.stats().missing > 0 || g.world.overview.stats().missing > 0)) await new Promise((r) => setTimeout(r, 250));
      g.freeCamera(y(eye), y(at));
      await new Promise((r) => setTimeout(r, 1500));
    };
    window.measure = (n) => {
      window.__still(true);
      g.benchFrames(4);
      return Array.from({ length: n }, () => {
        const [f] = g.benchFrames(1);
        const sum = (k) => Object.values(g.perf.last.draws).reduce((s, d) => s + (d[k] ?? 0), 0);
        return { ms: f.all, calls: sum('calls') + sum('shadowCalls'), triangles: sum('triangles') + sum('shadowTriangles'), fields: g.perf.last.systems.fields ?? 0 };
      });
    };
    /** The eye goes 0.93 m per picture, as at 200 km/h and 60 pictures a second. */
    window.fly = (from, to, n) => {
      window.__still(true);
      const L = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return Array.from({ length: n }, (_, i) => {
        const [x, z] = [from[0] + ((to[0] - from[0]) / L) * i * 0.93, from[1] + ((to[1] - from[1]) / L) * i * 0.93];
        const y = (g.world.groundAt(x, z) ?? 35) + 1.3;
        g.freeCamera([x, y, z], [x + (to[0] - from[0]), y - 0.5, z + (to[1] - from[1])]);
        const [f] = g.benchFrames(1);
        return { ms: f.all, fields: g.perf.last.systems.fields ?? 0, patches: g.world.fields?.crops.drawn.patches ?? 0 };
      });
    };
  });
}
const out = { quality: o.quality ?? 'high', places: {}, flight: {}, programs: {}, memory: {}, notes: {} };
for (const [name, [eye, at]] of Object.entries(PLACES)) {
  const got = { with: [], without: [] };
  for (const p of Object.values(pages)) await p.page.evaluate(([e, a]) => window.look(e, a), [eye, at]);
  for (let r = 0; r < rounds; r++) for (const l of r % 2 ? ['with', 'without'] : ['without', 'with']) {
    await pages[l].page.bringToFront(); // the one behind is slowed down
    got[l].push(...(await pages[l].page.evaluate(() => window.measure(12))));
  }
  const of = (l, k) => med(got[l].map((f) => f[k]));
  const row = Object.fromEntries(['ms', 'calls', 'triangles', 'fields'].map((k) => [k, { without: Math.round(of('without', k) * 100) / 100, with: Math.round(of('with', k) * 100) / 100 }]));
  out.places[name] = row;
  console.log(name, JSON.stringify(row));
}
const [from, to] = [[-8138, -2539], [-7880, -2850]];
for (const [l, p] of Object.entries(pages)) {
  await p.page.bringToFront();
  await p.page.evaluate(([e, a]) => window.look(e, a), [[from[0], 1.3, from[1]], [to[0], 1, to[1]]]);
  const f = (await p.page.evaluate(([a, b]) => window.fly(a, b, 330), [from, to])).slice(10);
  const by = (k) => f.map((x) => x[k]).sort((a, b) => a - b);
  out.flight[l] = Object.fromEntries(['ms', 'fields', 'patches'].map((k) => [k, { median: by(k)[160], p99: by(k)[316], longest: by(k).at(-1) }]));
  console.log('flight', l, JSON.stringify(out.flight[l]));
}
for (const [l, p] of Object.entries(pages)) {
  Object.assign(out.programs, { [l]: await p.page.evaluate(() => window.__gpuNew.programs) });
  Object.assign(out.memory, { [l]: await p.page.evaluate(() => Math.round([...window.__gpuBytes.textures.values()].reduce((a, b) => a + b, 0) / 1e6)) });
  out.notes[l] = [...p.notes];
}
console.log('programs', JSON.stringify(out.programs), 'textures MB', JSON.stringify(out.memory), JSON.stringify(out.notes));
writeFileSync(outFile('farmland.json'), JSON.stringify(out, null, 1));
await browser.close();
stop();
process.exit(0);
