// Where a closure stands: the barrier behind the point where the slip road has left the carriageway, and before it a row of beacons that
// closes its lane little by little.
const SLIP = /_link$/;
/** Metres of free ground between the lanes of the carriageway and the slip road from which on the barrier may stand; if there never are, `LEAST`. */
const APART = 2.5, LEAST = -0.3;
/** Paving beside the lanes of a slip road that the barrier covers too: left, right (hard shoulder and a little of the verge). */
const BESIDE = [1.2, 2.2];
/** The row of beacons: how long, metres between two, how near to a lane that stays open. */
const TAPER = 72, EVERY = 8, CLEAR = 0.5;
const CELL = 40;

export const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;

/** The lanes of every road a car drives on, as straight pieces with half a width. Motorways with known lanes come from these, all else from the map. */
export function stripsOf({ net, lanes }) {
  const strips = [], cells = new Map();
  const add = (s) => {
    strips.push(s);
    for (let i = Math.floor((Math.min(s.ax, s.bx) - s.half) / CELL); i <= Math.floor((Math.max(s.ax, s.bx) + s.half) / CELL); i++) for (let j = Math.floor((Math.min(s.az, s.bz) - s.half) / CELL); j <= Math.floor((Math.max(s.az, s.bz) + s.half) / CELL); j++) {
      const k = `${i},${j}`;
      (cells.get(k) ?? cells.set(k, []).get(k)).push(s);
    }
  };
  const covered = lanes?.covers() ?? (() => false), [p, q] = [{}, {}];
  net.segments.forEach((s, i) => {
    if (!(s.cost.car[0] < 100 || s.cost.car[1] < 100)) return;
    if (/^(motorway|trunk)/.test(s.road.class) && covered((s.ax + s.bx) / 2, (s.az + s.bz) / 2)) return;
    add({ ax: s.ax, az: s.az, bx: s.bx, bz: s.bz, half: s.road.width / 2, seg: i, line: -1 });
  });
  for (const l of lanes?.lines ?? []) for (let s = 0; s < l.length - 0.5; s += 10) {
    const to = Math.min(l.length, s + 10), c = lanes.cut(l, s + 0.1), n = l.hi[c] - l.lo[c];
    if (n <= 0) continue;
    const mid = (at) => l.zero[Math.min(l.zero.length - 1, Math.round(at / l.step))] + ((l.lo[c] + l.hi[c] - 1) / 2) * l.width[Math.min(l.width.length - 1, Math.round(at / l.step))];
    lanes.at(l, s, mid(s), p);
    lanes.at(l, to, mid(to), q);
    add({ ax: p.x, az: p.z, bx: q.x, bz: q.z, half: (n * l.width[Math.round(s / l.step)]) / 2, seg: -1, line: l.id, s });
  }
  return { strips, near: (x, z) => {
    const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)], out = new Set();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of cells.get(`${i + a},${j + b}`) ?? []) out.add(s);
    return out;
  } };
}

export const away = (s, x, z) => {
  const [dx, dz] = [s.bx - s.ax, s.bz - s.az], t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(s.ax + dx * t - x, s.az + dz * t - z) - s.half;
};

/** The slip road as a course from where it branches off: place and direction at any metre, how far its lanes reach to both sides, its height. */
export function courseOf({ net, lanes }, way, kind) {
  const at = [0];
  for (let i = 1; i < way.points.length; i++) at.push(at[i - 1] + Math.hypot(way.points[i].x - way.points[i - 1].x, way.points[i].z - way.points[i - 1].z));
  const length = at.at(-1);
  const map = (s) => {
    let i = 0;
    while (i < at.length - 2 && at[i + 1] < s) i++;
    const [a, b] = [way.points[i], way.points[i + 1]], len = at[i + 1] - at[i] || 1, t = (s - at[i]) / len;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, seg: way.segs[Math.min(i, way.segs.length - 1)] };
  };
  const [p, q] = [{}, {}];
  /** The line of lanes under a place of it that runs the same way. */
  const lineAt = (m) => {
    let best = null;
    for (const l of lanes?.lines ?? []) {
      if (!l.link || (own && !own.has(l.id))) continue;
      const u = lanes.nearest(l, m.x, m.z, 6);
      if (u < 0) continue;
      lanes.at(l, u, 0, p);
      lanes.at(l, u + 1, 0, q);
      const same = ((q.x - p.x) * m.dx + (q.z - p.z) * m.dz) * (kind === 'exit' ? 1 : -1), d = Math.hypot(p.x - m.x, p.z - m.z);
      if (same > 0.85 && (!best || d < best.d)) best = { l, u, d };
    }
    return best;
  };
  // its own lines are those under it once it has left the fork, where the slip road it comes from lies in the same place
  let own = null;
  const found = new Set();
  for (let s = Math.min(30, length / 2); s <= Math.min(length, 400); s += 5) found.add(lineAt(map(s))?.l.id ?? -1);
  found.delete(-1);
  own = found;
  return { length, lines: own, at(s) {
    const m = map(s), on = lineAt(m), forward = kind === 'exit' ? 1 : -1;
    if (!on) {
      const seg = net.segments[m.seg], half = seg.road.width / 2, deck = seg.deck?.find((v) => v !== null) ?? null;
      return { ...m, left: half, right: half, y: deck, line: -1, lanes: seg.road.lanes ?? 1 };
    }
    const { l, u } = on, k = Math.min(l.zero.length - 1, Math.round(u / l.step)), c = lanes.cut(l, u), w = l.width[k];
    const [a, b] = [l.zero[k] + (l.lo[c] - 0.5) * w, l.zero[k] + (l.hi[c] - 0.5) * w]; // edges, right of the line in the direction of the traffic
    lanes.at(l, u, (a + b) / 2, p);
    lanes.at(l, u + 1, (a + b) / 2, q);
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    return { x: p.x, z: p.z, y: p.y, dx: ((q.x - p.x) / len) * forward, dz: ((q.z - p.z) / len) * forward, left: (b - a) / 2, right: (b - a) / 2, seg: m.seg, line: l.id, u, lanes: l.hi[c] - l.lo[c] };
  } };
}

/** The barrier and the beacons of a slip road that is to be closed, or why there is no room. */
export function placeOf(world, strips, slip, way) {
  const course = courseOf(world, way, slip.kind), exit = slip.kind === 'exit', own = new Set(way.segs);
  const { lines } = course;
  const others = (x, z) => [...strips.near(x, z)].filter((t) => !own.has(t.seg) && !lines.has(t.line));
  const [bl, br] = exit ? BESIDE : [BESIDE[1], BESIDE[0]]; // the hard shoulder is on the right of the traffic, the left of who comes against it
  const room = (s) => {
    let least = Infinity;
    for (const ds of [-3, 0, 4]) {
      const c = course.at(Math.max(0, Math.min(course.length, s + ds)));
      for (let o = -c.left; o <= c.right + 0.01; o += (c.left + c.right) / 6) for (const t of others(c.x - c.dz * o, c.z + c.dx * o)) least = Math.min(least, away(t, c.x - c.dz * o, c.z + c.dx * o));
    }
    return least;
  };
  /** Would the barrier there stand on another road? One whose lanes are the slip road's own line further on is not among `others`. */
  const onRoad = (s) => {
    const c = course.at(s), [lo, hi] = [-c.left - bl, c.right + br];
    return world.net.segments.some((t, i) => {
      if (own.has(i) || !/^(motorway|trunk)/.test(t.road.class) || !(t.cost.car[0] < 100 || t.cost.car[1] < 100) || Math.hypot(t.ax - c.x, t.az - c.z) > t.len + 25) return false;
      for (let u = 0; u <= 1; u += 0.5 / Math.max(t.len, 0.5)) {
        const [x, z] = [t.ax + (t.bx - t.ax) * u - c.x, t.az + (t.bz - t.az) * u - c.z];
        const [on, side] = [x * c.dx + z * c.dz, -x * c.dz + z * c.dx];
        if (on > -1 && on < 3 && side > lo && side < hi) return true;
      }
      return false;
    });
  };
  let at = null, best = { s: 0, room: -Infinity };
  const last = Math.min(course.length - 4, 700);
  for (let s = 6; s <= last; s += 2) {
    const r = room(s);
    if (onRoad(s)) continue;
    if (r > best.room) best = { s, room: r };
    if (r >= APART) { at = s; break; }
  }
  if (at === null && best.room >= LEAST) at = best.s;
  if (at === null) return { why: course.length < 12 ? 'the world ends where the lane begins' : `its lane never gets clear of the carriageway (${r1(Math.max(0, best.room))} m)` };
  const c = course.at(at), hint = c.y ?? world.net.segments[c.seg].deck?.[0] ?? world.groundAt(c.x, c.z) ?? 0;
  const y = world.floorAt(c.x, c.z, hint);
  if (y === null) return { why: 'no ground there' };
  // it reaches over the shoulder, but never into a lane beside it
  const free = (sign, half, wish) => { let e = 0; while (e > -1.4 && others(c.x - c.dz * sign * (half + e), c.z + c.dx * sign * (half + e)).some((t) => away(t, c.x - c.dz * sign * (half + e), c.z + c.dx * sign * (half + e)) < CLEAR)) e -= 0.2; if (e < 0) return half + e; while (e + 0.2 <= wish) { const o = sign * (half + e + 0.2), x = c.x - c.dz * o, z = c.z + c.dx * o; if (others(x, z).some((t) => away(t, x, z) < CLEAR)) break; e += 0.2; } return half + e; };
  const left = free(-1, c.left, bl), right = free(1, c.right, br);
  const beacons = [];
  let before = 0;
  if (exit) {
    // which side the carriageway is on: there the row ends, at the point of the gore
    const g = course.at(Math.max(0, at - 6)), side = Math.sign(nearestSide(others, g)) || -1;
    const lane = exitLane(world.lanes, course.lines);
    for (let d = TAPER; d >= EVERY; d -= EVERY) {
      const t = 1 - (d - EVERY) / (TAPER - EVERY), s = at - d;
      const m = s >= 0 ? course.at(s) : lane?.at(s);
      if (!m) continue;
      const half = side < 0 ? m.right : m.left, o = -side * (half + 0.3) * (1 - t) + side * ((side < 0 ? m.left : m.right) - 0.2) * t, x = m.x - m.dz * o, z = m.z + m.dx * o;
      if (s >= 0 && others(x, z).some((q) => away(q, x, z) < CLEAR)) continue;
      const floor = world.floorAt(x, z, m.y ?? y);
      if (floor === null) continue;
      if (s < 0) before = Math.max(before, -s);
      beacons.push([r2(x), r2(floor), r2(z), r3(Math.atan2(m.dx, m.dz))]);
    }
  }
  return { at: [r2(c.x), r2(y), r2(c.z)], turn: r3(Math.atan2(c.dx, c.dz)), left: r1(left), right: r1(right), before: r1(before), beacons, s: at, lineY: c.y, line: c.line };
}

/** −1 = the nearest other lanes lie to the left of who drives there, 1 = to the right. */
function nearestSide(others, c) {
  let best = { d: Infinity, side: 0 };
  for (const o of [-1, 1]) for (let e = 0; e < 25; e += 0.5) {
    const k = o * e, x = c.x - c.dz * k, z = c.z + c.dx * k;
    if (e < best.d && others(x, z).some((t) => away(t, x, z) < 0)) best = { d: e, side: o };
  }
  return best.side;
}

/**
 * The lane that only leads to this exit, on the carriageway before the fork: like a course, with negative metres. null = there is none,
 * the exit branches off a lane that goes on.
 */
function exitLane(lanes, lines) {
  for (const id of lines) {
    const l = lanes.lines[id], into = l.in.filter((w) => w.toAt < 1);
    if (!into.length) continue;
    const { from, at } = into[0], own = into.filter((w) => w.from === from).map((w) => w.lane), [lo, hi] = [Math.min(...own), Math.max(...own) + 1];
    const c = lanes.cut(from, Math.min(from.length, at + 1));
    if (at < from.length - 1 && own.some((k) => k >= from.lo[c] && k < from.hi[c])) return null;
    const [p, q] = [{}, {}];
    return { at(s) {
      const u = at + s, d = lanes.cut(from, u);
      if (u < 1 || lo < from.lo[d] || hi > from.hi[d]) return null;
      const w = from.width[Math.min(from.width.length - 1, Math.round(u / from.step))], side = lanes.sideOf(from, u, lo) + ((hi - lo - 1) * w) / 2;
      lanes.at(from, u, side, p);
      lanes.at(from, u + 1, side, q);
      const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      return { x: p.x, z: p.z, y: p.y, dx: (q.x - p.x) / len, dz: (q.z - p.z) / len, left: ((hi - lo) * w) / 2, right: ((hi - lo) * w) / 2 };
    } };
  }
  return null;
}

/** The sign "exit closed": metres before the fork, best first; its middle so far beside the outermost lane (on the hard shoulder), half its width. */
const AHEAD = [100, 90, 110, 80, 120, 70, 60, 140, 50, 40, 30, 20, 12], ASIDE = 1.9, HALF = 0.8;
/** How far from the middle of the road it may stand, how uneven the ground under it may be, how near to a beacon. */
const REACH = 22, UNEVEN = 0.35, FROM_BEACON = 6, BEHIND = 1.4;
/**
 * Where the sign stands that announces a closed exit without a board of its own: [x, y, z, turn, 1 = the exit branches off to the right, -1 = to the left].
 * `back`: the road one comes on, from the fork backwards. null = no place.
 */
export function noticeOf(world, strips, back, place, right) {
  const free = (x, z) => Math.min(Infinity, ...[...strips.near(x, z)].map((t) => away(t, x, z)));
  const heights = heightsBack(world, back, place);
  for (const side of [1, -1]) for (const d of AHEAD) {
    let [i, gone] = [0, 0];
    const len = (k) => Math.hypot(back[k + 1][0] - back[k][0], back[k + 1][1] - back[k][1]);
    while (i + 1 < back.length && gone + len(i) < d) gone += len(i++);
    if (i + 1 >= back.length) continue; // so far back it is the road before another exit
    const [[bx, bz], [ax, az]] = [back[i], back[i + 1]], l = len(i), [dx, dz] = [(bx - ax) / l, (bz - az) / l];
    const [mx, mz] = [bx - dx * (d - gone), bz - dz * (d - gone)], road = heights[Math.min(heights.length - 1, Math.round(d / WALK))];
    for (let o = 1; o < REACH; o += 0.2) {
      const [x, z] = [mx - dz * o * side, mz + dx * o * side];
      if (free(x, z) < ASIDE) continue;
      const feet = [-HALF, 0, HALF].map((e) => world.floorAt(x - dz * e, z + dx * e, road));
      if (feet.some((y) => y === null) || Math.max(...feet) - Math.min(...feet) > UNEVEN || Math.abs(feet[1] - road) > 1) break;
      if (place.beacons.some(([px, , pz]) => Math.hypot(px - x, pz - z) < FROM_BEACON)) break;
      return [r2(x), r2(feet[1]), r2(z), r3(Math.atan2(dx, dz)), right ? 1 : -1];
    }
  }
  // two forks a few metres apart: there it stands behind the barrier and looks over it
  const [dx, dz] = [Math.sin(place.turn), Math.cos(place.turn)], o = 1.2 - place.left, [x, z] = [place.at[0] - dz * o + dx * BEHIND, place.at[2] + dx * o + dz * BEHIND];
  const y = world.floorAt(x, z, place.at[1]);
  return y === null || Math.abs(y - place.at[1]) > 0.5 ? null : [r2(x), r2(y), r2(z), place.turn, right ? 1 : -1];
}
/** Height of the road at every full `WALK` metres back from the fork, followed from the barrier on: over a bridge it stays up there. */
const WALK = 4;
function heightsBack(world, back, place) {
  const out = [], [fx, fz] = back[0], [bx, , bz] = place.at, far = Math.hypot(fx - bx, fz - bz);
  let y = place.at[1];
  for (let s = WALK; s < far; s += WALK) y = world.floorAt(bx + ((fx - bx) * s) / far, bz + ((fz - bz) * s) / far, y) ?? y;
  for (let i = 0, on = 0; i + 1 < back.length; i++) {
    const [[x0, z0], [x1, z1]] = [back[i], back[i + 1]], l = Math.hypot(x1 - x0, z1 - z0);
    for (; on < l; on += WALK) out.push((y = world.floorAt(x0 + ((x1 - x0) * on) / l, z0 + ((z1 - z0) * on) / l, y) ?? y));
    on -= l;
  }
  return out;
}
