// The mirrors of the driver's seat: found on every model, and looking back (src/player/inside/mirrors.ts).
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/core/switches', async (all) => ({ ...(await all<object>()), isOn: (s: string) => ['insideViews', 'carInteriors', 'carRims', 'carGlass', 'airModels'].includes(s) }));
const { Models } = await import('../../src/core/models');
const { Inside, hasSeat } = await import('../../src/player/inside');
const { findMirrors, spareMirrors } = await import('../../src/player/inside/mirrors');
const { MIRRORS, Optics } = await import('../../src/vendor/ruhrside/mirrors/optics');
const { forMirror, inMirrors, notInMirrors, setMirrorView } = await import('../../src/world/mirror-view');
const { KINDS, STREET_KINDS } = await import('../../src/vehicles/kinds');
const { dressVehicle } = await import('../../src/vehicles/paint');
const { refit } = await import('../../src/vehicles/file-cabins');

/** The file without its pictures, which node cannot open. */
async function read(path: string): Promise<GLTF> {
  const b = readFileSync(`public/models/${path}`);
  const n = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + n).toString('utf8'), (k, v: unknown) => (/Texture$/.test(k) || ['textures', 'images', 'extensionsRequired'].includes(k) ? undefined : v)) as object;
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.from(b.subarray(0, 20));
  const rest = b.subarray(20 + n);
  head.writeUInt32LE(20 + text.length + rest.length, 8);
  head.writeUInt32LE(text.length, 12);
  const all = Uint8Array.from(Buffer.concat([head, text, rest]));
  return refit(path, dressVehicle(path, await new GLTFLoader().parseAsync(all.buffer, '')));
}

const files = new Map<string, Promise<GLTF>>();
const models = new Models();
Object.assign(models, {
  manifest: JSON.parse(readFileSync('public/models/manifest.json', 'utf8')) as object,
  file: (path: string) => files.get(path) ?? files.set(path, read(path)).get(path)!,
});

const seats = [...KINDS.values(), ...STREET_KINDS.values()].filter((k) => k.group !== 'air' && hasSeat(k));

/** The models that end at the door: they get spare ones. */
const NO_OUTER = ['sport', 'car_saloon_a', 'amphibian'];

describe('the mirrors of the driver', () => {
  it.each(seats.map((k) => [k.id, k] as const))('%s: glass where the model has it, and it shows what lies behind', async (id, kind) => {
    const view = kind.view(models);
    const inside = new Inside(true);
    inside.open(view, kind);
    await Promise.all(files.values());
    await new Promise((done) => setTimeout(done, 0));
    const place = inside.open(view, kind)!;
    const panes = findMirrors(view.body, place.eye);
    const has = (slot: string): boolean => panes.some((p) => p.glass.slot === slot);
    const missing = (['inner', 'left', 'right'] as const).filter((slot) => !has(slot) && !(slot === 'inner' && inside.blind(kind)));
    expect(missing.filter((m) => m !== 'inner'), 'outer mirrors the model lacks').toEqual(NO_OUTER.includes(id) ? ['left', 'right'] : []);
    panes.push(...findMirrors(spareMirrors(place, missing, kind.profile.frame?.half.x ?? 0.85), place.eye));
    expect(panes.map((p) => p.glass.slot).sort()).toEqual(['inner', 'left', 'right'].filter((slot) => slot !== 'inner' || !inside.blind(kind) || has('inner')));
    const cam = new THREE.PerspectiveCamera();
    for (const { glass, shape } of panes) {
      expect([...shape.getAttribute('position').array].every(Number.isFinite)).toBe(true);
      const optics = new Optics(glass);
      expect(optics.aim(place.eye, new THREE.Matrix4(), cam, 900)).toBe(true);
      // the lane beside the car 25 m behind (the car's own, for the inner one) is in the picture; what stands ahead is not
      const beside = glass.slot === 'inner' ? [0] : [1.5, 2, 2.5, 3].map((d) => glass.at.x + Math.sign(glass.at.x) * d);
      const off = beside.map((x) => new THREE.Vector3(x, glass.at.y - (glass.slot === 'inner' ? 0.3 : 0.6), 25).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix)).map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)));
      expect(Math.min(...off), `${glass.slot}: ${off.map((v) => v.toFixed(2))}`).toBeLessThan(0.88);
      expect(new THREE.Vector3(glass.at.x, 1, -25).applyMatrix4(cam.matrixWorldInverse).z).toBeGreaterThan(0);
    }
    inside.close();
  });

  it('a mirror swaps no sides: the car behind on the left is on the left of the inner glass', () => {
    const o = new Optics({ slot: 'inner', at: new THREE.Vector3(0, 1.3, -0.5), n: new THREE.Vector3(0, 0, 1), r: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, 1, 0), half: [0.1, 0.03] });
    const cam = new THREE.PerspectiveCamera();
    o.aim(new THREE.Vector3(0, 1.3, 0.2), new THREE.Matrix4(), cam, 900);
    const p = new THREE.Vector3(-1, 1.3, 20).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
    expect(-p.x).toBeLessThan(0); // the glass turns x round (glass.ts: at.x = -at.x)
  });

  it('what is behind him counts as seen, what is beside or far is left out; off, nothing does', () => {
    setMirrorView({ x: 0, z: 0, dx: 0, dz: 1 });
    expect(inMirrors(3, 30, 1, 60)).toBe(true);
    expect(inMirrors(0, -30, 1, 60)).toBe(false);
    expect(inMirrors(40, 10, 1, 60)).toBe(false);
    expect(inMirrors(0, 90, 1, 60)).toBe(false);
    expect(inMirrors(NaN, 1, 1, 60)).toBe(false);
    setMirrorView(null);
    expect(inMirrors(3, 30, 1, 60)).toBe(false);
  });

  it('what is left out of a mirror shows again after it, and what was hidden before stays hidden', () => {
    const [weeds, off] = [new THREE.Group(), new THREE.Group()];
    off.visible = false;
    const end = notInMirrors(() => [weeds, off, null]);
    forMirror(true);
    expect([weeds.visible, off.visible]).toEqual([false, false]);
    forMirror(false);
    expect([weeds.visible, off.visible]).toEqual([true, false]);
    end();
    forMirror(true);
    expect(weeds.visible).toBe(true);
    forMirror(false);
  });

  it('one picture for all: the parts do not overlap', () => {
    expect(MIRRORS.left.size[0] + MIRRORS.right.size[0]).toBeLessThanOrEqual(384 - 4);
  });
});
