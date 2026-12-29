// Pictures of a detailed tile, unpacked away from the main thread.
import { limitFetch } from '../../core/fetch-limit';
import type { Field } from '../fields/data';
import { mapFields } from '../fields/map';
import { paintFields } from '../fields/paint';
import { read, serve } from '../files';
import { useBundles, type BundleSpec } from '../bundles';
import type { Drive } from '../drives/plan';
import { painted } from '../ground-picture';
import type { StreetFiles } from '../mend';
import { CLASS_N, readClasses, readColours, type ReadPicture } from '../vegetation/ground-info';
import { openPlan } from './baked';
import { makePlan, mendedStreets, type Plan, type PlanRequest } from './plan';

limitFetch();

export interface PictureRequest extends Omit<PlanRequest, 'url'> {
  ticket: number;
  /** The bundles of the world, if it has any (src/world/bundles.ts). */
  bundles?: { base: string; spec: BundleSpec };
  /** Folder of the tile. */
  url: string;
  surface: boolean;
  /** Only the ground classes (for the whole world at the start). */
  classesOnly: boolean;
  /** The ground picture at half its width and height. */
  half?: boolean;
  /** Farm fields that reach into it, and where it lies (switch `fields`). */
  farm?: { fields: Field[]; x0: number; z0: number; size: number; paint: boolean };
  /** The file of the tile's ground plan from the join tool (baked.ts). With `tidy`, `surface` carries distances and directions too. */
  baked?: string;
  /** Only the mended streets, which a baked plan leaves to be made when they are needed. */
  streetsOnly?: boolean;
}

export interface PictureAnswer {
  drives?: Drive[];
  /** With the pictures: where the ground is paved and which way the stones lie (`laidIn`). */
  laid?: { classes: Uint8Array; angle: Uint8Array };
  /** With the pictures: the streets with their pavements mended (src/world/mend/). */
  streets?: StreetFiles;
  /** With the pictures of a baked plan: the tile has streets that are still to be mended (`streetsOnly`). */
  unmended?: boolean;
  ticket: number;
  error?: string;
  classes?: Uint8Array;
  colours?: Uint8Array;
  /** The ground picture in strips from its first row on: as a whole it takes the graphics card longer than a picture lasts. */
  photo?: ImageBitmap[];
  surface?: ImageBitmap;
  /** Instead of `surface` where there are fields: fields/map.ts. */
  fieldMap?: Uint8Array;
  /** Are the fields painted into the photo? Goes with `fieldMap`. */
  painted?: boolean;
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

/** The ground picture while fields are painted into it. */
let field: OffscreenCanvasRenderingContext2D | null = null;

const blob = async (url: string): Promise<Blob> => (await read(url)).blob();

/** A tile is asked for twice, first its classes and then its pictures: the plan of the last few is kept. */
const plans = new Map<string, Promise<Plan>>();
/** More than the nine tiles of the start, whose classes are all asked for before their pictures. */
const KEPT = 12;

/** The classes of `surface.png`. */
async function classesOf(url: string): Promise<Uint8Array> {
  const upright = await createImageBitmap(await blob(`${url}/surface.png`), plain);
  const classes = readClasses(pixels, upright);
  upright.close();
  return classes;
}

/** The plan of the join tool where there is one that fits, else made here. */
function planOf(q: PictureRequest): Promise<Plan> {
  const there = plans.get(q.url);
  if (there) return there;
  const here = (): Promise<Plan> => makePlan(q, () => classesOf(q.url));
  const made = q.baked
    ? read(q.baked)
        .then(openPlan)
        .catch((e: unknown) => (console.warn(`world: baked ground plan of ${q.url} not used: ${e instanceof Error ? e.message : String(e)}`), here()))
    : here();
  plans.set(q.url, made);
  made.catch(() => plans.delete(q.url)); // may be tried again
  if (plans.size > KEPT) plans.delete(plans.keys().next().value!);
  return made;
}

async function work(q: PictureRequest): Promise<PictureAnswer> {
  if (q.bundles) useBundles(q.bundles.base, q.bundles.spec);
  if (q.streetsOnly) {
    const made = await mendedStreets(q);
    return { ticket: q.ticket, ...(made && { streets: made }) };
  }
  const planned = q.surface && (q.tidy || q.drives) ? planOf(q) : null;
  const [surfaceFile, photoFile] = await Promise.all([q.surface && !planned ? blob(`${q.url}/surface.png`) : null, q.classesOnly ? null : blob(`${q.url}/ground.webp`)]);
  const upright = surfaceFile && (await createImageBitmap(surfaceFile, plain));
  const { ground: plan, drives, streets, baked } = (await planned) ?? { ground: null, drives: [], streets: null, baked: undefined };
  const unmended = !!baked && !!q.reasons?.streets;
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
  const { farm } = q;
  const fieldMap = farm && (surfaceFile || plan) ? mapFields(farm.fields, farm.x0, farm.z0, farm.size, classes, plan?.angle && plan.distance ? { angle: plan.angle, distance: plan.distance } : null) : null;
  let source: ImageBitmap | OffscreenCanvas = whole;
  if (farm?.paint && fieldMap) {
    if (field?.canvas.width !== whole.width) field = new OffscreenCanvas(whole.width, whole.height).getContext('2d', { willReadFrequently: true })!;
    field.drawImage(whole, 0, 0);
    paintFields(field, farm.fields, farm.x0, farm.z0, farm.size);
    source = field.canvas;
  }
  const rows = Math.ceil(whole.height / STRIPS);
  const photo: ImageBitmap[] = [];
  for (let y = 0; y < whole.height; y += rows) photo.push(await createImageBitmap(source, 0, y, whole.width, Math.min(rows, whole.height - y), plain));
  whole.close();
  const laid = plan?.angle && { classes: (plan.drawn ?? classes).slice(), angle: plan.angle.slice() };
  if (fieldMap) return { ticket: q.ticket, colours, photo, fieldMap, painted: farm!.paint, ...(q.drives && { drives }), ...(laid && { laid }), ...(streets && { streets: { file: streets.file.slice(0), hide: streets.hide.slice() } }), ...(unmended && { unmended }) };
  const surface = plan ? await createImageBitmap(painted(plan, CLASS_N), { ...plain, imageOrientation: 'flipY' }) : surfaceFile ? await createImageBitmap(surfaceFile, { ...plain, imageOrientation: 'flipY' }) : undefined;
  return { ticket: q.ticket, colours, photo, ...(q.drives && { drives }), ...(surface && { surface }), ...(laid && { laid }), ...(streets && { streets: { file: streets.file.slice(0), hide: streets.hide.slice() } }), ...(unmended && { unmended }) };
}

serve(work, (a) => [...(a.photo ?? []), a.surface, a.classes, a.colours, a.fieldMap, a.laid?.classes, a.laid?.angle, a.streets?.file, a.streets?.hide]);
