// The class picture of a tile, tidied (ground-plan.ts), as a picture for the ground's shader: red = class, green = direction of
// the stones, blue = distance to the border of laid ground. For a page or a worker.
import { planGround, type GroundPlan } from './ground-plan';

export function painted(p: GroundPlan, n: number): ImageData {
  const out = new ImageData(n, n);
  for (let k = 0, o = 0; k < p.classes.length; k++, o += 4) {
    out.data[o] = p.classes[k]!;
    out.data[o + 1] = p.angle[k]!;
    out.data[o + 2] = p.distance[k]!;
    out.data[o + 3] = 255;
  }
  return out;
}

/** For the world that is loaded as a whole. */
export function tidyPicture(source: CanvasImageSource, metres: number): HTMLCanvasElement {
  const n = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(source, 0, 0, n, n);
  const { data } = g.getImageData(0, 0, n, n);
  g.putImageData(painted(planGround(Uint8Array.from({ length: n * n }, (_, k) => data[k * 4]!), n, metres / n), n), 0, 0);
  return canvas;
}
