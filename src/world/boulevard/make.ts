// Builds one part of the boulevard as plain arrays, in the worker (worker.ts) or in a test. No canvas, no scene.
import * as THREE from 'three';
import { businessName } from '../../core/names';
import { ORIGIN } from './cut';
import { buildFigures, buildWater } from './fountain';
import { Form } from './form';
import { buildFront, buildGlass, buildGoods, buildThing } from './fronts';
import { letters } from './goods';
import { word } from './look';
import { FRONTS, STORE_FRONTS, storeName, type Frame, type Thing, type Unit } from './plan';
import { buildRooms, buildWindow, panesOf } from './store';

export interface Job {
  what: 'front' | 'goods' | 'store' | 'windows' | 'fountain' | 'water' | 'things';
  /** Which front. */
  id: string;
  christmas: boolean;
  /** Pavement before each bay of the store. */
  ground?: number[];
  things?: Thing[];
}
export interface Made {
  name: string;
  paint: 'still' | 'moving' | 'glass' | 'water';
  shadow: 'both' | 'none';
  /** Drawn only near by, not in mirrors and far shadows. */
  detail: boolean;
  at: [number, number, number];
  /** Middle and radius. */
  ball: [number, number, number, number];
  triangles: number;
  position: Float32Array;
  normal: Int8Array;
  aAt: Float32Array;
  color: Float32Array;
  aGlow: Float32Array;
  /** Twelve numbers a corner (form.ts), or null. */
  moves: Float32Array | null;
}

const KIND: Record<Unit['shop'], string> = { dress: 'clothes', suit: 'clothes', fur: 'clothes', hats: 'clothes', shoes: 'shoes', bags: 'clothes', jewels: 'jewelry', books: 'books', sweets: 'bakery', cafe: 'cafe', perfume: 'beauty', china: 'furniture', art: 'museum', optic: 'optician', bank: 'bank', hotel: 'hotel', passage: 'clothes', flowers: 'florist', door: 'clothes' };
export const nameOf = (u: Unit): string | null => (u.name ? businessName({ type: KIND[u.shop], invented: u.name }) : null);
/** The picture of letters is painted outside the worker: both ask for the same words in the same order. */
export function allWords(): void {
  for (const f of FRONTS) for (const u of f.units) if (u.name) word(nameOf(u)!);
  for (const s of [storeName('store'), storeName('square')]) word(s);
}
allWords();

const matrix = (f: Frame, t: number, y: number): THREE.Matrix4 => {
  const p = f.at(t);
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(f.u[0], 0, f.u[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(f.n[0], 0, f.n[1])).setPosition(p.x, y, p.z);
};

export function make(job: Job): Made[] {
  const out: Made[] = [];
  const add = (name: string, p: { x: number; z: number }, y: number, m: THREE.Matrix4, build: (f: Form) => void, how: Partial<Pick<Made, 'paint' | 'shadow' | 'detail'>> = {}): void => {
    const f = new Form([p.x, y, p.z]);
    f.in(m, () => build(f));
    if (!f.triangles) return;
    const paint = how.paint ?? 'still';
    const g = f.geometry(paint === 'moving');
    const { center: c, radius } = g.boundingSphere!;
    const of = <T>(n: string): T => g.getAttribute(n).array as unknown as T;
    out.push({
      name, paint, shadow: how.shadow ?? 'none', detail: how.detail ?? true, at: [p.x, y, p.z], ball: [c.x, c.y, c.z, radius + (paint === 'moving' ? 0.5 : 0)], triangles: f.triangles,
      position: of('position'), normal: of('normal'), aAt: of('aAt'), color: of('color'), aGlow: of('aGlow'),
      moves: paint === 'moving' ? ((g.getAttribute('aPivot') as THREE.InterleavedBufferAttribute).data.array as Float32Array) : null,
    });
  };
  const front = FRONTS.find((f) => f.id === job.id);
  const store = STORE_FRONTS.find((f) => f.id === job.id);
  if (front) {
    const base = Math.min(...front.ground);
    const p = front.frame.at(front.frame.long / 2);
    const m = matrix(front.frame, front.frame.long / 2, base);
    if (job.what === 'front') add('front', p, base, m, (o) => {
      buildFront(o, front, front.top - base, nameOf);
      // the house on the square carries its own name once, over the middle
      if (front.id === 'c-east') letters(o, storeName('square'), 0, front.shopHigh - 0.5, 0.5, 0.75, 9, '#f5e6bf', 1.6);
    }, { shadow: 'both', detail: false });
    else add('goods', p, base, m, (o) => buildGoods(o, front)), add('glass', p, base, m, (o) => buildGlass(o, front), { paint: 'glass' });
  } else if (store) {
    const p = store.frame.at(store.frame.long / 2);
    const m = matrix(store.frame, 0, 0);
    if (job.what === 'store') add('store', p, 36, m, (o) => {
      buildRooms(o, store.bays, job.christmas, (t) => job.ground?.[store.bays.findIndex((b) => t <= b.to)] ?? 36);
    }, { shadow: 'both', detail: false });
    else {
      store.bays.forEach((b, i) => {
        if (b.shop !== 'door') add('window', store.frame.at((b.from + b.to) / 2, -1), 36, m, (o) => buildWindow(o, b, i, job.christmas), job.christmas && b.christmas ? { paint: 'moving' } : {});
      });
      add('glass', p, 36, m, (o) => panesOf(o, store.bays), { paint: 'glass' });
    }
  } else if (job.what === 'things') {
    const list = job.things ?? [];
    const mid = { x: list.reduce((n, o) => n + o.x, 0) / (list.length || 1), z: list.reduce((n, o) => n + o.z, 0) / (list.length || 1) };
    add('things', mid, 36, new THREE.Matrix4(), (f) => list.forEach((o) => f.at(o.x, o.y, o.z, o.turn, () => buildThing(f, o))), { shadow: 'both' });
  } else {
    const [x, y, z] = ORIGIN;
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (job.what === 'water') add('water', { x, z }, y, m, buildWater, { paint: 'water' });
    else add('triton', { x, z }, y, m, buildFigures, { shadow: 'both', detail: false });
  }
  return out;
}
