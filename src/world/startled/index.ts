// Birds fly up from shrubs and hedges when somebody walks through them or a car goes past close by (switch `startledBirds`).
// They circle, come down beside the bush and peck there, and fly off: src/vendor/ruhrside/birds/, taken over from ruhrside.com.
import type * as THREE from 'three';
import type { KeepOut } from '../../core/types';
import { Flock, type Around, type Comes } from '../../vendor/ruhrside/birds/flock';
import { BirdPicture } from '../../vendor/ruhrside/birds/look';
import { KINDS, STARTLE, Startle, isBush, placesIn, toLeaves, type BirdSort, type Threat } from './rules';

/** Cars of the traffic farther than this from the player frighten nobody one would see. */
const TRAFFIC = 35;
const LOOK = { player: 0.1, traffic: 0.4 };

interface Options {
  scene: THREE.Object3D;
  /** The leaves within so many metres of a point. */
  leaves(x: number, z: number, reach: number): Iterable<KeepOut>;
  /** The player now; null while he is in the air or in a boat. */
  me(): Threat | null;
  /** Moving cars near a point. */
  cars(x: number, z: number, reach: number): readonly { x: number; y: number; z: number; speed: number }[];
  /** Metres to the first wall that way, slightly upwards; null = none within `most`. */
  wall(from: { x: number; y: number; z: number }, heading: number, most: number): number | null;
  /** Height of the ground there near this height, null = none, or water. */
  ground(x: number, y: number, z: number): number | null;
  /** The highest roof over a point, null = none. */
  roof(x: number, y: number, z: number): number | null;
  /** Birds sleep in the dark. */
  dark(): boolean;
  /** Fetches the sound ahead; false = ask again later. */
  prepare(): boolean;
  sound(id: string, gain: number, rate: number): void;
}

export class StartledBirds {
  private rules = new Startle();
  private view: BirdPicture;
  private flying: { sort: BirdSort; flock: Flock }[] = [];
  private comes: Comes[] = [];
  private wait = { player: 0, traffic: 0 };
  private flocks = 0;
  private prepared = false;
  private around: Around;

  constructor(private o: Options) {
    this.view = new BirdPicture(o.scene, STARTLE.most);
    this.around = {
      free: (p, heading) => this.o.wall(p, heading + Math.PI, 26) ?? 26, // 0 = +z there, -z here
      stand: (x, z, y) => {
        for (const k of this.o.leaves(x, z, 0.3)) if (isBush(k) && toLeaves(k, x, z) < 0.2) return null;
        return this.o.ground(x, y, z);
      },
    };
  }

  private get count(): number {
    return this.flying.reduce((n, f) => n + f.flock.birds.length, 0);
  }

  private draw(): void {
    this.view.draw(this.flying.flatMap((f) => f.flock.birds));
  }

  update(dt: number): void {
    this.rules.step(dt);
    if (this.flying.length) {
      const me = this.o.me();
      for (const { sort, flock } of this.flying) if (flock.update(dt, this.comes) && me) this.hear(sort, flock.birds.length, flock, me);
      this.flying = this.flying.filter(({ flock }) => !flock.gone && !(me && Math.hypot(flock.x - me.x, flock.z - me.z) > STARTLE.far));
      this.draw();
    }
    this.wait.player -= dt;
    this.wait.traffic -= dt;
    if (this.wait.player > 0) return;
    this.wait.player = LOOK.player;
    this.prepared ||= this.o.prepare();
    const me = this.o.me();
    this.comes = me ? [me, ...(this.flying.length ? this.o.cars(me.x, me.z, TRAFFIC).map((c) => ({ x: c.x, y: c.y, z: c.z, speed: Math.abs(c.speed), car: true })) : [])] : [];
    if (!me || this.o.dark()) return;
    if (this.look(me, me) || this.wait.traffic > 0) return;
    this.wait.traffic = LOOK.traffic;
    for (const c of this.o.cars(me.x, me.z, TRAFFIC)) if (this.look({ x: c.x, y: c.y, z: c.z, speed: Math.abs(c.speed), car: true }, me)) return;
  }

  private look(t: Threat, me: Threat): boolean {
    const flock = this.rules.frightens(t, [...this.o.leaves(t.x, t.z, STARTLE.car)]);
    if (!flock) return false;
    const { bush, sort } = flock;
    flock.count = Math.min(flock.count, STARTLE.most - this.count);
    this.flocks++;
    if (flock.count <= 0) return true;
    const y = bush.shape === 'cylinder' ? bush.foot : bush.y0;
    // over the roofs within the circle they fly
    let top = bush.y1 + 4;
    for (let i = 0; i < 12; i++) {
      const r = i % 2 ? 9 : 17;
      top = Math.max(top, this.o.roof(bush.x + Math.sin(i * 0.5236) * r, y, bush.z + Math.cos(i * 0.5236) * r) ?? top);
    }
    this.flying.push({ sort, flock: new Flock(KINDS[sort], bush.x, y, bush.z, top, placesIn(flock), t, this.around) });
    this.draw();
    this.hear(sort, flock.count, bush, me);
    return true;
  }

  private hear(sort: BirdSort, count: number, at: { x: number; z: number }, me: Threat): void {
    const near = Math.max(0, 1 - Math.hypot(at.x - me.x, at.z - me.z) / (TRAFFIC + 5));
    // small wings beat faster than the recorded pigeons', and are not as loud
    this.o.sound('pigeons_take_off', near * (sort === 'pigeon' ? 0.9 : 0.3 + 0.03 * count), sort === 'pigeon' ? 1 : sort === 'blackbird' ? 1.25 : 1.5);
  }

  /** `flying`: all that are there; `sitting`: those of them on the ground. */
  state(): { flocks: number; flying: number; sitting: number; mode: string | null; sort: string | null; at: { x: number; y: number; z: number } | null } {
    const f = this.flying[0];
    const b = f?.flock.birds.find((k) => !k.hidden);
    return { flocks: this.flocks, flying: this.count, sitting: this.flying.reduce((n, k) => n + k.flock.birds.filter((o) => o.state === 'sit').length, 0), mode: f?.flock.mode ?? null, sort: f?.sort ?? null, at: b ? { x: b.x, y: b.y, z: b.z } : null };
  }
}
