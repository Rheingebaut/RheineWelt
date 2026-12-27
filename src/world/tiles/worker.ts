// Pictures of a detailed tile, unpacked away from the main thread.
import { read, serve } from '../files';
import type { Manifest, TileData } from '../../core/types';
import type { Drive } from '../drives/plan';
import { drivesOfTile, slabsIn, type DrivesWorld } from '../drives/tile';
import { groundPlan, painted } from '../ground-picture';
import type { Reasons } from '../ground-reason';
import { CLASS_N, readClasses, readColours, type ReadPicture } from '../vegetation/ground-info';

export interface PictureRequest {
  ticket: number;
  /** Folder of the tile. */
  url: string;
  surface: boolean;
  /** Only the ground classes (for the whole world at the start). */
  classesOnly: boolean;
  /** The ground picture at half its width and height. */
  half?: boolean;
  /** Outlines of laid ground put straight (src/world/ground-plan.ts); `surface` then carries their distance and the direction of the stones too. */
  tidy?: boolean;
  /** With `tidy`: corner and streets of the tile, by which laid ground has to give its reason (src/world/ground-reason.ts). */
  reasons?: { x0: number; z0: number; streets: string | null };
  /** Drives of garages are laid into the ground (switch `garageDrives`). */
  drives?: { base: string; world: DrivesWorld; tile: Pick<Manifest['tiles'][number], 'id' | 'x0' | 'z0'> };
}

export interface PictureAnswer {
  drives?: Drive[];
  /** With the pictures: where the ground is paved and which way the stones lie (`laidIn`). */
  laid?: { classes: Uint8Array; angle: Uint8Array };
  ticket: number;
  error?: string;
  classes?: Uint8Array;
  colours?: Uint8Array;
  /** The ground picture in strips from its first row on: as a whole it takes the graphics card longer than a picture lasts. */
  photo?: ImageBitmap[];
  surface?: ImageBitmap;
}

const STRIPS = 8;
const plain = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } as const;

const canvas = new OffscreenCanvas(CLASS_N, CLASS_N);
const g = canvas.getContext('2d', { willReadFrequently: true })!;
const pixels: ReadPicture = (source, n) => {
  canvas.width = canvas.height = n;
  g.drawImage(source, 0, 0, n, n);
  return g.getImageData(0, 0, n, n).data;
};

const TILE = 500;
const blob = async (url: string): Promise<Blob> => (await read(url)).blob();

interface Plan {
  ground: ReturnType<typeof groundPlan>;
  drives: Drive[];
}
/** A tile is asked for twice, first its classes and then its pictures: the plan of the last few is kept. */
const plans = new Map<string, Promise<Plan>>();
const KEPT = 6;

async function reasonsOf({ x0, z0, streets }: NonNullable<PictureRequest['reasons']>, data: Promise<TileData>): Promise<Reasons> {
  const [d, file] = await Promise.all([data, streets ? read(streets).then((r) => r.arrayBuffer()) : null]);
  return { x0, z0, streets: file, areas: d.areas ?? [], buildings: d.buildings ?? [], roads: d.roads ?? [] };
}

function planOf(q: PictureRequest): Promise<Plan> {
  const there = plans.get(q.url);
  if (there) return there;
  const made = (async (): Promise<Plan> => {
    const data = q.drives || q.reasons ? read(`${q.url}/data.json`).then((r) => r.json() as Promise<TileData>) : null;
    const [file, reasons, drives] = await Promise.all([
      blob(`${q.url}/surface.png`),
      q.reasons ? reasonsOf(q.reasons, data!).catch((e: unknown) => (console.warn(`world: laid ground of ${q.url} not judged`, e), null)) : null,
      q.drives ? data!.then((d) => drivesOfTile(q.drives!.base, q.drives!.world, q.drives!.tile, d)).catch((e: unknown) => (console.warn(`world: no garage drives in ${q.url}`, e), [])) : [],
    ]);
    const upright = await createImageBitmap(file, plain);
    const classes = readClasses(pixels, upright);
    upright.close();
    const slabs = q.drives ? slabsIn(drives, q.drives.tile.x0, q.drives.tile.z0) : [];
    return { ground: groundPlan(classes, CLASS_N, TILE / CLASS_N, slabs, !!q.tidy, reasons), drives };
  })();
  plans.set(q.url, made);
  made.catch(() => plans.delete(q.url)); // may be tried again
  if (plans.size > KEPT) plans.delete(plans.keys().next().value!);
  return made;
}

async function work(q: PictureRequest): Promise<PictureAnswer> {
  const planned = q.surface && (q.tidy || q.drives) ? planOf(q) : null;
  const [surfaceFile, photoFile] = await Promise.all([q.surface && !planned ? blob(`${q.url}/surface.png`) : null, q.classesOnly ? null : blob(`${q.url}/ground.webp`)]);
  const upright = surfaceFile && (await createImageBitmap(surfaceFile, plain));
  const { ground: plan, drives } = (await planned) ?? { ground: null, drives: [] };
  const classes = plan?.classes ?? readClasses(pixels, upright);
  upright?.close();
  // what is handed over is gone here: the plan keeps its own
  if (!photoFile) return { ticket: q.ticket, classes: plan ? classes.slice() : classes, ...(q.drives && { drives }) };
  const flat = await createImageBitmap(photoFile, plain);
  const colours = readColours(pixels, flat, classes);
  const { width, height } = flat;
  flat.close();
  // the graphics card wants the southern row first
  const whole = await createImageBitmap(photoFile, { ...plain, imageOrientation: 'flipY', ...(q.half && { resizeWidth: width >> 1, resizeHeight: height >> 1, resizeQuality: 'high' as const }) });
  const rows = Math.ceil(whole.height / STRIPS);
  const photo: ImageBitmap[] = [];
  for (let y = 0; y < whole.height; y += rows) photo.push(await createImageBitmap(whole, 0, y, whole.width, Math.min(rows, whole.height - y), plain));
  whole.close();
  const surface = plan ? await createImageBitmap(painted(plan, CLASS_N), { ...plain, imageOrientation: 'flipY' }) : surfaceFile ? await createImageBitmap(surfaceFile, { ...plain, imageOrientation: 'flipY' }) : undefined;
  const laid = plan?.angle && { classes: (plan.drawn ?? classes).slice(), angle: plan.angle.slice() };
  return { ticket: q.ticket, colours, photo, ...(q.drives && { drives }), ...(surface && { surface }), ...(laid && { laid }) };
}

serve(work, (a) => [...(a.photo ?? []), a.surface, a.classes, a.colours, a.laid?.classes, a.laid?.angle]);
