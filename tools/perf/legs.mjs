// Shared by tools/perf/passed.mjs and tools/perf/smooth.mjs: the clock on the workers, and a car or helicopter moved
// along a way at a steady speed.

/** Before the game: every worker notes how long it was busy with which tile. */
export function countJobs() {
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

/** One leg: moves whatever he sits in and looks each picture what is there. */
export const go = (page, leg) =>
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

/**
 * What the page was busy with in each span of time (`from`, `to` in ms of the page), from samples taken all along: own time by
 * function, time with all it calls, and the way down to the heaviest place. `mark`: when the page ran `__calibration`.
 */
export function busyWith(profile, mark, spans) {
  const parts = spans.map((s) => timeBy(profile, mark, s));
  if (parts.includes(null)) return null;
  const top = (m, n) => Object.entries(m).slice(0, n).map(([k, v]) => `${k} ${v}`).join(', ');
  return parts.map((p) => ({ own: top(p.own, 10), under: top(p.under, 25), way: top(p.ways, 2) }));
}

/** The same for one span as tables, longest first: ms by function itself (`own`), with all it calls (`under`), by way down (`ways`). */
export function timeBy(profile, mark, { from, to }) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map(profile.nodes.flatMap((n) => (n.children ?? []).map((c) => [c, n.id])));
  const name = (id) => { const f = nodes.get(id).callFrame; return `${f.functionName || '?'}${f.url ? `@${f.url.split('/').at(-1).slice(0, 24)}:${f.lineNumber + 1}` : ''}`; };
  let now = profile.startTime;
  const at = profile.timeDeltas.map((d) => (now += d) / 1000);
  const first = profile.samples.findIndex((id) => nodes.get(id).callFrame.functionName === '__calibration');
  if (first < 0) return null;
  const shift = at[first] - mark;
  const table = (m, n) => Object.fromEntries([...m].filter(([, v]) => v > 3).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, Math.round(v)]));
  const [own, under, ways] = [new Map(), new Map(), new Map()];
  const add = (m, k, v) => m.set(k, (m.get(k) ?? 0) + v);
  for (let i = 1; i < at.length; i++) {
    if (at[i] - shift < from || at[i] - shift > to) continue;
    const ms = profile.timeDeltas[i] / 1000;
    const path = [];
    for (let id = profile.samples[i]; id !== undefined; id = parent.get(id)) path.push(name(id));
    add(own, path[0], ms);
    for (const n of new Set(path)) add(under, n, ms);
    add(ways, path.toReversed().join(' > '), ms);
  }
  return { own: table(own, 400), under: table(under, 800), ways: table(ways, 20) };
}
