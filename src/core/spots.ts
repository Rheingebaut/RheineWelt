// The few places of the map a question is about: says quickly and without garbage that a point is at none of them.

const CELL = 16;
const key = (i: number, j: number): number => i * 1000003 + j;

export class Spots {
  private cells = new Set<number>();

  /** The rectangle around these points, `more` metres larger on every side. */
  add(points: readonly { x: number; z: number }[], more: number): this {
    const [xs, zs] = [points.map((p) => p.x), points.map((p) => p.z)];
    for (let i = Math.floor((Math.min(...xs) - more) / CELL); i <= Math.floor((Math.max(...xs) + more) / CELL); i++) for (let j = Math.floor((Math.min(...zs) - more) / CELL); j <= Math.floor((Math.max(...zs) + more) / CELL); j++) this.cells.add(key(i, j));
    return this;
  }

  /** May this point lie in one of them? False = certainly not. */
  near(x: number, z: number): boolean {
    return this.cells.has(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  }
}
