// What comes in goes to the graphics card in portions, and is told to be there only when all of it is.
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowance, buffersOf, fitting, PER_PICTURE, picturesOf } from '../../src/vendor/ruhrside/uploads/queue';
import { Uploads, weight } from '../../src/world/uploads';

/** A renderer that notes what is drawn and what is on the card. */
function fake() {
  const known = new WeakMap<object, { __version?: number }>();
  const get = (o: object): { __version?: number } => known.get(o) ?? (known.set(o, {}), known.get(o)!);
  const drawn: { names: string[]; count: number }[][] = [];
  const pictures: THREE.Texture[] = [];
  const renderer = {
    properties: { get },
    initTexture: (t: THREE.Texture) => (pictures.push(t), (get(t).__version = t.version)),
    getRenderTarget: () => null,
    setRenderTarget: () => undefined,
    render: (s: THREE.Scene) => void drawn.push((s.children as THREE.Mesh[]).filter((m) => m.visible).map((m) => ({ names: Object.keys(m.geometry.attributes), count: m.geometry.drawRange.count }))),
  };
  return { renderer: renderer as unknown as THREE.WebGLRenderer, drawn, pictures };
}
const mesh = (bytes: number, material: THREE.Material = new THREE.MeshBasicMaterial()): THREE.Mesh => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes / 4), 3));
  return new THREE.Mesh(g, material);
};
const queue = (live = true) => {
  const f = fake();
  const uploads = new Uploads(f.renderer, null as unknown as THREE.WebGLRenderTarget);
  uploads.live = live;
  return { ...f, uploads };
};
const told = (p: Promise<void>): { yes: boolean } => {
  const t = { yes: false };
  void p.then(() => (t.yes = true));
  return t;
};
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('the portion of one picture', () => {
  it('is larger while nobody would notice', () => {
    expect([allowance(), allowance(true)]).toEqual([PER_PICTURE, 8 * PER_PICTURE]);
  });

  it('takes from the front what fits, and one that is too large by itself', () => {
    const q = [5, 4, 3, 1].map((bytes) => ({ bytes }));
    expect(fitting(q, 9)).toBe(2);
    expect(fitting(q, 2)).toBe(1);
    expect(fitting(q, 100)).toBe(4);
    expect(fitting([], 9)).toBe(0);
  });
});

describe('what a mesh needs on the graphics card', () => {
  it('counts every buffer once, with index and copies, and none that is there', () => {
    const g = new THREE.BufferGeometry();
    const both = new THREE.InterleavedBuffer(new Float32Array(12), 6);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(both, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(both, 3, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(6), 1));
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), 2);
    const sum = (known?: WeakSet<object>): number => [...buffersOf(m, known)].reduce((n, b) => n + b.array.byteLength, 0);
    expect(sum()).toBe(48 + 12 + 128);
    expect(sum(new WeakSet([both]))).toBe(12 + 128);
  });

  it('finds pictures of the material that are not there yet, once', () => {
    const { renderer } = fake();
    const map = new THREE.DataTexture(new Uint8Array(16), 2, 2);
    map.needsUpdate = true;
    const material = new THREE.MeshStandardMaterial({ map, roughnessMap: map, normalMap: new THREE.Texture() });
    expect([...picturesOf(mesh(12, material), renderer.properties, new Set())]).toEqual([map]);
    renderer.initTexture(map);
    expect([...picturesOf(mesh(12, material), renderer.properties, new Set())]).toEqual([]);
  });

  it('weighs a picture with its smaller sizes', () => {
    const t = new THREE.Texture({ width: 30, height: 10 });
    expect(weight(t)).toBe(1600);
    t.generateMipmaps = false;
    expect(weight(t)).toBe(1200);
  });
});

describe('the queue', () => {
  it('sends everything at once behind the progress bar', async () => {
    const { uploads, drawn } = queue(false);
    const t = told(uploads.send([new THREE.Group().add(mesh(3e6), mesh(3e6))]));
    expect(drawn.map((d) => d.length)).toEqual([2]);
    await settle();
    expect(t.yes).toBe(true);
  });

  it('tells that a tile is there only when all of it is', async () => {
    const { uploads, drawn } = queue();
    const root = new THREE.Group().add(mesh(1.2e6), mesh(1.2e6), mesh(1.2e6));
    root.visible = false;
    const t = told(uploads.send([root, null]));
    for (const done of [false, false, true]) {
      uploads.update(false);
      await settle();
      expect(t.yes).toBe(done);
    }
    expect(drawn.map((d) => d.length)).toEqual([1, 1, 1]);
    expect(root.visible).toBe(false);
  });

  it('keeps to the limit in every picture', () => {
    const { uploads, drawn } = queue();
    void uploads.send(Array.from({ length: 8 }, () => mesh(0.9e6)));
    while (uploads.stats.waiting) uploads.update(false);
    expect(drawn.map((d) => d.length)).toEqual([2, 2, 2, 2]);
    expect(uploads.stats.largest).toBeLessThanOrEqual(PER_PICTURE);
  });

  it('draws none of the points, takes the copies along and leaves the shape as it was', () => {
    const { uploads, drawn } = queue(false);
    const m = new THREE.InstancedMesh(mesh(36).geometry, new THREE.MeshBasicMaterial(), 2);
    m.geometry.setDrawRange(1, 2);
    void uploads.send([m]);
    expect(drawn).toEqual([[{ names: ['position', 'copies0'], count: 0 }]]);
    expect(Object.keys(m.geometry.attributes)).toEqual(['position']);
    expect(m.geometry.drawRange).toEqual({ start: 1, count: 2 });
  });

  it('lets what is pressing go first', async () => {
    const { uploads, drawn } = queue();
    uploads.update(false);
    const late = told(uploads.send([mesh(3e6), mesh(3e6)]));
    const soon = told(uploads.send([mesh(3e6)], true));
    uploads.update(false);
    await settle();
    expect([soon.yes, late.yes, drawn.length]).toEqual([true, false, 1]);
  });

  it('sends nothing twice, and answers at once when all is there', async () => {
    const { uploads, drawn } = queue(false);
    const m = mesh(1200);
    await uploads.send([m]);
    uploads.live = true;
    await uploads.send([m]);
    expect(drawn).toHaveLength(1);
  });

  it('answers a second asker only when what the first one asked for is there', async () => {
    const { uploads } = queue();
    const m = mesh(3e6);
    void uploads.send([m, mesh(3e6)]);
    const t = told(uploads.send([m]));
    uploads.update(false);
    await settle();
    expect(t.yes).toBe(false);
    uploads.update(false);
    await settle();
    expect(t.yes).toBe(true);
  });

  it('does not send what was thrown away, and still answers', async () => {
    const { uploads, drawn } = queue();
    const root = new THREE.Group().add(mesh(3e6), mesh(3e6));
    const t = told(uploads.send([root]));
    uploads.forget(root);
    uploads.update(false);
    await settle();
    expect([drawn.length, t.yes]).toEqual([0, true]);
  });

  it('waits for room in a picture for what somebody uploads himself', async () => {
    const { uploads } = queue();
    uploads.update(false);
    const [a, b] = [told(uploads.room(1.5e6)), told(uploads.room(1.5e6))];
    uploads.update(false);
    await settle();
    expect([a.yes, b.yes]).toEqual([true, false]);
  });
});

describe('a large picture', () => {
  class Bitmap {
    constructor(readonly width: number, readonly height: number) {}
    close(): void {}
  }
  afterEach(() => void vi.unstubAllGlobals());

  const strips = () => {
    const q = queue();
    const written: { y: number; rows: number; last: boolean }[] = [];
    Object.assign(q.renderer, {
      capabilities: { maxTextureSize: 4096 },
      copyTextureToTexture: (from: THREE.Texture, to: THREE.Texture, _: null, at: THREE.Vector2) => void written.push({ y: at.y, rows: (from.image as Bitmap).height, last: to.mipmapsAutoUpdate }),
    });
    vi.stubGlobal('ImageBitmap', Bitmap);
    vi.stubGlobal('createImageBitmap', async (_: Bitmap, _x: number, _y: number, w: number, h: number) => new Bitmap(w, h));
    const map = new THREE.Texture(new Bitmap(1024, 1024) as unknown as ImageBitmap);
    map.needsUpdate = true;
    q.uploads.update(false);
    const t = told(q.uploads.send([mesh(1200, new THREE.MeshBasicMaterial({ map }))]));
    return { ...q, written, map, t };
  };

  it('goes in strips that cover it, its smaller sizes with the last', async () => {
    const { uploads, written, pictures, map, t } = strips();
    await settle();
    uploads.update(false);
    await settle();
    expect(t.yes).toBe(false);
    while (uploads.stats.waiting) uploads.update(false);
    await settle();
    expect(t.yes).toBe(true);
    expect(pictures).toEqual([map]);
    expect(written.map((w) => w.y)).toEqual([0, 366, 732]);
    expect(written.reduce((n, w) => n + w.rows, 0)).toBe(1024);
    expect(written.map((w) => w.last)).toEqual([false, false, true]);
    expect([map.mipmapsAutoUpdate, map.source.dataReady]).toEqual([true, true]);
  });

  it('is left alone once it was thrown away, and nobody waits for it', async () => {
    const { uploads, written, map, t } = strips();
    await settle();
    map.dispose();
    for (let i = 0; i < 6; i++) uploads.update(false);
    await settle();
    expect(written).toEqual([]);
    expect(t.yes).toBe(true);
  });
});
