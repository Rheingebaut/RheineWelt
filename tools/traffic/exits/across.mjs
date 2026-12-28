// Where a whole carriageway is closed because behind the last junction it leads nowhere: the barrier from edge to edge behind the gore, the
// row of beacons that leads every lane into the exit, and the boards that tell it early.
import { away, r1, r2, r3 } from './place.mjs';

/** Metres of taper for each lane that ends, at least in all, and how far before the fork the row has reached the exit's lane. */
const PER_LANE = 70, SHORTEST = 120, DONE = 30;
/** Metres between two beacons, the lane that always stays open beside them, how near to a lane that goes on. */
const EVERY = 9, OPEN = 3.4, CLEAR = 0.5;
/** Room between the closed lanes and the slip road from which on the barrier may stand, how far behind the fork it is looked for. */
const APART = 2, LEAST = -0.3, BEHIND = 500;
/** The paving beside the lanes: left, and right with the hard shoulder. */
const BESIDE = [1, 3];
/** Metres before the first beacon at which the boards stand, how far off they may stand, metres from the last lane to their middle. */
export const NOTICES = [800, 400, 200];
const MAY = [0, 15, -15, 30, -30, 45, -45], VERGE = 4.6, HALF = 1.3;
const FAST = /^(motorway|trunk)$/;

/** The barrier, beacons and boards of a carriageway that is to be closed behind this fork, or why there is no room. */
export function placeAcross(world, strips, gate, g, returns) {
  const course = laneCourse(world, gate) ?? mapCourse(world, gate, g, returns);
  // what runs beside it the same way: not the other carriageway, no road that crosses
  const beside = (m, x, z) => [...strips.near(x, z)].filter((t) => {
    if (course.mine(t)) return false;
    const len = Math.hypot(t.bx - t.ax, t.bz - t.az) || 1;
    return ((t.bx - t.ax) * m.dx + (t.bz - t.az) * m.dz) / len > 0.8;
  });
  const room = (s, side) => {
    let least = Infinity;
    for (const ds of [-2, 0, 3]) {
      const m = course.at(Math.max(0, Math.min(course.length, s + ds)));
      const o = side > 0 ? m.hi : m.lo, [x, z] = [m.x - m.dz * o, m.z + m.dx * o];
      for (const t of beside(m, x, z)) least = Math.min(least, away(t, x, z));
    }
    return least;
  };
  // the game closes the ground across the barrier for the map's roads (closedStreets in src/world/closed-exits/rules.ts), and the map draws a slip
  // road from the middle of the carriageway: the barrier stands where none that stays open runs through that ground
  const from0 = world.net.nodes[gate.node];
  const open = world.net.segments.filter((q, i) => !gate.segs.has(i) && !q.road.tunnel && (q.road.layer ?? 0) >= 0 && (q.cost.car[0] < 100 || q.cost.car[1] < 100) && Math.hypot(q.ax - from0.x, q.az - from0.z) < BEHIND + 100);
  const cuts = (s) => {
    const m = course.at(s), [l, h] = [m.lo - BESIDE[0], m.hi + BESIDE[1]];
    return open.some((q) => {
      const n = Math.max(1, Math.ceil(Math.hypot(q.bx - q.ax, q.bz - q.az)));
      for (let k = 0; k <= n; k++) {
        const [x, z] = [q.ax + ((q.bx - q.ax) * k) / n - m.x, q.az + ((q.bz - q.az) * k) / n - m.z], on = x * m.dx + z * m.dz, o = -x * m.dz + z * m.dx;
        if (on > -2 && on < 4 && o > l && o < h) return true;
      }
      return false;
    });
  };
  const side = course.side; // where the exit leaves: 1 = right
  let at = null, best = { s: 0, room: -Infinity };
  const last = Math.min(course.length - 5, course.fork + BEHIND);
  for (let s = course.fork + 6; s <= last; s += 2) {
    const r = room(s, side);
    if (r < LEAST || cuts(s)) continue;
    if (r > best.room) best = { s, room: r };
    if (r >= APART) { at = s; break; }
  }
  if (at === null && best.room >= LEAST) at = best.s;
  if (at === null) return { why: 'the slip road never gets clear of the carriageway' };
  const c = course.at(at), y = world.floorAt(c.x, c.z, c.y ?? world.groundAt(c.x, c.z) ?? 0);
  if (y === null) return { why: 'no ground there' };
  const reach = (o, sign, wish) => { let e = 0; for (; e + 0.2 <= wish; e += 0.2) { const q = o + sign * (e + 0.2), x = c.x - c.dz * q, z = c.z + c.dx * q; if (beside(c, x, z).some((t) => away(t, x, z) < CLEAR)) break; } return o + sign * e; };
  const lo = reach(c.lo, -1, BESIDE[0]), hi = reach(c.hi, 1, BESIDE[1]), mid = (c.lo + c.hi) / 2;
  // ---- the beacons
  const end = course.fork - DONE, first = Math.max(5, end - Math.max(SHORTEST, PER_LANE * course.ends)), beacons = [];
  const from = course.at(first), start = side > 0 ? from.lo : from.hi;
  let free = Infinity;
  for (let s = first; s < at - 3; s += EVERY) {
    const m = course.at(s), t = Math.max(0, Math.min(1, (s - first) / Math.max(1, end - first)));
    const goal = s <= course.fork ? m.exit : side > 0 ? m.hi : m.lo;
    let o = start + (goal - start) * t;
    // one lane is always free beside the row
    if (s <= course.fork) o = side > 0 ? Math.min(o, m.hi - OPEN) : Math.max(o, m.lo + OPEN), free = Math.min(free, side > 0 ? m.hi - o : o - m.lo);
    let [x, z] = [m.x - m.dz * o, m.z + m.dx * o];
    // where the slip road still lies beside or on the last lane the row keeps off it, on the closed side
    if (s > course.fork) {
      const wide = m.hi - m.lo;
      for (let e = 0; e < wide && beside(m, x, z).some((q) => away(q, x, z) < CLEAR); e += 0.3) o -= side * 0.3, [x, z] = [m.x - m.dz * o, m.z + m.dx * o];
      if (beside(m, x, z).some((q) => away(q, x, z) < CLEAR)) continue;
    }
    const floor = world.floorAt(x, z, m.y ?? y);
    if (floor !== null) beacons.push([r2(x), r2(floor), r2(z), r3(Math.atan2(m.dx, m.dz))]);
  }
  // ---- the boards
  const notices = [];
  for (const d of NOTICES) for (const off of MAY) {
    const s = first - d + off;
    if (s < 5) continue;
    const m = course.at(s), o = m.hi + VERGE, spots = [-HALF, 0, HALF].map((e) => [m.x - m.dz * (o + e), m.z + m.dx * (o + e)]);
    if (spots.some(([x, z]) => beside(m, x, z).some((t) => away(t, x, z) < 1) || !world.has(x, z))) continue;
    // a wall or a bridge's parapet where the board would be
    if (spots.some(([x, z]) => world.surfaces(x, z).some((h) => m.y !== null && h > m.y + 1.2 && h < m.y + 4))) continue;
    const floor = world.floorAt(...spots[1], m.y ?? y);
    if (floor === null) continue;
    notices.push([r2(spots[1][0]), r2(m.y === null || Math.abs(floor - m.y) < 1.5 ? floor : m.y), r2(spots[1][1]), r3(Math.atan2(m.dx, m.dz)), d]);
    break;
  }
  return { at: [r2(c.x - c.dz * mid), r2(y), r2(c.z + c.dx * mid)], turn: r3(Math.atan2(c.dx, c.dz)), left: r1(mid - lo), right: r1(hi - mid), before: r1(course.fork - first), beacons, leaves: side, notices, open: r1(free), s: at - course.fork };
}

/** The carriageway from the lanes of the traffic: metres along its line; lo, hi, exit = metres right of it to the edges of its lanes and of the exit's. */
function laneCourse({ net, lanes }, gate) {
  if (!lanes) return null;
  const a = net.nodes[gate.node], b = net.nodes[gate.next], len = Math.hypot(b.x - a.x, b.z - a.z) || 1, [p, q] = [{}, {}];
  let best = null;
  for (const l of lanes.lines) {
    if (l.link) continue;
    const u = lanes.nearest(l, a.x, a.z, 9);
    if (u < 0 || u > l.length - 12) continue;
    lanes.at(l, u, 0, p);
    lanes.at(l, u + 5, 0, q);
    const d = Math.hypot(p.x - a.x, p.z - a.z);
    if (((q.x - p.x) * (b.x - a.x) + (q.z - p.z) * (b.z - a.z)) / (5 * len) > 0.85 && (!best || d < best.d)) best = { l, u, d };
  }
  if (!best) return null;
  const { l } = best, outs = l.out.filter((w) => Math.abs(w.at - best.u) < 80 && w.at < l.length - 1).sort((v, w) => Math.abs(v.at - best.u) - Math.abs(w.at - best.u));
  if (!outs.length) return null;
  const fork = outs[0].at, own = outs.filter((w) => Math.abs(w.at - fork) < 1).map((w) => w.lane), [e0, e1] = [Math.min(...own), Math.max(...own)];
  const cut = lanes.cut(l, Math.max(0, fork - 1)), side = e0 + e1 >= l.lo[cut] + l.hi[cut] - 1 ? 1 : -1;
  return {
    length: l.length, fork, side, ends: side > 0 ? Math.max(1, e0 - l.lo[cut]) : Math.max(1, l.hi[cut] - 1 - e1),
    mine: (t) => t.line === l.id,
    at(s) {
      const c = lanes.cut(l, s), w = l.width[Math.min(l.width.length - 1, Math.round(s / l.step))], side0 = lanes.sideOf(l, s, 0);
      lanes.at(l, s, 0, p);
      lanes.at(l, s + 1, 0, q);
      const n = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      return { x: p.x, z: p.z, y: p.y, dx: (q.x - p.x) / n, dz: (q.z - p.z) / n, lo: side0 + (l.lo[c] - 0.5) * w, hi: side0 + (l.hi[c] - 0.5) * w, exit: side0 + (side > 0 ? e0 - 0.5 : e1 + 0.5) * w };
    },
  };
}

/** The same from the map, for an expressway without known lanes: the exit is taken to leave to the right. */
function mapCourse({ net }, gate, g, returns) {
  const S = net.segments, points = [net.nodes[gate.node]], segs = [], seen = new Set([gate.node]);
  const first = (v, w) => FAST.test(S[w[1]].road.class) - FAST.test(S[v[1]].road.class) || S[w[1]].road.width - S[v[1]].road.width;
  const go = (links, n, i, far, any, add) => {
    for (let left = far; ; ) {
      add(net.nodes[n], i);
      seen.add(n);
      if ((left -= S[i].len) <= 0) return;
      const l = links[n], on = [];
      for (let k = 0; k < l.length; k += 2) if (!seen.has(l[k]) && (any || FAST.test(S[l[k + 1]].road.class))) on.push([l[k], l[k + 1]]);
      if (!on.length) return;
      [n, i] = on.sort(first)[0];
    }
  };
  go(g.on, gate.next, gate.seg, BEHIND, false, (p, i) => (points.push(p), segs.push(i)));
  // backwards along the expressway, or along the road one comes to it on
  const l = g.back[gate.node], into = l.flatMap((n, k) => (k & 1 || seen.has(n) ? [] : [[n, l[k + 1]]]));
  into.sort(first);
  if (into.length) go(g.back, ...into[0], 1300, true, (p, i) => (points.unshift(p), segs.unshift(i)));
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const own = new Set(segs), lane = 3.5;
  // the slip road leaves to the side it lies on
  const a = net.nodes[gate.node], b = net.nodes[gate.next], other = g.on[gate.node].find((n, k) => !(k & 1) && n !== gate.next && returns[n]), o = net.nodes[other];
  const side = (b.x - a.x) * (o.z - a.z) - (b.z - a.z) * (o.x - a.x) >= 0 ? 1 : -1;
  return {
    length: along.at(-1), fork: along[points.indexOf(a)], side, ends: Math.max(1, (S[gate.seg].road.lanes ?? 2) - 1),
    mine: (t) => own.has(t.seg),
    at(s) {
      let i = 0;
      while (i < along.length - 2 && along[i + 1] < s) i++;
      const [p, q] = [points[i], points[i + 1]], len = along[i + 1] - along[i] || 1, t = (s - along[i]) / len, seg = S[segs[i]], half = seg.road.width / 2;
      return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, y: seg.deck?.find((v) => v !== null) ?? null, dx: (q.x - p.x) / len, dz: (q.z - p.z) / len, lo: -half, hi: half, exit: side > 0 ? half - lane : lane - half };
    },
  };
}
