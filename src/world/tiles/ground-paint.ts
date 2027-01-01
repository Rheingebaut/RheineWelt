// Ground laid over a tile's aerial picture and class map while the worker unpacks them: an open yard in one calm tone instead
// of the shadows and patches of the day the picture was taken. The outlines are those of the tile's own map data, what to lay
// where is content of the region (content/ground/paint.json). Picture, class map and grass colours all come from the painted ones.
import { SURFACE_CLASSES, type SurfaceClass } from '../surfaces';

export interface GroundPaint {
  /** Id of an area in the tile's data.json, or an outline [x, z, ...] of its own. */
  area?: string;
  ring?: number[];
  /** Only where the class map says so already: a yard whose edge towards the lawn is right. */
  on?: SurfaceClass;
  class: SurfaceClass;
  /** Linear 0..1. */
  colour: [number, number, number];
}
type Canvas2D = OffscreenCanvasRenderingContext2D;
interface Area {
  id: string;
  rings: number[][];
}

const TILE = 500;
/** Slow light and dark patches, as a share, so that a yard is not one flat tone. */
const UNEVEN = 0.09;

const hash = (x: number, y: number): number => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** 0..1, even steps between the points of a grid of whole numbers. */
export function patches(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = (x - i) ** 2 * (3 - 2 * (x - i));
  const v = (y - j) ** 2 * (3 - 2 * (y - j));
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const srgb = (v: number): number => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

/** The tile's corner from its name, "column_row". */
const cornerOf = (id: string): [number, number] => id.split('_').map((v) => Number(v) * TILE) as [number, number];

function outline(area: Area, [x0, z0]: [number, number], perMetre: number): Path2D {
  const p = new Path2D();
  for (const r of area.rings) {
    for (let k = 0; k + 1 < r.length; k += 2) p[k ? 'lineTo' : 'moveTo']((r[k]! - x0) * perMetre, (r[k + 1]! - z0) * perMetre);
    p.closePath();
  }
  return p;
}

/** The border of a tile may cut an area into pieces of the same name. */
const ringsOf = (p: GroundPaint, areas: readonly Area[]): number[][] => (p.ring ? [p.ring] : areas.filter((a) => a.id === p.area).flatMap((a) => a.rings));

/** Lines through a pixel by which its covered share is measured. */
const LINES = 32;
/** A canvas draws corners at quarters of a row; kept, so that the yards have the outline they had when a canvas laid them. */
const quarter = (v: number): number => Math.round(v * 4) / 4;

/** Calls `hit` for every pixel of an n × n tile that the rings cover by half or more (even-odd); no canvas, so that the join tool gets the same. */
export function covered(rings: readonly number[][], [x0, z0]: readonly [number, number], n: number, hit: (k: number) => void): void {
  const s = n / TILE;
  const cuts: number[][] = Array.from({ length: n * LINES }, () => []);
  for (const r of rings) {
    for (let k = 0; k + 1 < r.length; k += 2) {
      const q = (k + 2) % r.length;
      const [ax, ay, bx, by] = [(r[k]! - x0) * s, quarter((r[k + 1]! - z0) * s), (r[q]! - x0) * s, quarter((r[q + 1]! - z0) * s)];
      const [lo, hi] = ay < by ? [ay, by] : [by, ay];
      for (let l = Math.max(0, Math.ceil(lo * LINES - 0.5)); l < Math.min(n * LINES, hi * LINES - 0.5); l++) cuts[l]!.push(ax + ((bx - ax) * ((l + 0.5) / LINES - ay)) / (by - ay));
    }
  }
  const share = new Float64Array(n);
  for (let y = 0; y < n; y++) {
    share.fill(0);
    for (let l = y * LINES; l < (y + 1) * LINES; l++) {
      const cut = cuts[l]!.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cut.length; c += 2) {
        const [from, to] = [Math.max(0, cut[c]!), Math.min(n, cut[c + 1]!)];
        for (let x = Math.floor(from); x < to; x++) share[x]! += Math.min(to, x + 1) - Math.max(from, x);
      }
    }
    for (let x = 0; x < n; x++) if (share[x]! >= LINES / 2 - 1e-3) hit(y * n + x);
  }
}

/** One area into a class map of `step` numbers a pixel (four: a picture, whose fourth is left). */
function layClass(map: Uint8Array | Uint8ClampedArray, step: 1 | 4, n: number, p: GroundPaint, rings: readonly number[][], at: [number, number]): void {
  const value = SURFACE_CLASSES.indexOf(p.class);
  const building = SURFACE_CLASSES.indexOf('building');
  const water = SURFACE_CLASSES.indexOf('water');
  covered(rings, at, n, (k) => {
    const o = k * step;
    if (map[o] !== building && map[o] !== water) map.fill(value, o, o + Math.min(step, 3));
  });
}

/** What of the region's ground the plan of a tile goes by, to tell whether a baked one was made with the same; the colours are laid when the picture is unpacked. */
export const paintSum = (paint: readonly GroundPaint[]): string => JSON.stringify(paint.map((p) => [p.ring ?? p.area, p.on ?? '', p.class]));

/** What `layGround` does to the class map, for a map of one number a pixel. */
export function layClasses(paint: readonly GroundPaint[], tile: string, areas: readonly Area[], classes: Uint8Array): void {
  for (const p of paint) if (!p.on) layClass(classes, 1, Math.sqrt(classes.length), p, ringsOf(p, areas), cornerOf(tile));
}

/** Both pictures upright (first row north). `room` gives an empty canvas of that size. */
export function layGround(paint: GroundPaint[], tile: string, areas: Area[], photo: Canvas2D, classes: Canvas2D | null, room: (n: number) => Canvas2D): void {
  const at = cornerOf(tile);
  for (const p of paint) {
    const area: Area = { id: p.area ?? '', rings: ringsOf(p, areas) };
    if (!area.rings.length) continue;
    const n = photo.canvas.width;
    const only = p.on && classes ? classes.getImageData(0, 0, classes.canvas.width, classes.canvas.width).data : null;
    const side = classes?.canvas.width ?? 0;
    const ask = p.on ? SURFACE_CLASSES.indexOf(p.on) : 0;
    // only the part of the picture the area reaches
    const along = (axis: 0 | 1): [number, number] => {
      const v = area.rings.flatMap((r) => r.filter((_, k) => k % 2 === axis)).map((w) => ((w - at[axis]) * n) / TILE);
      return [Math.max(0, Math.floor(v.reduce((a, b) => Math.min(a, b))) - 1), Math.min(n, Math.ceil(v.reduce((a, b) => Math.max(a, b))) + 1)];
    };
    const [[i0, i1], [j0, j1]] = [along(0), along(1)];
    if (i0 >= i1 || j0 >= j1) continue;
    const mask = room(n);
    mask.fill(outline(area, at, n / TILE), 'evenodd');
    const cover = mask.getImageData(i0, j0, i1 - i0, j1 - j0).data;
    const pixels = photo.getImageData(i0, j0, i1 - i0, j1 - j0);
    const d = pixels.data;
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        const o = ((j - j0) * (i1 - i0) + i - i0) * 4;
        const a = cover[o + 3]! / 255;
        if (!a || (only && only[(Math.floor((j * side) / n) * side + Math.floor((i * side) / n)) * 4] !== ask)) continue;
        const x = at[0] + (i * TILE) / n;
        const z = at[1] + (j * TILE) / n;
        const k = 1 + UNEVEN * (patches(x / 7, z / 7) + 0.6 * patches(x / 1.7, z / 1.7) - 0.8) * 2;
        for (let c = 0; c < 3; c++) d[o + c] = d[o + c]! * (1 - a) + srgb(p.colour[c]! * k) * a;
      }
    }
    photo.putImageData(pixels, i0, j0);
    if (!classes || p.on) continue;
    const m = classes.canvas.width;
    const map = classes.getImageData(0, 0, m, m);
    layClass(map.data, 4, m, p, area.rings, at);
    classes.putImageData(map, 0, 0);
  }
}
