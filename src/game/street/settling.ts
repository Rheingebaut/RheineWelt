// The garage, the dealers and the workshop look for free ground beside their roads (index.ts, `road`). That question
// needs walls and floors in the physics, and where they are missing they are made at once, a whole tile in one picture
// (`secure` in src/world/tiles/stream.ts). So a place waits until the world has brought its ground by itself.
interface XZ {
  x: number;
  z: number;
}

/** Metres from the point on the road within which the search touches the ground: 42 to the farthest try, 30 round each. */
export const SEARCH = 75;
/** Seconds until a place that found no road or no room asks again. */
const AGAIN = 2;

/** Is all the ground there on which a place at this point of a road may come to stand? */
export const groundRound = (isSolid: (x: number, z: number) => boolean, p: XZ): boolean =>
  [-SEARCH, SEARCH].every((dx) => [-SEARCH, SEARCH].every((dz) => isSolid(p.x + dx, p.z + dz)));

/** A point off the carriageway for somebody on foot, on the side of the road that `away` does not lie on. */
export function offRoad(road: XZ & { heading: number; width?: number }, away: XZ): XZ {
  const [rx, rz] = [Math.cos(road.heading), -Math.sin(road.heading)]; // to the right of the road's direction
  const side = (away.x - road.x) * rx + (away.z - road.z) * rz < 0 ? 1 : -1;
  const out = (road.width ?? 6) / 2 + 3.5; // the kerb may lie a good metre outside the mapped width
  return { x: road.x + rx * out * side, z: road.z + rz * out * side };
}

interface Place {
  id: string;
  /** Its point on the road; null = not known yet. */
  at: () => XZ | null;
  /** Looks for the free ground and moves the place there; false = none found. */
  search: () => boolean;
  wait: number;
}

export class Settling {
  private open: Place[] = [];

  constructor(private isSolid: (x: number, z: number) => boolean) {}

  /** Settles it now if its ground is there, else as soon as it is. */
  add(id: string, at: Place['at'], search: Place['search']): void {
    const p: Place = { id, at, search, wait: 0 };
    if (!this.look(p)) this.open.push(p);
  }

  /** Returns how many places have found their ground in this step. */
  update(dt: number): number {
    const before = this.open.length;
    this.open = this.open.filter((p) => (p.wait -= dt) > 0 || !this.look(p));
    return before - this.open.length;
  }

  /** For somebody who is taken there this moment: searches without waiting for the ground. True if it has been settled by this. */
  now(id: string): boolean {
    const p = this.open.find((o) => o.id === id);
    if (!p?.search()) return false;
    this.open = this.open.filter((o) => o !== p);
    return true;
  }

  private look(p: Place): boolean {
    const at = p.at();
    if (at && !groundRound(this.isSolid, at)) return false; // cheap: asked in every step
    if (at && p.search()) return true;
    p.wait = AGAIN;
    return false;
  }
}
