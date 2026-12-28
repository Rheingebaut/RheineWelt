// The class picture of a tile, tidied (ground-plan.ts), as a picture for the ground's shader: red = class, green = direction of
// the stones, blue = distance to the border of laid ground. For a page or a worker.
import type { Slab } from './drives/plan';
import { layDrives, planGround, type GroundPlan } from './ground-plan';
import type { Reasons } from './ground-reason';

/** See `laidIn`. */
export type LaidAt = ((x: number, z: number) => number | null) & {
  /** Whether something grows there. */
  grown?: (x: number, z: number) => boolean;
  /** Whether it is paved or tarred. */
  hard?: (x: number, z: number) => boolean;
};

/** With `tidy` put in order, otherwise only with the drives in it. */
export function groundPlan(classes: Uint8Array, n: number, metres: number, slabs: readonly Slab[], tidy: boolean, reasons: Reasons | null = null): Pick<GroundPlan, 'classes'> & Partial<GroundPlan> {
  return tidy ? planGround(classes, n, metres, slabs, reasons) : { classes: layDrives(classes, n, metres, slabs) };
}

export function painted(p: ReturnType<typeof groundPlan>, n: number): ImageData {
  const out = new ImageData(n, n);
  for (let k = 0, o = 0; k < p.classes.length; k++, o += 4) {
    out.data[o] = (p.drawn ?? p.classes)[k]!;
    out.data[o + 1] = p.angle?.[k] ?? 0;
    out.data[o + 2] = p.distance?.[k] ?? 0;
    out.data[o + 3] = 255;
  }
  return out;
}

/** Direction of the stones, 0 … 255, where the ground of a tile is paved, else null. */
export function laidIn(p: Partial<GroundPlan>, x0: number, z0: number, size: number): LaidAt | undefined {
  const { angle } = p;
  const classes = p.drawn ?? p.classes;
  if (!classes || !angle) return undefined;
  const n = Math.sqrt(classes.length);
  const cell = (x: number, z: number): number => {
    const [i, j] = [Math.floor(((x - x0) / size) * n), Math.floor(((z - z0) / size) * n)];
    return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i;
  };
  const laid: LaidAt = (x, z) => {
    const k = cell(x, z);
    return classes[k] === 2 ? angle[k]! : null;
  };
  laid.grown = (x, z) => {
    const c = classes[cell(x, z)] ?? 0;
    return c > 2 && c < 8;
  };
  laid.hard = (x, z) => {
    const c = classes[cell(x, z)];
    return c === 1 || c === 2;
  };
  return laid;
}

/** For the world that is loaded as a whole. `asked`: the classes for whoever asks what the ground is. */
export function tidyPicture(source: CanvasImageSource, metres: number, slabs: readonly Slab[], tidy: boolean, reasons: Reasons | null = null): { picture: HTMLCanvasElement; asked: HTMLCanvasElement; plan: ReturnType<typeof groundPlan> } {
  const n = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false; // the grey value is the class
  g.drawImage(source, 0, 0, n, n);
  const { data } = g.getImageData(0, 0, n, n);
  const plan = groundPlan(Uint8Array.from({ length: n * n }, (_, k) => data[k * 4]!), n, metres / n, slabs, tidy, reasons);
  g.putImageData(painted(plan, n), 0, 0);
  if (!plan.drawn) return { picture: canvas, asked: canvas, plan };
  const asked = document.createElement('canvas');
  asked.width = asked.height = n;
  asked.getContext('2d')!.putImageData(painted({ classes: plan.classes }, n), 0, 0);
  return { picture: canvas, asked, plan };
}
