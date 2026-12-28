// The order of things while a photo is taken, and that everything is put back, also when something breaks.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createEvents } from '../../../src/core/events';
import { createPhoto, type PhotoHost } from '../../../src/photo';

const log: string[] = [];
function host(broken = false): PhotoHost {
  const events = createEvents();
  events.on('photo.begin', () => log.push('begin'));
  events.on('photo.end', () => log.push('end'));
  return {
    renderer: { info: { programs: [1, 2, 3], memory: { geometries: 5, textures: 7 }, render: { triangles: 100 } } } as unknown as THREE.WebGLRenderer,
    camera: new THREE.PerspectiveCamera(60, 1.5), scene: new THREE.Scene(), events,
    look: { still: () => {
      log.push('still');
      return {
        whole: () => void log.push('whole'), wholeDone: () => void log.push('glow'),
        piece: () => { if (broken) throw new Error('lost the graphics chip'); log.push('piece'); },
        pixels: (_p: unknown, w: number, h: number) => (log.push('pixels'), new Uint8Array(w * h * 4)), end: () => void log.push('still end'),
      };
    } } as unknown as PhotoHost['look'],
    arrange: () => void log.push('arrange'), detail: (on) => void log.push(`detail ${on}`), hold: (on) => void log.push(`hold ${on}`), loading: () => false,
  };
}

beforeEach(() => {
  log.length = 0;
  vi.stubGlobal('ImageData', class { constructor(readonly data: unknown, readonly width: number, readonly height: number) {} });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({ putImageData: () => {}, drawImage: () => {} }), toBlob: (f: (b: Blob) => void) => f(new Blob(['x'])) }) });
});
afterEach(() => vi.unstubAllGlobals());
const steps = (): string[] => log.filter((s, i) => s !== log[i - 1]);

describe('taking a photo', () => {
  it('lays out, holds still, draws, and puts everything back', async () => {
    const h = host();
    const photo = createPhoto(h);
    const done = photo.take({ width: 200, height: 100, frames: 3 });
    expect(photo.busy).toBe(true);
    const p = await done;
    expect(photo.busy).toBe(false);
    expect(p).toMatchObject({ width: 200, height: 100, pieces: 1, complete: true, before: { programs: 3 }, after: { programs: 3 } });
    expect(steps()).toEqual(['still', 'detail true', 'begin', 'arrange', 'hold true', 'whole', 'glow', 'piece', 'pixels', 'still end', 'hold false', 'detail false', 'end', 'arrange']);
    expect(log.filter((s) => s === 'piece')).toHaveLength(3);
    expect(h.camera.aspect).toBe(1.5);
  });
  it('puts everything back when drawing fails, and can take the next one', async () => {
    const h = host(true);
    const photo = createPhoto(h);
    await expect(photo.take({ width: 200, height: 100, frames: 1 })).rejects.toThrow('lost the graphics chip');
    expect(steps().slice(-5)).toEqual(['still end', 'hold false', 'detail false', 'end', 'arrange']);
    expect(photo.busy).toBe(false);
    expect(h.camera.aspect).toBe(1.5);
  });
  it('leaves out what guides the player, and shows it again', async () => {
    const h = host();
    const guide = new THREE.Object3D();
    guide.userData.guide = true;
    guide.layers.set(3);
    const mask = guide.layers.mask;
    h.scene.add(new THREE.Group().add(guide));
    const seen: number[] = [];
    h.hold = () => void seen.push(guide.layers.mask);
    await createPhoto(h).take({ width: 64, height: 64, frames: 1 });
    expect(seen[0]).toBe(0);
    expect(guide.layers.mask).toBe(mask);
  });
  it('waits for whoever asks for it, but not for ever', async () => {
    const h = host();
    let ready = false;
    h.events.on('photo.begin', ({ wait }) => wait(new Promise<void>((r) => setTimeout(() => { ready = true; r(); }, 600))));
    expect((await createPhoto(h).take({ width: 64, height: 64, frames: 1 })).complete).toBe(true);
    expect(ready).toBe(true);
    const never = host();
    never.events.on('photo.begin', ({ wait }) => wait(new Promise(() => {})));
    expect((await createPhoto(never).take({ width: 64, height: 64, frames: 1, patience: 0.2 })).complete).toBe(false);
  });
  it('takes one at a time', async () => {
    const photo = createPhoto(host());
    const one = photo.take({ width: 64, height: 64, frames: 1 });
    await expect(photo.take()).rejects.toThrow('already');
    await one;
  });
});
