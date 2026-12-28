// People who cross the hall and the passage of the main station: a handful of the town's figures, each on a round of its own
// (content/main-station/station.json). They stand still while somebody is in their way.
import * as THREE from 'three';
import type { Figure } from '../../people/figure';
import type { FigureLibrary } from '../../people/library';
import { worldOf } from '../underground/plan';
import { DATA, PASSAGE, type Walk } from './plan';

/** Metres before and behind him over which a corner is walked round. */
const ROUND = 0.8;
/** So near and ahead of him somebody makes him stop. */
const STOPS = 1.3;

/** The place on a closed way, so many metres from its beginning. */
export function along(line: Walk['line'], at: number): [number, number] {
  const long = line.map(([t, u], i) => Math.hypot(line[(i + 1) % line.length]![0] - t, line[(i + 1) % line.length]![1] - u));
  const all = long.reduce((a, b) => a + b, 0) || 1;
  let left = ((at % all) + all) % all;
  for (const [i, l] of long.entries()) {
    if (left <= l && l > 0) {
      const [a, b] = [line[i]!, line[(i + 1) % line.length]!];
      return [a[0] + ((b[0] - a[0]) * left) / l, a[1] + ((b[1] - a[1]) * left) / l];
    }
    left -= l;
  }
  return [line[0]![0], line[0]![1]];
}
/** The same with round corners. */
export function rounded(line: Walk['line'], at: number): [number, number] {
  const [a, b, c] = [along(line, at - ROUND), along(line, at), along(line, at + ROUND)];
  return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
}

export class Walkers {
  private list: { walk: Walk; figure: Figure; at: number; speed: number }[] = [];

  constructor(private scene: THREE.Object3D, private figures: FigureLibrary) {}

  /** They come and go with the player; `eye` = whoever may stand in their way. */
  update(here: boolean, eye: { x: number; y: number; z: number }, dt: number): void {
    if (!here) return this.leave();
    if (!this.list.length) DATA.walkers.forEach((walk, i) => {
      const figure = this.figures.make(walk.look, { variant: i });
      if (!figure) return;
      figure.reach = 90;
      this.scene.add(figure.root);
      this.list.push({ walk, figure, at: i * 37, speed: walk.speed });
    });
    for (const w of this.list) {
      const [p, q] = [rounded(w.walk.line, w.at), rounded(w.walk.line, w.at + 0.3)].map(([t, u]) => worldOf(PASSAGE, t, u)) as [{ x: number; z: number }, { x: number; z: number }];
      const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const [dx, dz] = [(q.x - p.x) / l, (q.z - p.z) / l];
      const ahead = (o: { x: number; z: number }): boolean => {
        const [x, z] = [o.x - p.x, o.z - p.z];
        const f = x * dx + z * dz;
        return f > 0 && f < STOPS && Math.abs(x * dz - z * dx) < 0.6;
      };
      const stops = (Math.abs(eye.y - PASSAGE.floor - 1.6) < 1.5 && ahead(eye)) || this.list.some((o) => o !== w && ahead(o.figure.root.position));
      w.speed += ((stops ? 0 : w.walk.speed) - w.speed) * Math.min(1, dt * 5);
      if (w.speed < 0.05) w.speed = 0;
      w.at += w.speed * dt;
      const { root } = w.figure;
      root.position.set(p.x, PASSAGE.floor, p.z);
      root.rotation.y = Math.atan2(-dx, -dz);
      w.figure.move(w.speed);
      w.figure.update(dt);
    }
  }

  get count(): number {
    return this.list.length;
  }

  private leave(): void {
    for (const { figure } of this.list) {
      figure.root.removeFromParent();
      this.figures.remove(figure);
    }
    this.list = [];
  }
}
