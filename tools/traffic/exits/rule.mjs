// Which exits of the motorways lead nowhere. Pure: asks only the road network as the route finder of the game has it
// (src/world/roads.ts, with the stored facts of the world), so what is closed here is what nobody can drive back from.
//   network = a piece of the roads in which one gets from everywhere to everywhere, with motorway in it
//   exit  = a slip road that leaves a carriageway; it goes on when one can drive on from it into a network
//   entry = a slip road that runs into one; it comes from somewhere when one can get to it from a network or from some streets
//   arm   = one of the two ends of a slip road that forks, when only this one leads nowhere
//   ramp  = a slip road up from a street to a carriageway that leads nowhere
//   carriageway = a motorway that leads nowhere behind the last junction where one can still turn off into a network
const FAST = /^(motorway|trunk)$/, SLIP = /^(motorway|trunk)_link$/;
/** Room between posts and cost factor from which on a car does not get along: as in src/world/routing/profiles.ts. */
const ROOM = 2.3, WRONG = 100;

export const passes = (s, dir) => !s.walled && !s.barred && s.gap >= ROOM && s.cost.car[dir] < WRONG;

/** Where one can drive from every node, and from where one comes to it: [node, segment, …]. */
export function graphOf(net) {
  const n = net.nodes.length, on = Array.from({ length: n }, () => []), back = Array.from({ length: n }, () => []);
  net.segments.forEach((s, i) => {
    if (passes(s, 0)) on[s.a].push(s.b, i), back[s.b].push(s.a, i);
    if (passes(s, 1)) on[s.b].push(s.a, i), back[s.a].push(s.b, i);
  });
  return { n, on, back };
}

/** Marks all that is reached along `links` from these nodes; `shut(segment)` = nobody passes there. */
export function flood(links, from, shut = null) {
  const seen = new Uint8Array(links.length), open = [...from];
  for (const k of open) seen[k] = 1;
  while (open.length) {
    const l = links[open.pop()];
    for (let k = 0; k < l.length; k += 2) if (!seen[l[k]] && !shut?.(l[k + 1])) seen[l[k]] = 1, open.push(l[k]);
  }
  return seen;
}

/** A piece of the network counts as one to drive in with so many metres of motorway in it: the city, and the separate piece round Leverkusen. */
const MOTORWAY = 5000;
/** So many metres of streets, with or without motorway, are a place an entry can come from: whoever is there must get out. */
const STREETS = 3000;

/** The pieces of the roads in which one gets from everywhere to everywhere: {node, metres, fast}, the largest first; `fast` = metres of motorway. */
export function piecesOf(net, g) {
  const order = new Int32Array(g.n).fill(-1), low = new Int32Array(g.n), piece = new Int32Array(g.n).fill(-1), next = new Int32Array(g.n), stack = [];
  const pieces = [];
  let count = 0;
  for (let from = 0; from < g.n; from++) {
    if (order[from] >= 0 || !g.on[from].length) continue;
    const calls = [from];
    order[from] = low[from] = count++;
    stack.push(from);
    while (calls.length) {
      const v = calls.at(-1), l = g.on[v];
      if (next[v] < l.length) {
        const w = l[next[v]];
        next[v] += 2;
        if (order[w] < 0) order[w] = low[w] = count++, stack.push(w), calls.push(w);
        else if (piece[w] < 0) low[v] = Math.min(low[v], order[w]);
        continue;
      }
      calls.pop();
      if (calls.length) low[calls.at(-1)] = Math.min(low[calls.at(-1)], low[v]);
      if (low[v] !== order[v]) continue;
      for (let w = -1; w !== v; ) piece[(w = stack.pop())] = pieces.length;
      pieces.push({ node: v, metres: 0, fast: 0 });
    }
  }
  for (const s of net.segments) {
    const p = piece[s.a];
    if (p < 0 || p !== piece[s.b] || !(passes(s, 0) || passes(s, 1))) continue;
    pieces[p].metres += s.len;
    if (FAST.test(s.road.class)) pieces[p].fast += s.len;
  }
  return pieces.sort((a, b) => b.metres - a.metres);
}

/** Every slip road that leaves a carriageway or runs into one: {kind, node, next, seg, fast, goesOn}. */
export function slipRoads(net, g = graphOf(net), { motorway = MOTORWAY, streets = STREETS } = {}) {
  const S = net.segments, pieces = piecesOf(net, g), homes = pieces.filter((p) => p.fast >= motorway).map((p) => p.node);
  const comes = flood(g.on, [...homes, ...pieces.filter((p) => p.metres >= streets).map((p) => p.node)]), returns = flood(g.back, homes), out = [];
  for (let n = 0; n < g.n; n++) for (const [kind, links, other, good] of [['exit', g.on, g.back, returns], ['entry', g.back, g.on, comes]]) {
    const l = links[n];
    const own = [], ahead = [];
    for (let k = 0; k < l.length; k += 2) (SLIP.test(S[l[k + 1]].road.class) ? own : ahead).push([l[k], l[k + 1]]);
    if (!own.length) continue;
    // the carriageway goes through here: the slip road branches off it, or the carriageway itself splits
    const fast = [...ahead.map(([, i]) => S[i]), ...even(other[n]).map((i) => S[i])].find((s) => FAST.test(s.road.class));
    for (const [next, i] of own) {
      if (fast) out.push({ kind, node: n, next, seg: i, fast, goesOn: !!good[next] });
      // a fork of a slip road: only the arm that leads nowhere counts
      else if (own.length + ahead.length > 1 && good[n] && !good[next] && even(other[n]).some((j) => SLIP.test(S[j].road.class) && j !== i)) out.push({ kind, node: n, next, seg: i, fast: null, arm: true, goesOn: false });
      else if (kind === 'exit' && own.length + ahead.length > 1 && good[n] && comes[n] && !good[next]) out.push({ kind, node: n, next, seg: i, fast: null, ramp: true, goesOn: false });
    }
  }
  // straight on, where only turning off leads back
  for (let n = 0; n < g.n; n++) if (returns[n] && comes[n]) for (let k = 0, l = g.on[n]; k < l.length; k += 2) {
    const [next, i] = [l[k], l[k + 1]];
    if (FAST.test(S[i].road.class) && !returns[next] && l.some((m, j) => !(j & 1) && returns[m])) out.push({ kind: 'carriageway', node: n, next, seg: i, fast: S[i], goesOn: false });
  }
  return { homes, comes, returns, list: out };
}
const even = (l) => l.filter((_, k) => k & 1);

/** The way along a slip road from where it branches off, against the traffic for an entry: points, segments, and how far one gets at all. */
export function follow(net, g, slip) {
  const links = slip.kind === 'exit' ? g.on : g.back, S = net.segments;
  const points = [net.nodes[slip.node], net.nodes[slip.next]], segs = [slip.seg];
  let [at, was] = [slip.next, slip.node];
  for (const seen = new Set([was, at]); ; ) {
    const l = links[at], on = [];
    for (let k = 0; k < l.length; k += 2) if (!seen.has(l[k]) && SLIP.test(S[l[k + 1]].road.class)) on.push([l[k], l[k + 1]]);
    if (!on.length) break;
    // straight on at a fork
    const [p, q] = [net.nodes[was], net.nodes[at]];
    const turn = ([k]) => { const r = net.nodes[k]; return -((q.x - p.x) * (r.x - q.x) + (q.z - p.z) * (r.z - q.z)) / (Math.hypot(r.x - q.x, r.z - q.z) || 1); };
    on.sort((a, b) => turn(a) - turn(b));
    [was, at] = [at, on[0][0]];
    seen.add(at);
    points.push(net.nodes[at]);
    segs.push(on[0][1]);
  }
  return { points, segs, end: at };
}

/** Metres from there to the farthest place one gets to, where that is, and the segments on the way. `bad(node)` = belongs to what leads nowhere. */
export function reach(net, g, slip, bad) {
  const links = slip.kind === 'entry' ? g.back : g.on, dist = new Map([[slip.next, net.segments[slip.seg].len]]), segs = new Set([slip.seg]), open = [slip.next];
  let far = slip.next;
  while (open.length) {
    const n = open.shift(), l = links[n];
    if (dist.get(n) > dist.get(far)) far = n;
    for (let k = 0; k < l.length; k += 2) {
      if (!bad(l[k])) continue;
      segs.add(l[k + 1]);
      const d = dist.get(n) + net.segments[l[k + 1]].len;
      if (!(dist.get(l[k]) <= d)) dist.set(l[k], d), open.push(l[k]);
    }
  }
  return { length: dist.get(far), far, segs, nodes: new Set(dist.keys()) };
}
