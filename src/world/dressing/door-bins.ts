// The wheelie bins beside the front doors (switch `doorBins`). The houses bring them as a fitting of the wall and go on drawing
// them, so they look as they did and are seen as far. Here each gets the body and the weight of a bin of the street kit, and
// one that a car knocks over (src/player/knock.ts) is moved within the picture of the houses.
import * as THREE from 'three';
import type { Placed } from './catalogue';
import { face } from './geometry';
import type { BinKind } from './bin-look';

/** Colours of the lids, sRGB, as tools/bake/facade_gen.py gives them out. */
const LIDS: Record<BinKind, [number, number, number]> = { rest: [0.24, 0.25, 0.26], paper: [0.12, 0.26, 0.52], yellow: [0.85, 0.7, 0.1], bio: [0.36, 0.23, 0.14] };
const lids = Object.entries(LIDS).map(([kind, c]) => ({ kind, c: new THREE.Color().setRGB(...c, THREE.SRGBColorSpace) }));
/** Metres from the wall to the middle of the bin: the fitting reaches from 8 to 74 cm. */
const OUT = 0.41;
/** Two whose middles are nearer than this, the width of one, stand in one another: the street kit may have put one there as well. */
const SAME = 0.5;

/** `lid` in linear light. */
export function kindOfLid(lid: { r: number; g: number; b: number }): BinKind {
  const far = (c: THREE.Color): number => (c.r - lid.r) ** 2 + (c.g - lid.g) ** 2 + (c.b - lid.b) ** 2;
  return lids.reduce((a, b) => (far(b.c) < far(a.c) ? b : a)).kind as BinKind;
}

/** A copy in the picture of the houses. */
interface Copy {
  mesh: THREE.InstancedMesh;
  i: number;
}
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const ONE = new THREE.Vector3(1, 1, 1);
/** From the foot of the thing, whose front is −z, to the fitting: that starts at the wall and its front is +z. */
const BACK = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, OUT);

export class DoorBins {
  private tiles = new Map<string, Placed[]>();
  private copies = new Map<string, Copy>();

  /** The fitting `bin` of a tile, after all that hides some of it; `others` are the things that stand there already, `gone` what was taken away for good. */
  stand(tile: string, meshes: readonly THREE.InstancedMesh[], others: readonly Pick<Placed, 'model' | 'x' | 'z'>[] = [], gone: ReadonlySet<string> = new Set()): void {
    this.drop(tile);
    const out: Placed[] = [];
    this.tiles.set(tile, out);
    const there = others.filter((o) => o.model.startsWith('wheelie-')).map(({ x, z }) => ({ x, z }));
    const m = new THREE.Matrix4();
    for (const mesh of meshes) {
      const tint = mesh.geometry.getAttribute('iTint2');
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        const e = m.elements;
        const [ox, oz] = [e[8]!, e[10]!]; // out of the wall
        if (Math.hypot(ox, oz) < 0.5) continue; // taken out of the picture: something else stands before this wall
        const [x, z] = [e[12]! + ox * OUT, e[14]! + oz * OUT];
        if (there.some((o) => Math.hypot(o.x - x, o.z - z) < SAME)) {
          put({ mesh, i }, NONE);
          continue;
        }
        const id = `doorbin:${Math.round(x * 10)}_${Math.round(z * 10)}`;
        if (gone.has(id)) {
          put({ mesh, i }, NONE);
          continue;
        }
        there.push({ x, z });
        this.copies.set(id, { mesh, i });
        out.push({ id, model: `wheelie-${kindOfLid({ r: tint.getX(i), g: tint.getY(i), b: tint.getZ(i) })}`, x, y: e[13]!, z, rotation: face(ox, oz), invented: true });
      }
    }
  }

  of(tile: string): Placed[] {
    return this.tiles.get(tile) ?? [];
  }

  /** The houses of a tile go: when they come back, everything stands again. */
  drop(tile: string): void {
    for (const o of this.of(tile)) this.copies.delete(o.id);
    this.tiles.delete(tile);
  }

  /** Draws one at another pose of its foot; false when it is none of these. */
  move(id: string, p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number; w: number }): boolean {
    const c = this.copies.get(id);
    if (!c) return false;
    put(c, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion(q.x, q.y, q.z, q.w), ONE).multiply(BACK));
    c.mesh.boundingSphere?.expandByPoint(new THREE.Vector3(p.x, p.y, p.z));
    return true;
  }

  /** Takes one out of the picture for good. */
  hide(id: string): void {
    const c = this.copies.get(id);
    if (c) put(c, NONE);
  }
}

function put({ mesh, i }: Copy, m: THREE.Matrix4): void {
  mesh.setMatrixAt(i, m);
  mesh.instanceMatrix.needsUpdate = true;
}

/** The kit's plain bin with the back and the bottom it lacks: at the wall nobody sees them, on its side everybody does. */
export function closed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const [P, N, kind, index] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('_kind'), g.index!];
  const from: number[] = []; // the point each new one is like
  const place: number[] = [];
  const normal: number[] = [];
  for (const k of new Set(Array.from({ length: P.count }, (_, i) => kind.getX(i)))) {
    // the front of the body, and of the lid: the largest face towards +z of its kind
    const front = Array.from({ length: P.count }, (_, i) => i).filter((i) => kind.getX(i) === k && N.getZ(i) > 0.9);
    if (!front.length) continue;
    const all = Array.from({ length: P.count }, (_, i) => i).filter((i) => kind.getX(i) === k);
    const [xs, ys] = [0, 1].map((c) => front.map((i) => P.getComponent(i, c))) as [number[], number[]];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const z1 = P.getZ(front[0]!);
    const z0 = Math.min(...all.map((i) => P.getZ(i)));
    for (const [corners, n] of [
      [[[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]],
      [[[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]],
    ] as const) for (const c of corners) from.push(front[0]!), place.push(...c), normal.push(...n);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const v = new Float32Array((P.count + from.length) * a.itemSize);
    for (let i = 0; i < P.count + from.length; i++) for (let c = 0; c < a.itemSize; c++) {
      const j = i - P.count;
      v[i * a.itemSize + c] = j < 0 ? a.getComponent(i, c) : name === 'position' ? place[j * 3 + c]! : name === 'normal' ? normal[j * 3 + c]! : a.getComponent(from[j]!, c);
    }
    out.setAttribute(name, new THREE.BufferAttribute(v, a.itemSize));
  }
  const more: number[] = [];
  for (let q = 0; q < from.length; q += 4) more.push(...[0, 1, 2, 0, 2, 3].map((k) => P.count + q + k));
  out.setIndex([...Array.from(index.array), ...more]);
  return out;
}
