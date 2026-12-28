// All slip roads of a world with what becomes of them: open, closed, spared (it leads nowhere, but something needs it), no room.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { flood, follow, graphOf, reach, slipRoads } from './rule.mjs';
import { noticeOf, placeOf, r1, stripsOf } from './place.mjs';
import { placeAcross } from './across.mjs';

const FAST = /^(motorway|trunk)$/, SLIP = /_link$/;
/** An exit stays open when it is the only way to so many metres of motorway that are built. */
const ONLY_WAY = 3000;
/** Metres round a place of a job in which its road is looked for, or a little more. */
const AT_ROAD = 30;
/** Files of the region's content whose places a car has to reach, and those with whole courses. */
const PLACES = ['jobs/places.json', 'jobs/lines.json', 'places', 'pickups', 'jumps', 'shops', 'fire', 'police', 'traffic/city-lines.json', 'traffic/lines.json'];
const RACES = ['races/motorway.json', 'races/hand.json', 'races/candidates.json'];

export function closures(world, region, { boards = null } = {}) {
  const { net } = world, S = net.segments, g = graphOf(net), { homes, comes, returns, list } = slipRoads(net, g);
  const all = list.map((s) => ({ ...s, x: Math.round(net.nodes[s.node].x), z: Math.round(net.nodes[s.node].z), road: nameOf(S, g, s), way: S[s.seg].road.id, state: 'open', ...far(world, g, s, s.kind === 'entry' ? comes : returns) }));
  const dead = all.filter((s) => !s.goesOn);
  // ---- what would be cut off
  const leads = (s) => s.kind !== 'entry', shut = new Set(dead.filter(leads).map((s) => s.seg));
  const motorway = (seen) => S.reduce((k, s) => k + (FAST.test(s.road.class) && seen[s.a] && seen[s.b] ? s.len : 0), 0);
  const least = motorway(flood(g.on, homes, (i) => shut.has(i)));
  const spare = (s, why) => Object.assign(s, { state: 'spared', why });
  for (const s of dead) if (s.kind === 'exit') {
    const m = motorway(flood(g.on, homes, (i) => i !== s.seg && shut.has(i))) - least;
    if (m >= ONLY_WAY) spare(s, `the only way to ${r1(m / 1000)} km of motorway that are built`);
  }
  // ---- races and places of today
  const at = nodesNear(net);
  for (const { id, points } of courses(net, region, (x, z) => at(x, z).some((n) => dead.some((s) => s.nodes.has(n))))) for (const s of dead) if (s.state === 'open' && leads(s) && drives(net, points, S[s.seg], s)) spare(s, `the race ${id} drives there`);
  const open = flood(g.on, homes, (i) => dead.some((s) => s.state === 'open' && leads(s) && s.seg === i)), before = flood(g.on, homes);
  for (const { file, x, z } of places(region)) {
    const near = at(x, z);
    if (!near.length || near.some((n) => open[n]) || !near.some((n) => before[n])) continue;
    for (const s of dead) if (s.state === 'open' && leads(s) && near.some((n) => s.nodes.has(n))) spare(s, `a place of ${file} lies behind it (${Math.round(x)}, ${Math.round(z)})`);
  }
  // ---- where the closures stand
  const strips = stripsOf(world), closed = [], ids = new Set();
  const kept = new Set(dead.filter((s) => s.state === 'spared').flatMap((s) => [...s.segs])), gone = new Set(dead.flatMap((s) => [...s.segs]).filter((i) => !kept.has(i))), whole = new Map();
  S.forEach((q, i) => { if (SLIP.test(q.road.class) || FAST.test(q.road.class)) (whole.get(q.road.id) ?? whole.set(q.road.id, []).get(q.road.id)).push(i); });
  for (const s of dead) {
    if (s.state !== 'open') continue;
    const p = s.kind === 'carriageway' ? placeAcross(world, strips, s, g, returns) : placeOf(world, strips, s, follow(net, g, s));
    if (p.why) { Object.assign(s, { state: 'no room', why: p.why }); continue; }
    let id = `${s.kind}-${s.way}`;
    if (ids.has(id)) id += `-${s.x}_${s.z}`;
    ids.add(id);
    Object.assign(s, { state: 'closed', id, place: p });
    // no board of it that could be crossed out: a sign of the works says so
    const notice = s.kind === 'exit' && !boards?.[id]?.length ? noticeOf(world, strips, approach(net, g, s).slice(1), p, toTheRight(net, g, s)) : null;
    closed.push({ id, kind: s.kind, road: s.road, at: p.at, turn: p.turn, left: p.left, right: p.right, before: p.before, beacons: p.beacons, boards: boards?.[id] ?? [], ...(notice && { notice }), ...(p.notices && { leaves: p.leaves, notices: p.notices }), fork: [s.x, s.z], ways: behind(S, s, gone, whole, s.kind === 'carriageway') });
  }
  return { all, closed, homes, net, g, approaches: Object.fromEntries(dead.filter((s) => s.state === 'closed' && s.kind === 'exit').map((s) => [s.id, toTheRight(net, g, s) ? approach(net, g, s) : []])) }; // the arrow on a board points to the right: at an exit to the left it means the other road
}

/** Metres behind a fork at which one sees which road went to the right. */
const APART = 60;
/** Does it branch off to the right of the road that goes on? */
function toTheRight(net, g, s) {
  const S = net.segments, from = net.nodes[s.node], along = (n, i) => {
    let left = APART - S[i].len, was = s.node;
    while (left > 0) {
      const l = g.on[n], [p, q] = [net.nodes[was], net.nodes[n]];
      let best = null;
      for (let k = 0; k < l.length; k += 2) {
        if (l[k] === was || !/^(motorway|trunk)/.test(S[l[k + 1]].road.class)) continue;
        const r = net.nodes[l[k]], c = ((q.x - p.x) * (r.x - q.x) + (q.z - p.z) * (r.z - q.z)) / (Math.hypot(r.x - q.x, r.z - q.z) || 1);
        if (!best || c > best.c) best = { c, n: l[k], i: l[k + 1] };
      }
      if (!best) break;
      [was, n] = [n, best.n];
      left -= S[best.i].len;
    }
    const e = net.nodes[n];
    return Math.atan2(e.z - from.z, e.x - from.x);
  };
  const l = g.on[s.node], own = along(s.next, s.seg);
  for (let k = 0; k < l.length; k += 2) {
    if (l[k + 1] === s.seg || !/^(motorway|trunk)/.test(S[l[k + 1]].road.class)) continue;
    const d = own - along(l[k], l[k + 1]);
    if (Math.sin(d) < 0) return false; // x to the east, z to the south: a larger angle lies to the right
  }
  return true;
}

/** Metres before an exit in which its boards are looked for. */
const BOARDS = 330;
/** The road one comes to an exit on, backwards from where the barrier stands, as far as the exit before it. */
function approach(net, g, s) {
  const S = net.segments, out = [[s.place.at[0], s.place.at[2]], [net.nodes[s.node].x, net.nodes[s.node].z]], seen = new Set([s.node]);
  for (let n = s.node, left = BOARDS; left > 0; ) {
    const l = g.back[n], on = [];
    for (let k = 0; k < l.length; k += 2) if (!seen.has(l[k]) && /^(motorway|trunk)/.test(S[l[k + 1]].road.class)) on.push([l[k], S[l[k + 1]]]);
    // where two roads come together the larger one is followed
    on.sort((a, b) => b[1].road.width - a[1].road.width);
    if (!on.length) break;
    const [m, q] = on[0];
    seen.add(m);
    out.push([net.nodes[m].x, net.nodes[m].z]);
    left -= q.len;
    // another exit leaves here: what stands before it may be its own
    if (even(g.on[m]).some((i) => S[i] !== q && SLIP.test(S[i].road.class))) break;
    n = m;
  }
  return out.map(([x, z]) => [r1(x), r1(z)]);
}
const even = (l) => l.filter((_, k) => k & 1);

/** The motorway it belongs to: by its number, else by the name of the road. */
function nameOf(S, g, s) {
  const of = (r) => r.ref ?? r.name;
  if (s.fast && of(s.fast.road)) return of(s.fast.road);
  if (s.ramp) { // up from a street: the motorway ahead
    const seen = new Set([s.next]), open = [s.next];
    for (let n = 0; n < open.length && n < 400; n++) for (let k = 0; k < g.on[open[n]].length; k += 2) {
      const r = S[g.on[open[n]][k + 1]].road;
      if (FAST.test(r.class) && of(r)) return of(r);
      if (!seen.has(g.on[open[n]][k])) seen.add(g.on[open[n]][k]), open.push(g.on[open[n]][k]);
    }
  }
  // a fork of a slip road: the nearest motorway before it
  for (const links of [s.kind === 'exit' ? g.back : g.on]) {
    const seen = new Set([s.node]), open = [s.node];
    for (let n = 0; n < open.length && n < 400; n++) for (let k = 0; k < links[open[n]].length; k += 2) {
      const r = S[links[open[n]][k + 1]].road;
      if (FAST.test(r.class) && of(r)) return of(r);
      if (!seen.has(links[open[n]][k])) seen.add(links[open[n]][k]), open.push(links[open[n]][k]);
    }
  }
  return 'expressway';
}

/** How far one gets on it, and what stops him. */
function far(world, g, s, good) {
  const { net, size } = world;
  if (s.goesOn) {
    // the length of the slip road itself
    const w = follow(net, g, s);
    return { metres: Math.round(w.segs.reduce((k, i) => k + net.segments[i].len, 0)), ends: '' };
  }
  const r = reach(net, g, s, (n) => !good[n]), end = net.nodes[r.far];
  const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => !world.has(end.x + i, end.z + j)) || [end.x, end.z].some((v) => Math.abs(v / size - Math.round(v / size)) < 1e-4);
  const blocked = net.segments.some((q) => (q.a === r.far || q.b === r.far) && (q.walled || q.barred));
  return { metres: Math.round(r.length), ends: blocked ? 'at something that stands across the road' : edge ? 'at the edge of the world' : 'as a stub', end: [Math.round(end.x), Math.round(end.z)], nodes: r.nodes, segs: r.segs };
}

/** The map ways behind a closure on which nobody drives any more: slip roads all of whose pieces lie behind closures, behind a closed carriageway motorways too. */
function behind(S, s, dead, whole, fast) {
  const ids = new Set([...s.segs].filter((i) => SLIP.test(S[i].road.class) || (fast && FAST.test(S[i].road.class))).map((i) => S[i].road.id));
  return [...ids].filter((id) => whole.get(id).every((i) => dead.has(i)));
}

/**
 * The races as points of their ways, by the route finder of the game; what lies behind a finish belongs to it. Only the pieces that end at a
 * place for which `lost` is true: a way to any other place cannot lead into an exit from which nobody comes back.
 */
export function courses(net, region, lost = () => true) {
  const out = [];
  for (const f of RACES) for (const r of JSON.parse(readFileSync(join(region, 'content', f), 'utf8'))) {
    const via = [...(r.via ?? []), ...(r.after ? [r.after] : [])], points = [];
    for (let i = 0; i + 1 < via.length; i++) if (lost(...via[i + 1])) points.push(...net.route({ x: via[i][0], z: via[i][1] }, { x: via[i + 1][0], z: via[i + 1][1] }, { for: 'car' }).points);
    if (points.length) out.push({ id: r.id, points });
  }
  return out;
}
/** Does this way go along the first piece of the slip road? */
export function drives(net, points, seg, s) {
  const [a, b] = [net.nodes[s.node], net.nodes[s.next]];
  return points.some((p, i) => i + 1 < points.length && Math.hypot(p.x - a.x, p.z - a.z) < 0.5 && Math.hypot(points[i + 1].x - b.x, points[i + 1].z - b.z) < 0.5) || (seg.len > 12 && points.some((p) => { const t = ((p.x - seg.ax) * (seg.bx - seg.ax) + (p.z - seg.az) * (seg.bz - seg.az)) / (seg.len * seg.len); return t > 0.3 && t < 0.7 && Math.hypot(seg.ax + (seg.bx - seg.ax) * t - p.x, seg.az + (seg.bz - seg.az) * t - p.z) < 0.5; }));
}

/** Every place in the region's content that a car may be sent to. */
export function* places(region) {
  const walk = function* (v) {
    if (Array.isArray(v)) for (const o of v) yield* walk(o);
    else if (v && typeof v === 'object') {
      if (typeof v.x === 'number' && typeof v.z === 'number') yield v;
      for (const o of Object.values(v)) yield* walk(o);
    }
  };
  for (const p of PLACES) {
    const at = join(region, 'content', p);
    if (!existsSync(at)) continue;
    for (const f of p.endsWith('.json') ? [at] : readdirSync(at).filter((n) => n.endsWith('.json')).map((n) => join(at, n))) for (const { x, z } of walk(JSON.parse(readFileSync(f, 'utf8')))) yield { file: f.slice(region.length + 9), x, z };
  }
}
/** The corners of the car roads near a place, by squares of `AT_ROAD` metres. */
function nodesNear(net) {
  const cells = new Map(), key = (i, j) => i * 100003 + j;
  net.segments.forEach((s) => {
    if (!(s.cost.car[0] < 100)) return;
    for (const n of [s.a, s.b]) { const { x, z } = net.nodes[n], k = key(Math.floor(x / AT_ROAD), Math.floor(z / AT_ROAD)); (cells.get(k) ?? cells.set(k, new Set()).get(k)).add(n); }
  });
  return (x, z) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => [...(cells.get(key(Math.floor(x / AT_ROAD) + a, Math.floor(z / AT_ROAD) + b)) ?? [])]));
}
