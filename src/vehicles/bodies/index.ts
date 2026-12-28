// Finer bodies for cars of the vehicle pack (switch `ruhrsideCars`). A car of the pack that is in the book is drawn from three
// other files: `near` in the place of its near file, `far` in the place of its far one, and `fine`, ten times as rich, for the
// one or two cars right before the eye. Names of nodes and materials are those of the pack, so that paint shop, lamps, plates,
// dents and dirt know them. Made by tools/vendor/ruhrside_cars.py and pack_cars.mjs. docs/dev/car-bodies.md
import * as THREE from 'three';
import { dataUrl } from '../../core/base';
import { isOn } from '../../core/switches';
import BOOK from './book.json';

export type Level = 'fine' | 'near' | 'far';
interface Page {
  /** Middle of the steering wheel, and the ends of the exhaust pipes, in the car's frame. */
  steering: number[];
  exhaust: number[][];
  tris: Record<Level, number>;
}
const book: Readonly<Record<string, Page | undefined>> = BOOK;

const nameOf = (file: string): string => /^(?:vehicles|bodies)\/(\w+)\.(?:near|far|fine)\.glb$/.exec(file)?.[1] ?? '';

/** The file to draw instead of this one of the pack; the same when there is no finer body. */
export function bodyFile(file: string, level: Level): string {
  const name = nameOf(file);
  return hasBody(name) ? `bodies/${name}.${level}.glb` : file;
}

/** Whether there is a finer body for this model, and it is switched on. */
export const hasBody = (model: string): boolean => !!book[model] && isOn('ruhrsideCars');
export const isBody = (file: string): boolean => file.startsWith('bodies/');
/** Where the browser finds it. */
export const bodyUrl = (file: string): string => dataUrl(`/vendor/ruhrside/cars/${file.slice('bodies/'.length)}`);

/** Middle of the steering wheel of a finer body, or null. */
export const steeringOf = (model: string): readonly number[] | null => (hasBody(model) && book[model]!.steering) || null;

/** Where the exhaust of a model ends, in the car's frame; null = not known. */
export const exhaustOf = (model: string): readonly (readonly number[])[] | null => (hasBody(model) && book[model]!.exhaust) || null;

/** A car that can be drawn from its near or its fine file. */
export interface Refinable {
  root: THREE.Object3D;
  fine: boolean;
  /** Starts loading the fine file; true when it is there. */
  ready(): boolean;
  show(fine: boolean): void;
}

/** Metres from the eye: where a car gets its fine shape, where it loses it again, where loading begins. */
const REACH = { on: 13, off: 17, load: 30 };
/** So many cars at once have it. */
const MOST = 2;

/** In the colours of a service, or a picture all over: there is no plain paint to change. */
export const IN_LIVERY: ReadonlySet<string> = new Set(['bus_12m', 'loeschfahrzeug', 'rettungswagen', 'sausage_van']);
/** Whether a new coat would show on this model. */
export const canRepaint = (model: string | undefined): boolean => !model || !IN_LIVERY.has(model) || !hasBody(model);

/** Gives the nearest cars their fine shape. Never two changes in one picture. */
export class FineBodies {
  /** By the car's root, and weakly: rivals and pushed cars come and go, one in a garage comes back. */
  private cars = new WeakMap<THREE.Object3D, Refinable>();
  private roots = new Set<WeakRef<THREE.Object3D>>();
  private at = new THREE.Vector3();

  add(car: Refinable): void {
    this.cars.set(car.root, car);
    this.roots.add(new WeakRef(car.root));
  }

  update(eye: THREE.Vector3): void {
    const near: { car: Refinable; away: number }[] = [];
    for (const ref of this.roots) {
      const root = ref.deref();
      const car = root && this.cars.get(root);
      if (!car) {
        this.roots.delete(ref);
        continue;
      }
      const away = car.root.visible && inScene(car.root) ? car.root.getWorldPosition(this.at).distanceTo(eye) : Infinity;
      if (away > REACH.off) {
        if (car.fine) car.show(false);
      } else near.push({ car, away: away - (car.fine ? 1.5 : 0) });
    }
    near.sort((a, b) => a.away - b.away);
    for (const { car } of near.slice(MOST)) if (car.fine) return car.show(false);
    for (const { car, away } of near.slice(0, MOST)) if (!car.fine && away < REACH.on && car.ready()) return car.show(true);
    for (const { car, away } of near) if (away < REACH.load) car.ready();
  }
}

function inScene(o: THREE.Object3D): boolean {
  let top: THREE.Object3D = o;
  while (top.parent) top = top.parent;
  return (top as THREE.Scene).isScene === true;
}
