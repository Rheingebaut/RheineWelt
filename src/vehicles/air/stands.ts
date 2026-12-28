// Helicopters and planes that stand ready in the city, for anybody to take. As with the boats (src/water/moorings.ts):
// one stands there whenever the player comes near; whoever takes it leaves it where he likes, and the empty stand gets
// another one once he is far away.
import { isOn } from '../../core/switches';
import type { Harbour } from '../../water/moorings';
import list from '@region/content/air/stands.json';

export interface Stand {
  id: string;
  kind: string;
  name: string;
  x: number;
  z: number;
  /** Compass degrees of the nose. */
  nose: number;
}
export const STANDS: readonly Stand[] = (list as Stand[]).filter((s) => s.kind !== 'jet' || isOn('jet'));

/** Metres at which a machine comes into the world and leaves it again. */
const COMES = 330;
const GOES = 450;

export class Stands {
  private wait = 0;
  /** Those whose machine was taken: no other one while the player is about. */
  private empty = new Set<string>();
  private ready = new Set<string>();

  /** `mark` begins the ids of what stands there: they are saved with the game. */
  constructor(private yard: Harbour, private places: readonly Stand[] = STANDS, private mark = 'luft-') {}

  update(me: { x: number; z: number }, dt: number): void {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.5;
    for (const s of this.places) {
      const id = `${this.mark}${s.id}`;
      const d = Math.hypot(s.x - me.x, s.z - me.z);
      const here = this.yard.has(id);
      if (d > GOES) {
        if (this.ready.delete(id) && here) this.yard.remove(id);
        if (!this.yard.has(id)) this.empty.delete(id);
      } else if (d < COMES && !here && !this.empty.has(id) && this.yard.ready(s.x, s.z)) {
        this.yard.add(s.kind, { x: s.x, z: s.z, heading: (-s.nose * Math.PI) / 180 }, id);
        this.ready.add(id);
        this.empty.add(id);
      }
    }
  }
}

/** For the maps. */
export const standMarks = (): { id: string; kind: 'air'; name: string; x: number; z: number }[] => STANDS.map(({ id, name, x, z }) => ({ id: `luft-${id}`, kind: 'air', name, x, z }));
