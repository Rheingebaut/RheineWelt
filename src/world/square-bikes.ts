// The bicycles at the bars on the castle square and at the racks along the bank, for whoever wants to take one. The riverside draws them in one mesh with
// everything else on the square and offers no list of them, but it can clear a place (`keepOff`): a taken one is a place
// as small as a hand in which nothing stands any more. Those along the bank
// the riverside lists and takes itself (`bikesHere`, `takeBike`).
import { compassToHeading } from '../core/coords';
import type { Riverside } from './riverside';
import { things } from './riverside/square';

const ID = 'square-bike:';
/** Metres round its middle; its bar stands 0.24 m beside that. */
const SPOT = 0.1;

type Square = Pick<Riverside, 'keepOff' | 'bikesHere' | 'takeBike'> & { courts: readonly { near: readonly unknown[]; area: { inside(x: number, z: number): boolean; heightAt(x: number, z: number): number | null } }[] };

export class SquareBikes {
  private taken = new Set<string>();
  private all = things.filter((t) => t[0] === 'bicycle').map(([, x, z, to]) => ({ id: `${ID}${x},${z}`, x, z, heading: compassToHeading(to ?? 0) }));

  constructor(private square: Square) {}

  /** Those that are drawn now and not taken. */
  *here(): Generator<{ id: string; x: number; y: number; z: number; heading: number }> {
    yield* this.square.bikesHere();
    for (const { near, area } of this.square.courts) {
      if (!near.length) continue;
      for (const b of this.all) {
        if (this.taken.has(b.id) || !area.inside(b.x, b.z)) continue;
        const y = area.heightAt(b.x, b.z);
        if (y !== null) yield { ...b, y };
      }
    }
  }

  take(id: string): boolean {
    if (!this.all.some((b) => b.id === id)) return this.square.takeBike(id);
    this.taken.add(id);
    const rings = this.all.filter((b) => this.taken.has(b.id)).map(({ x, z }) => [x - SPOT, z - SPOT, x + SPOT, z - SPOT, x + SPOT, z + SPOT, x - SPOT, z + SPOT]);
    this.square.keepOff('taken bicycles', rings, { things: true });
    return true;
  }
}
