// What comes into the world goes to the graphics card before it is seen, a limited number of bytes in each picture of
// the game (switch `uploadQueue`). Without it, the first picture that draws a new tile sends all of it, and stands still.
//
// `send` takes objects that are still hidden and answers when all of them are on the card: whoever asked shows them
// then, in one go. three.js has no call that uploads a shape by itself, so a stand-in is drawn with none of its points:
// the buffers go up, nothing is drawn, and it is one shader however many shapes there are.
import * as THREE from 'three';
import { allowance, buffersOf, fitting, picturesOf } from '../../vendor/ruhrside/uploads/queue';

interface Item {
  bytes: number;
  /** Goes ahead of all that does not press. */
  first?: boolean;
  /** A shape with the buffers of its copies, a picture, or room that somebody uses himself. */
  shape?: THREE.Mesh;
  picture?: THREE.Texture;
  done?: () => void;
}

/** Bytes a picture takes on the card, its smaller sizes too. */
export function weight(t: THREE.Texture): number {
  const packed = (t.mipmaps ?? []) as { data?: ArrayBufferView | null }[];
  const levels = packed.reduce((n, l) => n + (l.data?.byteLength ?? 0), 0);
  if (levels) return levels;
  const i = t.image as { width?: number; height?: number; depth?: number; data?: ArrayBufferView | null };
  const plain = i.data?.byteLength ?? (i.width ?? 0) * (i.height ?? 0) * (i.depth ?? 1) * 4;
  return t.generateMipmaps ? (plain * 4) / 3 : plain;
}

export class Uploads {
  /** Off while the progress bar is up: everything goes at once. */
  live = false;
  readonly stats = { bytes: 0, largest: 0, pictures: 0, waiting: 0 };
  private queue: Item[] = [];
  private known = new WeakSet<object>();
  private asked = new Set<THREE.Texture>();
  private at = 0;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera();
  private standIns: THREE.Mesh[] = [];
  private nothing = new THREE.BufferGeometry();
  private plain = new THREE.MeshBasicMaterial();

  /** `target`: a picture of one point, so that the screen is left alone. */
  constructor(private renderer: THREE.WebGLRenderer, private target: THREE.WebGLRenderTarget) {
    this.scene.matrixWorldAutoUpdate = false;
  }

  /** Everything below these onto the card, `first` ahead of what waits already. They stay as they are, hidden or not. */
  send(roots: readonly (THREE.Object3D | null | undefined)[], first = false): Promise<void> {
    const items: Item[] = [];
    const shapes = new Set<THREE.BufferGeometry>();
    const seen = new Set<unknown>();
    for (const root of roots) {
      root?.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return;
        for (const picture of picturesOf(m, this.renderer.properties, seen)) {
          if ((picture.image as { complete?: boolean }).complete === false || this.asked.has(picture)) continue;
          this.asked.add(picture);
          items.push({ bytes: weight(picture), picture });
        }
        if (shapes.has(m.geometry) && !(m as THREE.InstancedMesh).isInstancedMesh) return;
        shapes.add(m.geometry);
        let bytes = 0;
        for (const b of buffersOf(m, this.known)) {
          bytes += b.array.byteLength;
          this.known.add(b);
        }
        if (bytes) items.push({ bytes, shape: m });
      });
    }
    return this.enter(items, first);
  }

  /** Waits for a picture with room for so many bytes that the caller uploads himself, at once. Ahead of the shapes: ground to drive on waits for it. */
  readonly room = (bytes: number): Promise<void> => (this.live ? this.enter([{ bytes }], true) : Promise.resolve());

  private enter(items: Item[], first: boolean): Promise<void> {
    if (!items.length) return Promise.resolve();
    if (!this.live) {
      this.go(items);
      return Promise.resolve();
    }
    return new Promise((done) => {
      items[items.length - 1]!.done = done;
      const from = first ? this.queue.findIndex((i) => !i.first) : -1;
      if (first) for (const i of items) i.first = true;
      this.queue.splice(from < 0 ? this.queue.length : from, 0, ...items);
      this.stats.waiting = this.queue.length;
    });
  }

  /** Once per picture. `calm`: the player stands still, a longer picture is not felt. */
  update(calm: boolean): void {
    const now = performance.now();
    const ms = now - this.at;
    this.at = now;
    if (!this.queue.length) return;
    const batch = this.queue.splice(0, fitting(this.queue, allowance(ms, calm)));
    this.stats.waiting = this.queue.length;
    const bytes = batch.reduce((n, i) => n + i.bytes, 0);
    this.stats.bytes += bytes;
    this.stats.largest = Math.max(this.stats.largest, bytes);
    this.stats.pictures++;
    this.go(batch);
  }

  private go(items: readonly Item[]): void {
    for (const { picture } of items) {
      if (!picture) continue;
      this.asked.delete(picture);
      try {
        this.renderer.initTexture(picture);
      } catch (e) {
        console.warn('uploads: a picture did not go to the graphics card', e);
      }
    }
    this.shapes(items.flatMap((i) => i.shape ?? []));
    for (const i of items) i.done?.();
  }

  private shapes(meshes: readonly THREE.Mesh[]): void {
    if (!meshes.length) return;
    const r = this.renderer;
    // the buffers of the copies go along as if they were the shape's own: so a stand-in needs no shader for copies
    const lent = new Map<THREE.BufferGeometry, string[]>();
    const ranges = new Map<THREE.BufferGeometry, { start: number; count: number }>();
    for (const m of meshes) {
      const g = m.geometry;
      if (!ranges.has(g)) ranges.set(g, { ...g.drawRange });
      const names = lent.get(g) ?? [];
      lent.set(g, names);
      const { instanceMatrix, instanceColor } = m as Partial<THREE.InstancedMesh>;
      for (const a of [instanceMatrix, instanceColor]) {
        if (!a) continue;
        names.push(`copies${names.length}`);
        g.setAttribute(names[names.length - 1]!, a);
      }
      g.setDrawRange(0, 0);
    }
    [...ranges.keys()].forEach((g, i) => {
      const s = (this.standIns[i] ??= this.standIn());
      s.geometry = g;
      s.visible = true;
    });
    const before = r.getRenderTarget();
    try {
      r.setRenderTarget(this.target);
      r.render(this.scene, this.camera);
    } catch (e) {
      console.warn('uploads: shapes did not go to the graphics card', e); // they go when they are drawn
    } finally {
      r.setRenderTarget(before);
      for (const s of this.standIns) {
        s.visible = false;
        s.geometry = this.nothing; // holds on to nothing
      }
      for (const [g, { start, count }] of ranges) g.setDrawRange(start, count);
      for (const [g, names] of lent) for (const n of names) g.deleteAttribute(n);
    }
  }

  private standIn(): THREE.Mesh {
    const s = new THREE.Mesh(this.nothing, this.plain);
    s.frustumCulled = false;
    s.matrixAutoUpdate = false;
    this.scene.add(s);
    return s;
  }
}
