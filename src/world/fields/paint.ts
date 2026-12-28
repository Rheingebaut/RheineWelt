// Paints the fields into the aerial photo of a tile, in the workers that unpack it: colour of the crop, passes of the
// machines, wheel tracks, the strip where they turned, the grass at the edge. So the graphics card gets it as one
// picture with all its smaller sizes, near and far, and a frame costs no more than before.
import { FIELD_LOOK, meanOf } from './look';
import { KINDS, MARGIN, TRACKS, across, hash, type Field } from './data';

type Context = OffscreenCanvasRenderingContext2D;

/** What the ground's shader makes of a sunlit colour of the photo (`photoDelight` in surfaces.ts). */
const PHOTO_GAIN = 0.74;
/** So much of the photo stays to be seen: damp hollows and old tracks that are really there. */
const PHOTO_LEFT = 0.08;
/** How much of its light and dark the field takes over: of what is wider than about 6 m, and of what is finer. */
const SHAPE = 0.8;
const FINE = 0.3;
/** Metres one pass of a machine covers, and the strip at the edge where it turned. */
const PASS = 3;
const HEADLAND = TRACKS.middle + TRACKS.half;
const GRASS = [0.1, 0.135, 0.05] as const;

const css = (c: readonly number[], k = 1): string =>
  `rgb(${c.map((v) => {
    const l = Math.min(1, (v * k) / PHOTO_GAIN);
    return Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055));
  }).join()})`;

let clouds: OffscreenCanvas | null = null;

/** Soft light and dark patches that repeat without a seam, black and white with their own opacity. */
function cloudy(): OffscreenCanvas {
  if (clouds) return clouds;
  const n = 128;
  clouds = new OffscreenCanvas(n, n);
  const g = clouds.getContext('2d')!;
  const picture = g.createImageData(n, n);
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let v = 0;
      for (const [cells, share] of [[5, 0.5], [11, 0.3], [23, 0.2]] as const) {
        const [fx, fy] = [(x / n) * cells, (y / n) * cells];
        const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
        const [tx, ty] = [smooth(fx - ix), smooth(fy - iy)];
        const at = (i: number, j: number): number => hash((i % cells) + cells * 100, j % cells);
        v += share * ((at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty);
      }
      const o = (y * n + x) * 4;
      const light = v > 0.5 ? 255 : 0;
      picture.data.set([light, light, light, Math.min(255, Math.abs(v - 0.5) * 340)], o);
    }
  }
  g.putImageData(picture, 0, 0);
  return clouds;
}

/** About how wide a field is: a narrow plot has no strip where the machines turned. */
function widthOf(f: Field): number {
  const r = f.rings[0]!;
  let [area, round] = [0, 0];
  for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) {
    area += (r[k]! - f.x0) * (r[i + 1]! - f.z0) - (r[i]! - f.x0) * (r[k + 1]! - f.z0);
    round += Math.hypot(r[i]! - r[k]!, r[i + 1]! - r[k + 1]!);
  }
  return Math.abs(area) / round;
}

function outline(g: Context, f: Field): void {
  g.beginPath();
  for (const r of f.rings) {
    g.moveTo(r[0]!, r[1]!);
    for (let i = 2; i < r.length; i += 2) g.lineTo(r[i]!, r[i + 1]!);
    g.closePath();
  }
}

const toLinear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const FROM = 2048;
const fromLinear = Uint8Array.from({ length: FROM + 1 }, (_, i) => {
  const l = i / FROM;
  return Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055));
});

const canvasOf = (n: number): Context => new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })!;
let sheets: { layer: Context; light: Context; soft: Context } | null = null;
const small = { n: 84, g: null as Context | null };

/** The fields over `target`, whose picture is the tile with the SOUTH in its first row. The same in every size of the picture. */
export function paintFields(target: Context, fields: readonly Field[], x0: number, z0: number, size: number): void {
  const n = target.canvas.width;
  const k = n / size;
  if (sheets?.layer.canvas.width !== n) sheets = { layer: canvasOf(n), light: canvasOf(n), soft: canvasOf(n) };
  const { layer, light, soft } = sheets;
  for (const g of [layer, light]) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, n, n);
    g.lineJoin = 'round';
  }
  for (const f of fields) {
    for (const g of [layer, light]) {
      g.save();
      g.setTransform(k, 0, 0, -k, -x0 * k, (z0 + size) * k);
      outline(g, f);
    }
    light.fillStyle = css([f.light, f.light, f.light], PHOTO_GAIN);
    light.fill('evenodd');
    layer.clip('evenodd');
    paintOne(layer, f, x0, z0, size);
    for (const g of [layer, light]) g.restore();
  }
  layer.globalCompositeOperation = 'source-atop';
  layer.setTransform(1, 0, 0, 1, 0, 0);
  const pattern = layer.createPattern(cloudy(), 'repeat')!;
  const wide = n / 4 / 128; // a quarter of a tile, so that it goes on in the next one
  pattern.setTransform(new DOMMatrix([wide, 0, 0, wide, 0, 0]));
  layer.fillStyle = pattern;
  layer.globalAlpha = 0.14;
  layer.fillRect(0, 0, n, n);
  layer.globalAlpha = 1;
  layer.globalCompositeOperation = 'source-over';
  // the photo without its own rows and tracks: hollows, knolls, wet places
  small.g ??= canvasOf(small.n);
  for (const g of [small.g, soft]) g.imageSmoothingQuality = 'high';
  small.g.drawImage(target.canvas, 0, 0, small.n, small.n);
  soft.drawImage(small.g.canvas, 0, 0, n, n);
  const step = 128;
  for (let y = 0; y < n; y += step) {
    const h = Math.min(step, n - y);
    const out = target.getImageData(0, y, n, h);
    const o = out.data;
    const [c, m, w] = [layer, light, soft].map((g) => g.getImageData(0, y, n, h).data) as [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
    const lum = (d: Uint8ClampedArray, i: number): number => 0.2126 * toLinear[d[i]!]! + 0.7152 * toLinear[d[i + 1]!]! + 0.0722 * toLinear[d[i + 2]!]!;
    for (let i = 0; i < o.length; i += 4) {
      const a = c[i + 3]!;
      if (!a) continue;
      const [here, round, whole] = [lum(o, i), lum(w, i) + 1e-3, toLinear[m[i]!]!];
      const f = Math.min(1.55, Math.max(0.6, 1 + (whole > 0 ? SHAPE * (round / whole - 1) : 0) + FINE * (here / round - 1)));
      const s = (a / 255) * (1 - PHOTO_LEFT);
      for (let j = i; j < i + 3; j++) o[j] = o[j]! * (1 - s) + s * fromLinear[Math.min(FROM, Math.round(toLinear[c[j]!]! * f * FROM))]!;
    }
    target.putImageData(out, 0, y);
  }
}

function paintOne(g: Context, f: Field, x0: number, z0: number, size: number): void {
  const look = FIELD_LOOK[KINDS[f.kind]!];
  const mean = meanOf(f);
  g.fillStyle = css(mean);
  g.fillRect(x0 - 1, z0 - 1, size + 2, size + 2);
  // the part of the field in this tile, along and across its rows
  const box = [Math.max(f.x0, x0) - 1, Math.max(f.z0, z0) - 1, Math.min(f.x1, x0 + size) + 1, Math.min(f.z1, z0 + size) + 1] as const;
  let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const x of [box[0], box[2]]) {
    for (const z of [box[1], box[3]]) {
      const [u, v] = [x * f.ux + z * f.uz, across(f, x, z)];
      [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
    }
  }
  const line = (v: number): void => {
    g.moveTo(u0 * f.ux - v * f.uz, u0 * f.uz + v * f.ux);
    g.lineTo(u1 * f.ux - v * f.uz, u1 * f.uz + v * f.ux);
  };
  const lines = (style: string, wide: number, every: number, at: number, which: (n: number) => boolean = () => true): void => {
    g.beginPath();
    for (let i = Math.floor((v0 - at) / every); i <= Math.ceil((v1 - at) / every); i++) if (which(i)) line(i * every + at);
    g.strokeStyle = style;
    g.lineWidth = wide;
    g.stroke();
  };
  // no two passes turned out quite the same
  const own = Math.floor(f.seed * 1e6);
  const uneven = 0.25 + ((f.seed * 3.7) % 1);
  for (const [k, tone] of [[0, -0.09], [1, 0.08], [2, -0.04]] as const) lines(css(mean, 1 + tone * uneven), PASS, PASS, PASS / 2, (i) => Math.floor(hash(i, own) * 5) === k);
  const kind = KINDS[f.kind]!;
  const track = css([0, 1, 2].map((i) => mean[i]! * 0.1 + look.soil[i]! * 0.55));
  const wide = Math.max(TRACKS.wide, 0.7); // a little wider than they are, or nothing of them is left from the air
  if (kind === 'stubble') lines(css(look.leaf), 0.9, 6, 3); // straw the combine left
  if (look.tracks) {
    for (const side of [-1, 1]) lines(track, wide, TRACKS.period, TRACKS.middle + side * TRACKS.half);
  }
  // where the machines turned: another pass right round the field, over all that ended there
  const round = (style: string, depth: number): void => {
    outline(g, f);
    g.strokeStyle = style;
    g.lineWidth = depth * 2;
    g.stroke();
  };
  if (kind !== 'ridges' && widthOf(f) > 3.5 * HEADLAND) {
    const turned = css(mean, 0.96);
    const half = wide / 2;
    if (look.tracks) {
      round(track, HEADLAND + half);
      round(turned, HEADLAND - half);
      round(track, HEADLAND - 2 * TRACKS.half + half);
      round(turned, HEADLAND - 2 * TRACKS.half - half);
    } else round(turned, HEADLAND / 2);
  }
  round(css(GRASS), MARGIN);
}
