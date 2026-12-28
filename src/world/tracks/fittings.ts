// What of the tracks is only made when somebody comes near (clips, shape of the bed, loose stones): square by square,
// in slices, with the material the tile already has, and let go again behind the viewer.
import type * as THREE from 'three';
import { breathe } from '../tiles/pace';
import type { Near, Surface } from './mesh';

interface Square {
  tile: string;
  near: Near;
  parent: THREE.Object3D;
  build: (surfaces: readonly Surface[], name: string) => THREE.Mesh | null;
  mesh: THREE.Mesh | null;
  /** Made, or being made. */
  asked: boolean;
}

/** How far each is seen, by how far streets are (`DETAIL` in src/main.ts): none on "low", single stones only on "high". */
const reach = (range: number, tier: 1 | 2): number => (range < 100 ? 0 : range < 200 ? (tier === 1 ? 32 : 0) : tier === 1 ? 70 : 25);
/** Metres: made so long before it is seen, let go so far behind. */
const AHEAD = 12;
const BEHIND = 40;

export class Fittings {
  private squares: Square[] = [];
  private busy = false;

  add(tile: string, near: readonly Near[], parent: THREE.Object3D, build: Square['build']): void {
    for (const n of near) this.squares.push({ tile, near: n, parent, build, mesh: null, asked: false });
  }

  /** Whoever holds `parent` frees the meshes. */
  forget(tile: string): void {
    this.squares = this.squares.filter((s) => s.tile !== tile);
  }

  update(eye: THREE.Vector3, range: number): void {
    let [next, best] = [null as Square | null, Infinity];
    for (const s of this.squares) {
      const { x0, x1, z0, z1, tier } = s.near;
      const d = Math.hypot(Math.max(x0 - eye.x, 0, eye.x - x1), Math.max(z0 - eye.z, 0, eye.z - z1));
      const far = reach(range, tier);
      if (s.mesh) {
        s.mesh.visible = d < far;
        if (d > far + BEHIND) {
          s.mesh.removeFromParent();
          s.mesh.geometry.dispose(); // the material is the tile's and stays
          s.mesh = null;
          s.asked = false;
        }
      } else if (!s.asked && far > 0 && d < far + AHEAD && d < best) [next, best] = [s, d];
    }
    if (next && !this.busy) void this.make(next);
  }

  private async make(s: Square): Promise<void> {
    this.busy = s.asked = true;
    try {
      const steps = s.near.make();
      let step = steps.next();
      for (; !step.done; step = steps.next()) await breathe();
      await breathe();
      if (!this.squares.includes(s)) return; // the tile has gone meanwhile
      s.mesh = s.build(step.value, `track fittings ${s.tile}`);
      if (!s.mesh) return;
      s.mesh.visible = false;
      s.parent.add(s.mesh);
    } finally {
      this.busy = false;
    }
  }

  stats(): { squares: number; made: number; shown: number; triangles: number; busy: boolean } {
    const made = this.squares.filter((s) => s.mesh);
    const shown = made.filter((s) => s.mesh!.visible);
    return { squares: this.squares.length, made: made.length, shown: shown.length, triangles: shown.reduce((n, s) => n + s.mesh!.geometry.index!.count / 3, 0), busy: this.busy };
  }
}
