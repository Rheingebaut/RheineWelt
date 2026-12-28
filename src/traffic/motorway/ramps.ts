// Where a slip road meets the town: who reaches the end of an exit drives on in the town's traffic, and who drives the town's streets past
// an entry may turn up it and drive on in the motorway's. No three.js, no physics.
import { Path, type Edge, type Lanes } from '../lanes';
import { Vehicle, type Kind, type TrafficSim } from '../sim';
import type { Line, Pose } from './net';
import { MOST, type MotorwaySim } from './sim';

/** Metres before the end of an exit at which a car changes over. */
const HANDS = 25;
/** Speed at which one arrives there, m/s. */
const ARRIVES = 12;
/** Metres from the end of a slip road to the street node it belongs to. */
const NEAR = 16;
/** Metres up an entry to which the town's car is led, and how far up it changes over. */
const UP = 60;
const CHANGES = 15;
/** Share of those passing an entry who take it. */
const TAKES = 0.3;
/** Farther from the player, metres, an exit just ends: the town keeps nobody there. */
const FAR = 450;

interface Mouth {
  line: Line;
  /** The line's end there, and the direction of travel. */
  x: number;
  z: number;
  dx: number;
  dz: number;
}

export class Ramps {
  readonly exits: Mouth[] = [];
  readonly entries: Mouth[] = [];
  readonly count = { left: 0, entered: 0 };
  private made = 0;

  constructor(
    private sim: MotorwaySim,
    private lanes: Lanes,
    private town: TrafficSim,
    private random: () => number = Math.random,
  ) {
    const { net } = sim;
    const closed = new Set(net.closed.map((c) => c[0]));
    for (const l of net.lines) {
      if (!l.link || closed.has(l.id)) continue;
      if (!l.open[1] && !l.out.some((w) => w.at > l.length - 1)) this.exits.push(this.mouth(l, l.x.length - 1));
      if (!l.open[0] && !l.in.some((w) => w.toAt < 1)) this.entries.push(this.mouth(l, 0));
    }
    net.brake(this.exits.map((m) => m.line.id), ARRIVES);
    sim.mouths = new Set(this.exits.map((m) => m.line.id));
  }

  private mouth(line: Line, k: number): Mouth {
    const [p, q] = [Math.max(0, k - 1), Math.min(line.x.length - 1, k + 1)];
    const [dx, dz] = [line.x[q]! - line.x[p]!, line.z[q]! - line.z[p]!];
    const len = Math.hypot(dx, dz) || 1;
    return { line, x: line.x[k]!, z: line.z[k]!, dx: dx / len, dz: dz / len };
  }

  /** The street that begins where this exit ends, or null. No turning back. */
  private onward(m: Mouth): Edge | null {
    let best: Edge | null = null;
    let score = Infinity;
    for (const e of this.lanes.edges) {
      if (e.unsure) continue;
      const d = Math.hypot(e.ax - m.x, e.az - m.z);
      const turn = e.ux * m.dx + e.uz * m.dz;
      if (d > NEAR || turn < -0.35) continue;
      // the nearest, and of those the straightest
      const s = d + (1 - turn) * 8;
      if (s < score) [best, score] = [e, s];
    }
    return best;
  }

  /** A road piece from one point to another that is in no network: the way off the end of a slip road, or up one. */
  private piece(a: { x: number; z: number }, b: { x: number; z: number }, like: Edge, from: number, to: number, next: Edge[]): Edge {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    return {
      id: -++this.made, from, to, ax: a.x, az: a.z, bx: b.x, bz: b.z, len, ux: (b.x - a.x) / len, uz: (b.z - a.z) / len,
      road: like.road, rank: 7, speed: 50 / 3.6, traffic: 0, oneway: true, right: 0, left: 0, deckA: null, deckB: null, next, exit: !next.length,
    };
  }

  /** For the town's planning: the way up an entry for one who comes along `e`, or null. */
  up = (e: Edge, kind: Kind): Edge | null => {
    if (kind.rail || kind.bicycle || !this.sim.kinds.some((k) => !k.trailer && k.puller.id === kind.id)) return null;
    for (const m of this.entries) {
      if (Math.abs(m.x - e.bx) > NEAR || Math.abs(m.z - e.bz) > NEAR || e.ux * m.dx + e.uz * m.dz < -0.35) continue;
      if (this.random() >= TAKES * this.sim.amount) return null;
      const { net } = this.sim;
      const s = Math.min(UP, m.line.length - 5);
      const p: Pose = { x: 0, y: 0, z: 0 };
      net.at(m.line, s, net.sideOf(m.line, s, m.line.hi[net.cut(m.line, s)]! - 1), p);
      if (Math.hypot(p.x - e.bx, p.z - e.bz) < CHANGES + 5) return null;
      return { ...this.piece({ x: e.bx, z: e.bz }, p, e, e.to, -1 - m.line.id, []), ramp: m.line.id };
    }
    return null;
  };

  /** Town cars that are on their way up change over, and motorway cars that reach the end of an exit. */
  update(me: { x: number; z: number }, colourOf: (slot: number) => string | null): void {
    this.enter();
    this.queue();
    this.leave(me, colourOf);
  }

  private enter(): void {
    const { sim } = this;
    for (const v of [...this.town.vehicles]) {
      if (v.guided || v.loose || v.carries) continue;
      const last = v.path.last;
      if (last?.ramp === undefined || v.s + v.nose < v.path.length - last.len + CHANGES) continue;
      const line = sim.net.lines[last.ramp]!;
      const at = sim.net.nearest(line, v.x, v.z, 25);
      if (at < 0) continue;
      const lane = line.hi[sim.net.cut(line, at)]! - 1;
      const kind = sim.kinds.findIndex((k) => !k.trailer && k.puller.id === v.kind.id);
      // no room just now: it drives on towards the end and is asked again
      if (!sim.put(line, at, lane, sim.kinds[kind]!.heavy, { kind, v: v.v, colour: v.colour })) continue;
      this.town.leave(v);
      this.count.entered++;
    }
  }

  /** Who stands in the town's traffic at the end of an exit is in the way of those behind. */
  private queue(): void {
    const { sim } = this;
    sim.stops.clear();
    for (const v of this.town.vehicles) {
      if (v.guided) continue;
      for (const m of this.exits) {
        if (Math.abs(v.x - m.x) > 60 || Math.abs(v.z - m.z) > 60) continue;
        // one who crosses there is not in the queue
        if (-Math.sin(v.heading) * m.dx - Math.cos(v.heading) * m.dz < 0.5) continue;
        const at = sim.net.nearest(m.line, v.x, v.z, 5);
        if (at < 0 || at < m.line.length - 60) continue;
        sim.stops.set(m.line.id, Math.min(sim.stops.get(m.line.id) ?? Infinity, at - v.kind.length / 2));
      }
    }
  }

  private leave(me: { x: number; z: number }, colourOf: (slot: number) => string | null): void {
    const { sim } = this;
    const p: Pose = { x: 0, y: 0, z: 0 };
    for (const m of this.exits) {
      if (Math.hypot(m.x - me.x, m.z - me.z) > FAR) continue;
      for (let i = 0; i < MOST; i++) {
        if (!sim.alive[i] || sim.line[i] !== m.line.id || sim.s[i]! < m.line.length - HANDS) continue;
        const { puller: kind, trailer } = sim.kinds[sim.kind[i]!]!;
        const e = !trailer && !sim.shock[i] ? this.onward(m) : null;
        if (!e) continue;
        sim.spot(i, 0, p);
        // the car's length behind it belongs to the way, so that both axles are on it
        const s = kind.length;
        const front = { x: p.x + m.dx * kind.front, z: p.z + m.dz * kind.front };
        const a = { x: front.x - m.dx * s, z: front.z - m.dz * s };
        if (Math.hypot(e.ax - a.x, e.az - a.z) < s + 1) continue;
        const first = this.piece(a, { x: e.ax, z: e.az }, e, -1 - m.line.id, e.from, [e]);
        const path = new Path(first, 0, false, 6.5, this.lanes.junction);
        path.extend(e);
        const v = new Vehicle(kind, path, s, colourOf(i));
        v.v = Math.min(sim.v[i]!, ARRIVES);
        this.town.adopt(v);
        sim.remove(i);
        this.count.left++;
      }
    }
  }
}
