// Photo mode, stage one: draws the current view as a still picture with everything the engine has, in seconds
// instead of milliseconds, and leaves the game as it was. How and what for: docs/dev/photo-mode.md.
import type * as THREE from 'three';
import type { Events } from '../core/events';
import type { Look, Still } from '../world/look';
import { OVERLAP, piecesOf, planOf, type PhotoOptions, type PhotoPlan } from './plan';

export type { PhotoOptions, PhotoPlan } from './plan';

/** What the world shows while a photo is taken, in the units of `DETAIL` in main.ts (1 = the highest quality of the game). */
export const PHOTO_DETAIL = { houses: 700, trees: 3.5, cars: 160, grass: 1.4, grassReach: 60, landmarks: 3, people: 5 } as const;
/** Metres to which moving vehicles are drawn in full. */
export const PHOTO_VEHICLES = 140;
/** Pictures of the whole view for glow and mirror images. */
const WHOLE_FRAMES = 12;
/** Pictures in a row with the same content before the view counts as complete. */
const QUIET = 12;

export interface PhotoHost {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  look: Look;
  events: Events;
  /** One picture with the game standing still: lays out and draws the view. */
  arrange(): void;
  /** Full detail on, or back to the quality in use. */
  detail(on: boolean): void;
  /** Everything that follows the camera stops, or goes on. */
  hold(on: boolean): void;
  /** True while tiles of the world are still on their way. */
  loading(): boolean;
}

export interface PhotoReport {
  width: number;
  height: number;
  frames: number;
  pieces: number;
  /** Seconds: until the view was complete, for drawing, for all. */
  waited: number;
  drawn: number;
  seconds: number;
  /** False = the time in `patience` ran out while things were still coming in. */
  complete: boolean;
  /** Triangles in the last picture while it was laid out, shadows included. */
  triangles: number;
  /** Shader programs, geometries and textures before and after: the same again, or something was left behind. */
  before: PhotoCount;
  after: PhotoCount;
}
export interface PhotoCount {
  programs: number;
  geometries: number;
  textures: number;
}
export interface Photo extends PhotoReport {
  /** The picture, PNG. */
  blob: Blob;
  /** The same as text for a test that runs outside the page. */
  dataUrl(): Promise<string>;
}

export interface PhotoMode {
  /** True while a photo is taken: the game's own pictures stand still. */
  readonly busy: boolean;
  take(o?: PhotoOptions): Promise<Photo>;
}

/** Lets the page breathe; not requestAnimationFrame, which stands still in a hidden page. */
const breathe = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Rows from below, as the graphics chip hands them out, to rows from above; cut to `w` × `h` from the upper left.
 * `left`, `top`: over so many pixels it comes in gradually, where it lies over the piece before it.
 */
export function upright(from: Uint8Array, fullW: number, fullH: number, w: number, h: number, left = 0, top = 0): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const start = (fullH - 1 - y) * fullW * 4;
    out.set(from.subarray(start, start + w * 4), y * w * 4);
    const down = y < top ? (y + 0.5) / top : 1;
    for (let x = 0; x < w; x++) out[(y * w + x) * 4 + 3] = Math.round(255 * down * (x < left ? (x + 0.5) / left : 1));
  }
  return out;
}

/** Way, columns and rings that guide the player belong to the display, not to the town. Returns what shows them again. */
export function hideGuides(scene: THREE.Scene): () => void {
  const guides: { layers: THREE.Layers; mask: number }[] = [];
  scene.traverse(({ layers, userData }) => {
    if (userData.guide) guides.push({ layers, mask: layers.mask });
  });
  for (const g of guides) g.layers.mask = 0;
  return () => {
    for (const g of guides) g.layers.mask = g.mask;
  };
}

export function createPhoto(host: PhotoHost): PhotoMode {
  let busy = false;
  const { renderer, camera, events } = host;
  const count = (): PhotoCount => ({ programs: renderer.info.programs?.length ?? 0, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures });

  /** Draws until nothing changes any more and whoever dresses the view up is ready. */
  async function complete(patience: number, waits: readonly Promise<unknown>[]): Promise<{ complete: boolean; triangles: number }> {
    const until = performance.now() + patience * 1000;
    let dressed = waits.length === 0;
    void Promise.allSettled(waits).then(() => (dressed = true));
    let [same, last] = [0, ''];
    let triangles = 0;
    while (performance.now() < until) {
      host.arrange();
      const { render, memory } = renderer.info;
      triangles = render.triangles;
      const now = `${render.triangles}|${memory.geometries}|${memory.textures}`;
      same = now === last && dressed && !host.loading() ? same + 1 : 0;
      last = now;
      if (same >= QUIET) return { complete: true, triangles };
      await breathe(30);
    }
    return { complete: false, triangles };
  }

  async function draw(still: Still, plan: PhotoPlan): Promise<{ canvas: HTMLCanvasElement; pieces: number }> {
    let last = performance.now();
    const rest = async (): Promise<void> => {
      if (performance.now() - last < 100) return;
      await breathe();
      last = performance.now();
    };
    for (let i = 0; i < Math.min(WHOLE_FRAMES, plan.frames); i++) {
      still.whole(host.scene, i);
      await rest();
    }
    still.wholeDone();
    const canvas = document.createElement('canvas');
    canvas.width = plan.width;
    canvas.height = plan.height;
    const paper = canvas.getContext('2d')!;
    const sheet = document.createElement('canvas');
    const { w, h, list } = piecesOf(plan);
    for (const p of list) {
      for (let i = 0; i < plan.frames; i++) {
        still.piece(host.scene, p, w, h, i);
        await rest();
      }
      Object.assign(sheet, { width: p.w, height: p.h });
      sheet.getContext('2d')!.putImageData(new ImageData(upright(still.pixels(p, w, h), w, h, p.w, p.h, p.x && OVERLAP, p.y && OVERLAP), p.w, p.h), 0, 0);
      paper.drawImage(sheet, p.x, p.y);
      await breathe();
    }
    sheet.width = sheet.height = 0;
    return { canvas, pieces: list.length };
  }

  return {
    get busy() {
      return busy;
    },
    async take(options = {}) {
      if (busy) throw new Error('photo: one is being taken already');
      busy = true;
      const plan = planOf(options);
      const before = count();
      const t0 = performance.now();
      const aspect = camera.aspect;
      const waits: Promise<unknown>[] = [];
      let still: Still | null = null;
      let showGuides = (): void => {};
      let begun = false;
      try {
        camera.aspect = plan.width / plan.height;
        camera.updateProjectionMatrix();
        still = host.look.still(plan, camera);
        host.detail(true);
        showGuides = hideGuides(host.scene);
        begun = true;
        events.emit('photo.begin', { plan, wait: (p) => void waits.push(p) });
        const laid = await complete(plan.patience, waits);
        host.hold(true);
        const t1 = performance.now();
        const { canvas, pieces } = await draw(still, plan);
        const t2 = performance.now();
        const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('photo: no picture came out'))), 'image/png'));
        canvas.width = canvas.height = 0; // lets go of its memory at once
        put();
        return {
          width: plan.width, height: plan.height, frames: plan.frames, pieces, ...laid,
          waited: (t1 - t0) / 1000, drawn: (t2 - t1) / 1000, seconds: (performance.now() - t0) / 1000, before, after: count(), blob,
          dataUrl: () => new Promise((ok, no) => {
            const r = new FileReader();
            r.onload = () => ok(r.result as string);
            r.onerror = () => no(r.error);
            r.readAsDataURL(blob);
          }),
        };
      } finally {
        put();
      }

      /** Everything back to how it was; does nothing the second time. */
      function put(): void {
        if (!busy) return;
        still?.end();
        showGuides();
        host.hold(false);
        host.detail(false);
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        if (begun) events.emit('photo.end', {});
        busy = false;
        host.arrange();
      }
    },
  };
}
