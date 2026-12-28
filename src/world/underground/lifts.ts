// The lifts of the underground: E at a door calls the car, he walks in, rides behind closed doors and walks out on another floor.
// The shafts are in the rooms (plan.ts), solid for everybody on foot; what moves is drawn here, one mesh for each station.
import type { MenuSpec } from '../../game/menu';
import type { Mover, Player } from '../../player/player';
import { EDGE, localOf, STATIONS, worldOf, type Lift, type Station } from './plan';

/** m/s of the car, its gain in speed, seconds of the doors, seconds of the steps in and out, and that the doors stay open for others. */
const FAST = 1.8;
const GAIN = 0.9;
const DOORS = 0.9;
const STEPS = 1.1;
const STAYS = 1.5;
/** Metres from the middle of the shaft to where he stands before a door, and how near he has to be. */
export const BEFORE = 1.48;
const NEAR = 2.7;

/** What is drawn of a lift: height of the car's floor, and how far the doors of each floor are open (0..1), by the side of the shaft. */
export interface LiftState {
  y: number;
  open: { door: number; side: 1 | -1; share: number }[];
}
interface Place {
  s: Station;
  lift: Lift;
  door: number;
  side: 1 | -1;
}

/** Seconds and height of a ride: it gains speed, goes evenly and slows down. */
export function rideAt(from: number, to: number, t: number): { y: number; done: boolean } {
  const long = Math.abs(to - from);
  if (long < 1e-3) return { y: to, done: true };
  const gain = Math.min(FAST / GAIN, Math.sqrt(long / GAIN));
  const top = gain * GAIN;
  const even = Math.max(0, (long - top * gain) / top);
  const all = 2 * gain + even;
  if (t >= all) return { y: to, done: true };
  const way = t < gain ? (GAIN * t * t) / 2 : t < gain + even ? (top * gain) / 2 + top * (t - gain) : long - (GAIN * (all - t) ** 2) / 2;
  return { y: from + Math.sign(to - from) * way, done: false };
}

/** What a floor is called on the buttons. */
export function floorName(s: Station, lift: Lift, y: number): string {
  const level = s.levels.find((l) => Math.abs(l.rail + EDGE - y) < 0.05);
  if (level) {
    const mine = level.platforms.find((p) => lift.u > p.u[0]! - 1 && lift.u < p.u[1]! + 1);
    const tracks = (mine ? [mine] : level.platforms).flatMap((p) => p.names).sort();
    return `Bahnsteig, Gleis ${tracks.join(' und ')}`;
  }
  return Math.abs(s.floor - y) < 0.05 ? 'Halle' : 'Straße';
}

/** Where he stands before a door. */
export const before = ({ s, lift, door, side }: Place): { x: number; y: number; z: number } => ({ ...worldOf(s, lift.t + side * BEFORE, lift.u), y: lift.doors[door]! });

/** Where he stands in the car: away from the door he will leave by, so that he sees it whole. */
const inside = ({ s, lift, side }: Place): { x: number; z: number } => worldOf(s, lift.t - side * 0.5, lift.u);

/** The door he stands at. */
export function doorAt(at: { x: number; y: number; z: number }): Place | null {
  for (const s of STATIONS) {
    if (Math.abs(at.x - s.x) > 200 || Math.abs(at.z - s.z) > 200) continue;
    const [t, u] = localOf(s, at.x, at.z);
    for (const lift of s.lifts) {
      if (Math.abs(u - lift.u) > 0.95 || Math.abs(t - lift.t) > NEAR || Math.abs(t - lift.t) < 1) continue;
      const door = lift.doors.findIndex((y) => Math.abs(y - at.y) < 0.6);
      if (door >= 0) return { s, lift, door, side: t > lift.t ? 1 : -1 };
    }
  }
  return null;
}

type Host = Pick<Player, 'mover' | 'mode' | 'cam' | 'walker'>;
interface World {
  /** The floor nearest below this height. */
  standAt(x: number, z: number, y?: number): number | null;
  openList(spec: MenuSpec): boolean;
  closeList(): void;
}
type Phase = 'call' | 'open' | 'in' | 'shut' | 'ride' | 'arrive' | 'out' | 'after';

export class Lifts implements Mover {
  /** Where each car stands. */
  private cars = new Map<Lift, number>();
  private now: { from: Place; to: Place; phase: Phase; t: number; begin: number; at: { x: number; y: number; z: number } } | null = null;
  private yaw = 0;

  constructor(private player: Host, private world: World) {}

  /** The one that is moving, for its picture; null = all doors are shut. */
  state(): { lift: Lift; state: LiftState } | null {
    const n = this.now;
    if (!n) return null;
    const share = n.phase === 'open' || n.phase === 'arrive' ? n.t / DOORS : n.phase === 'shut' ? 1 - n.t / DOORS : n.phase === 'in' || n.phase === 'out' ? 1 : n.phase === 'after' ? 1 - Math.max(0, n.t - STAYS) / DOORS : 0;
    const at = n.phase === 'arrive' || n.phase === 'out' || n.phase === 'after' ? n.to : n.from;
    const open = Math.min(1, Math.max(0, share));
    return { lift: n.from.lift, state: { y: this.height(n.from.lift), open: open > 0 ? [{ door: at.door, side: at.side, share: open }] : [] } };
  }

  private height(l: Lift): number {
    return this.cars.get(l) ?? l.doors[0]!;
  }

  /** Can he get out there: is there a floor before that door? */
  private free(p: Place): boolean {
    const { x, y, z } = before(p);
    const floor = this.world.standAt(x, z, y + 0.3);
    return floor !== null && Math.abs(floor - y) < 0.35;
  }

  action(e: string): { hint: string; run: () => void } | null {
    const { walker, mover, mode } = this.player;
    if (this.now || !walker || mover || mode !== 'foot') return null;
    const from = doorAt(walker.curr);
    if (!from) return null;
    const floors = from.lift.doors.map((_, door) => door).filter((d) => d !== from.door).reverse();
    const go = (door: number): void => {
      const side = [-from.side as 1 | -1, from.side].find((side) => this.free({ ...from, door, side }));
      if (side !== undefined) this.start(from, { ...from, door, side });
    };
    const name = (d: number): string => floorName(from.s, from.lift, from.lift.doors[d]!);
    if (floors.length === 1) return { hint: `${e} – Aufzug: ${name(floors[0]!)}`, run: () => go(floors[0]!) };
    const rows = (): ReturnType<MenuSpec['rows']> => floors.map((d) => ({ id: `lift-${d}`, label: name(d), detail: d > from.door ? 'nach oben' : 'nach unten', enabled: true, run: () => (this.world.closeList(), go(d)) }));
    return { hint: `${e} – Aufzug nehmen`, run: () => void this.world.openList({ id: 'lift', title: `Aufzug ${from.s.name}`, rows, verb: 'fahren' }) };
  }

  private start(from: Place, to: Place): void {
    if (this.now) return;
    this.now = { from, to, phase: 'call', t: 0, begin: this.height(from.lift), at: { ...this.player.walker!.curr } };
  }

  /** While he does not ride: the car comes, and the doors shut behind him. */
  tick(dt: number): void {
    if (this.now && this.player.mover !== this) this.step(dt);
  }

  private step(dt: number): void {
    const n = this.now!;
    const { walker } = this.player;
    n.t += dt;
    const next = (phase: Phase): void => void ([n.phase, n.t] = [phase, 0]);
    const { lift } = n.from;
    const [low, high] = [lift.doors[n.from.door]!, lift.doors[n.to.door]!];
    if (n.phase === 'call' || n.phase === 'open') {
      // he has gone away, or into a vehicle
      const here = walker && this.player.mode === 'foot' && !this.player.mover ? doorAt(walker.curr) : null;
      if (here?.lift !== lift || here.door !== n.from.door) {
        this.cars.set(lift, n.phase === 'open' ? low : this.height(lift));
        this.now = null;
        return;
      }
      n.from.side = here.side;
    }
    if (n.phase === 'call') {
      // nobody waits long: from far away it is on its way already
      const at = rideAt(low + Math.max(-4, Math.min(4, n.begin - low)), low, n.t);
      this.cars.set(lift, at.y);
      if (at.done) next('open');
    } else if (n.phase === 'open' && n.t >= DOORS) {
      next('in');
      n.at = { ...walker!.curr };
      const inwards = worldOf(n.from.s, lift.t, lift.u);
      this.yaw = Math.atan2(-(inwards.x - n.at.x), -(inwards.z - n.at.z));
      this.player.mover = this;
      walker!.setEnabled(false);
      this.player.cam.yaw = this.yaw;
      this.player.cam.pitch = 0;
    } else if (n.phase === 'in') {
      const k = Math.min(1, n.t / STEPS);
      const m = inside(n.to);
      this.put(n.at.x + (m.x - n.at.x) * k, low, n.at.z + (m.z - n.at.z) * k);
      if (k === 1) next('shut');
    } else if (n.phase === 'shut') {
      if (n.t >= DOORS) next('ride');
      const m = inside(n.to);
      this.put(m.x, low, m.z);
    } else if (n.phase === 'ride') {
      const at = rideAt(low, high, n.t);
      this.cars.set(lift, at.y);
      const m = inside(n.to);
      this.put(m.x, at.y, m.z);
      // out where he came in: he turns round on the way
      if (n.to.side === n.from.side) {
        const was = Math.min(1, Math.max(0, (n.t - dt) / 1.2));
        this.player.cam.yaw += (Math.min(1, n.t / 1.2) - was) * Math.PI;
      }
      if (at.done) next('arrive');
    } else if (n.phase === 'arrive') {
      const m = inside(n.to);
      this.put(m.x, high, m.z);
      if (n.t >= DOORS) next('out');
    } else if (n.phase === 'out') {
      const k = Math.min(1, n.t / STEPS);
      const [m, o] = [inside(n.to), before(n.to)];
      this.put(m.x + (o.x - m.x) * k, high, m.z + (o.z - m.z) * k);
      if (k === 1) {
        next('after');
        this.leave(n.to);
      }
    } else if (n.phase === 'after' && n.t >= STAYS + DOORS) this.now = null;
  }

  private put(x: number, y: number, z: number): void {
    this.player.walker!.carry({ x, y, z });
  }

  private leave(p: Place): void {
    const { player } = this;
    if (player.mover !== this) return;
    player.mover = null;
    const walker = player.walker!;
    walker.setEnabled(true);
    const { x, y, z } = before(p);
    walker.place(x, z, player.cam.yaw, y);
    walker.safe = { x, z, y };
    if (this.far !== null) player.cam.distance = this.far;
    this.far = null;
  }

  // ---- as the player's mover
  /** Distance of the camera before he got in. */
  private far: number | null = null;

  fixedUpdate(_still: boolean, dt: number): void {
    if (this.now) this.step(dt);
  }
  render(figure: { visible: boolean }): void {
    figure.visible = false; // the car is small: he looks through his own eyes
    this.far ??= this.player.cam.distance;
    this.player.cam.distance = 0;
  }
  speed(): number {
    return 0;
  }
  pace(): number {
    return 0;
  }
  /** It goes on to its floor. */
  land(): void {}
  /** Ended from outside: he stands where he got in, or where he was going to if he is nearly there. */
  stop(): void {
    const n = this.now;
    this.now = null;
    if (n) this.leave(n.phase === 'arrive' || n.phase === 'out' || n.phase === 'after' ? n.to : n.from);
    else if (this.player.mover === this) {
      this.player.mover = null;
      this.player.walker!.setEnabled(true);
    }
  }
  saveSpot(): { x: number; z: number } {
    const { x, z } = this.landingSpot();
    return { x, z };
  }
  landingSpot(): { x: number; y: number; z: number } {
    return this.now ? before(this.now.from) : { ...this.player.walker!.curr };
  }
}
