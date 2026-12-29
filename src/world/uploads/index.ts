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
  /** A shape with the buffers of its copies; otherwise what `write` does, or nothing but room that somebody uses himself. */
  shape?: THREE.Mesh;
  write?: () => void;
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

/** A picture that weighs more goes in strips of about this many bytes. */
const STRIP = 1.5e6;

export class Uploads {
  /** Off while the progress bar is up: everything goes at once. */
  live = false;
  readonly stats = { bytes: 0, largest: 0, pictures: 0, waiting: 0 };
  private queue: Item[] = [];
  private known = new WeakSet<object>();
  private asked = new Set<THREE.Texture>();
  /** Large pictures on their way in strips. */
  private cutting = new Set<Promise<void>>();
  private strip = new THREE.Vector2();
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
    const cut: Promise<void>[] = [];
    const shapes = new Set<THREE.BufferGeometry>();
    const seen = new Set<unknown>();
    for (const root of roots) {
      root?.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return;
        for (const picture of picturesOf(m, this.renderer.properties, seen)) {
          if ((picture.image as { complete?: boolean }).complete === false || this.asked.has(picture)) continue;
          this.asked.add(picture);
          if (this.live && this.divides(picture)) {
            const p = this.cut(picture, first).finally(() => this.cutting.delete(p));
            this.cutting.add(p);
            cut.push(p);
          }
          else items.push({ bytes: weight(picture), write: () => this.whole(picture) });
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
    // what somebody asked for before may still wait: the answer comes behind it
    if (this.queue.length) items.push({ bytes: 0 });
    const all = this.enter(items, first);
    const pending = first ? cut : [...this.cutting];
    return pending.length ? Promise.all([all, ...pending]).then(() => undefined) : all;
  }

  /** Shapes below this are thrown away: those that wait still do not go up. */
  forget(root: THREE.Object3D): void {
    if (!this.queue.length) return;
    const gone = new Set<THREE.Object3D>();
    root.traverse((o) => void gone.add(o));
    for (const i of this.queue) {
      if (!i.shape || !gone.has(i.shape)) continue;
      i.shape = undefined;
      i.bytes = 0;
    }
  }

  /** Can it go in strips, and is it large enough to need that? */
  private divides(t: THREE.Texture): boolean {
    const i = t.image as unknown;
    const drawable = (typeof ImageBitmap !== 'undefined' && i instanceof ImageBitmap) || (typeof HTMLImageElement !== 'undefined' && i instanceof HTMLImageElement) || (typeof HTMLCanvasElement !== 'undefined' && i instanceof HTMLCanvasElement);
    const { width, height } = i as { width: number; height: number };
    return drawable && !t.mipmaps?.length && t.format === THREE.RGBAFormat && t.type === THREE.UnsignedByteType && width * height * 4 > 2 * STRIP && Math.max(width, height) <= this.renderer.capabilities.maxTextureSize;
  }

  /** A large picture: its room on the card first, then strip after strip, the smaller sizes with the last. */
  private async cut(t: THREE.Texture, first: boolean): Promise<void> {
    const i = t.image as ImageBitmap;
    const { width, height } = i;
    const rows = Math.max(1, Math.floor(STRIP / (width * 4)));
    // a bitmap is not turned on its way to the card, so it is turned here
    const turned = t.flipY && !(i instanceof ImageBitmap);
    const strips: { y: number; bitmap: ImageBitmap }[] = [];
    let gone = false;
    const lost = (): void => void (gone = true);
    t.addEventListener('dispose', lost);
    try {
      for (let y = 0; y < height; y += rows) {
        const n = Math.min(rows, height - y);
        strips.push({ y, bitmap: await createImageBitmap(i, 0, turned ? height - y - n : y, width, n, { imageOrientation: turned ? 'flipY' : 'none', premultiplyAlpha: !(i instanceof ImageBitmap) && t.premultiplyAlpha ? 'premultiply' : 'none', colorSpaceConversion: 'none' }) });
      }
      const there = (this.renderer.properties.get(t) as { __version?: number }).__version === t.version;
      if (gone || there) return; // somebody drew it meanwhile
      await this.enter(strips.map(({ y, bitmap }, k): Item => ({
        bytes: width * bitmap.height * 4 * (k === strips.length - 1 && t.generateMipmaps ? 4 / 3 : 1),
        write: () => {
          if (gone) return;
          if (k === 0) {
            t.source.dataReady = false; // only its room
            this.renderer.initTexture(t);
            t.source.dataReady = true;
          }
          const own = t.mipmapsAutoUpdate;
          t.mipmapsAutoUpdate = own && k === strips.length - 1;
          this.renderer.copyTextureToTexture(new THREE.Texture(bitmap), t, null, this.strip.set(0, y));
          t.mipmapsAutoUpdate = own;
        },
      })), first);
    } catch (e) {
      console.warn('uploads: a picture did not go in strips', e); // it goes whole when it is drawn
    } finally {
      t.removeEventListener('dispose', lost);
      this.asked.delete(t);
      for (const s of strips) s.bitmap.close();
    }
  }

  private whole(t: THREE.Texture): void {
    this.asked.delete(t);
    this.renderer.initTexture(t);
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
    if (!this.queue.length) return;
    const batch = this.queue.splice(0, fitting(this.queue, allowance(calm)));
    this.stats.waiting = this.queue.length;
    const bytes = batch.reduce((n, i) => n + i.bytes, 0);
    this.stats.bytes += bytes;
    this.stats.largest = Math.max(this.stats.largest, bytes);
    this.stats.pictures++;
    this.go(batch);
  }

  private go(items: readonly Item[]): void {
    for (const { write } of items) {
      try {
        write?.();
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
