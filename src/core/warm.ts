// The list of what a part draws only later. When loading ends the game builds the shader of everything that hangs in the
// scene, seen or hidden; a part does nothing for that. What is not in the scene by then (made when a tile, a model or an
// event comes) is named here, or its shader is built while playing and the picture stops. docs/dev/warm-up.md
import type { Object3D } from 'three';

type Things = Object3D | readonly Object3D[] | null | undefined | void;
interface Entry {
  owner: string;
  make: () => Things | Promise<Things>;
}
const entries: Entry[] = [];

/**
 * Names what comes later. `make` runs once when loading ends and gives examples: any mesh with the real material and the
 * real kind of shape (they are not drawn themselves and need not be complete), or a promise of them. A part that draws with
 * a camera or scene of its own draws once in there instead and gives nothing.
 */
export const warmLater = (owner: string, make: Entry['make']): void => void entries.push({ owner, make });

/** Asks every part, all at once. Who fails or takes longer than `limit` milliseconds is left out and named. */
export async function warmExamples(limit: number): Promise<{ things: Object3D[]; missing: string[] }> {
  const things: Object3D[] = [];
  const missing: string[] = [];
  await Promise.all(entries.splice(0).map(async ({ owner, make }) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const late = new Promise<'late'>((r) => (timer = setTimeout(() => r('late'), limit)));
      const made = await Promise.race([make(), late]);
      if (made === 'late') missing.push(`${owner} (not there in time)`);
      else if (made) things.push(...(Array.isArray(made) ? (made as Object3D[]) : [made as Object3D]));
    } catch (err) {
      missing.push(`${owner} (${err instanceof Error ? err.message : String(err)})`);
    } finally {
      clearTimeout(timer);
    }
  }));
  return { things, missing };
}
