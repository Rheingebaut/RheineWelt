// What a mesh weighs on its way to the graphics card, which pictures its materials still lack there, and how much of a
// queue goes in one picture of the game. Used by src/world/uploads.
import type * as THREE from 'three';

/** Bytes per picture of the game at 60 a second. */
export const PER_PICTURE = 2e6;
/** So many times as much while nobody would notice. */
export const RUSH = 8;
/** A picture at 60 a second, ms; a slower one takes more, up to so many times. */
const PICTURE = 17;
const SLOWEST = 3;

/** What may go in a picture that comes `ms` after the last one. */
export const allowance = (ms: number, rush = false): number => PER_PICTURE * (rush ? RUSH : 1) * Math.min(SLOWEST, Math.max(1, ms / PICTURE));

type Buffered = THREE.BufferAttribute | THREE.InterleavedBufferAttribute | THREE.GLBufferAttribute | null | undefined;

/** The arrays a mesh needs on the card, each once; `known` are there already. */
export function* buffersOf(o: THREE.Mesh, known?: { has(b: object): boolean }): Generator<{ array: ArrayBufferView }> {
  const seen = new Set<object>();
  const copies = o as Partial<THREE.InstancedMesh>;
  const all: Buffered[] = [o.geometry.index, ...Object.values(o.geometry.attributes), copies.instanceMatrix, copies.instanceColor];
  for (const a of all) {
    const b = (a && 'data' in a ? a.data : a) as { array?: ArrayBufferView } | null | undefined;
    if (!b?.array || seen.has(b) || known?.has(b)) continue;
    seen.add(b);
    yield b as { array: ArrayBufferView };
  }
}

/** Pictures of a mesh's materials, also those a patched shader brought along, that the card has not got yet. */
export function* picturesOf(o: THREE.Mesh, properties: THREE.WebGLRenderer['properties'], seen: Set<unknown>): Generator<THREE.Texture> {
  for (const m of [o.material, o.customDepthMaterial].flat()) {
    if (!m || seen.has(m)) continue;
    seen.add(m);
    const { uniforms } = properties.get(m) as { uniforms?: Record<string, THREE.IUniform | undefined> };
    for (const v of [...Object.values(m), ...Object.values(uniforms ?? {}).map((u) => u?.value as unknown)]) {
      const t = v as THREE.Texture | null | undefined;
      if (!t?.isTexture || seen.has(t)) continue;
      seen.add(t);
      if ((t as { isRenderTargetTexture?: boolean }).isRenderTargetTexture || !t.version || !t.image) continue;
      if ((properties.get(t) as { __version?: number }).__version !== t.version) yield t;
    }
  }
}

/** How many from the front go in one picture: as many as fit, and always one, or a large one would wait for ever. */
export function fitting(queue: readonly { bytes: number }[], room: number): number {
  let [n, sum] = [0, 0];
  while (n < queue.length && (n === 0 || sum + queue[n]!.bytes <= room)) sum += queue[n++]!.bytes;
  return n;
}
