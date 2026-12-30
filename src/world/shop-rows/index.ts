// Shop fronts by rule along a street (switch `shopRows`, docs/dev/shop-rows.md). Laid before the ground floors of the baked
// houses, which stay as they are; what the bake put there is not drawn (houses.ts asks `covered`). A stretch is built in the
// worker when its tiles are there with all details, goes to the graphics card through the upload queue, and is shown then.
import * as THREE from 'three';
import '../boulevard/make'; // first: the avenue's words have their places in its picture of letters
import { looks } from '../boulevard/look';
import { dataUrl } from '../../core/base';
import type { BoxCollision } from '../../core/types';
import type { Physics } from '../../player/physics';
import { LAYER_DETAIL } from '../look';
import type { World } from '../world';
import type { Job, Made } from './make';
import { ROWS, solidsOf, thingsOf } from './plan';
import { drawWords, JAPANESE, SHEET } from './words';

/** Metres of street in one mesh. */
const STRETCH = 110;
/** Metres from the eye: built, and what is small seen. */
const NEAR = 420;
const FINE = 130;

interface Block {
  rows: number[];
  x: number;
  z: number;
  half: number;
  /** Goes up whenever the stretch is dropped: an answer to an older order is thrown away. */
  turn: number;
  asked: boolean;
  /** On the graphics card. */
  ready: boolean;
  meshes: Partial<Record<Made['part'], THREE.Mesh>> | null;
}

export class ShopRows {
  private readonly blocks: Block[] = [];
  private readonly group = new THREE.Group();
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly waiting = new Map<number, (made: Made[]) => void>();
  private orders = 0;
  private readonly still: THREE.MeshStandardMaterial;
  private readonly glass: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, private readonly world: World, private readonly physics: Physics) {
    const paint = looks(world.night);
    this.still = paint.lettered(this.letters());
    this.glass = paint.glass;
    this.group.name = 'shop rows';
    let open: { rows: number[]; long: number; side: string } | null = null;
    ROWS.forEach((r, i) => {
      const side = r.id[0]!;
      if (!open || open.side !== side || open.long + r.frame.long > STRETCH) this.addBlock(open?.rows), (open = { rows: [], long: 0, side });
      open.rows.push(i);
      open.long += r.frame.long;
    });
    this.addBlock((open as { rows: number[] } | null)?.rows);
    this.worker.onmessage = ({ data }: MessageEvent<{ n: number; made: Made[] }>) => {
      this.waiting.get(data.n)?.(data.made);
      this.waiting.delete(data.n);
    };
    this.worker.onerror = (e) => console.error('shop rows: the worker failed,', e.message);
    // one point of each material, so that nothing is left to compile later
    for (const part of ['front', 'glass'] as const) {
      const o = this.hang({ part, position: Float32Array.of(0, 0, 0, 0.01, 0, 0, 0, 0, 0.01), normal: Int8Array.of(0, 127, 0, 0, 127, 0, 0, 127, 0), aAt: new Float32Array(9), color: new Float32Array(9), aGlow: new Float32Array(3), ball: [0, 0, 0, 1] }, [0, -60, 0]);
      o.frustumCulled = false;
      this.group.add(o);
    }
    scene.add(this.group);
  }

  private addBlock(rows: number[] | undefined): void {
    if (!rows?.length) return;
    const at = rows.map((k) => ROWS[k]!.frame).flatMap((f) => [f.at(0), f.at(f.long)]);
    const [x, z] = [at.reduce((n, p) => n + p.x, 0) / at.length, at.reduce((n, p) => n + p.z, 0) / at.length];
    this.blocks.push({ rows, x, z, half: Math.max(...at.map((p) => Math.hypot(p.x - x, p.z - z))), turn: 0, asked: false, ready: false, meshes: null });
  }

  /** The picture of letters; drawn again when the Japanese ones have arrived. */
  private letters(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = SHEET.w;
    c.height = SHEET.h;
    // kept in main memory: one on the graphics card is empty when the browser is short of room there before it is sent
    const p = c.getContext('2d', { willReadFrequently: true })!;
    drawWords(p);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    void new FontFace(JAPANESE, `url(${dataUrl('/fonts/shop-signs-jp.woff2')})`).load().then((face) => {
      document.fonts.add(face);
      drawWords(p);
      t.needsUpdate = true;
    }).catch((e) => console.warn('shop rows: the Japanese letters did not load, those of the system stay', e));
    return t;
  }

  private hang(m: Made, at: readonly [number, number, number]): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3, true));
    g.setAttribute('aAt', new THREE.BufferAttribute(m.aAt, 3));
    g.setAttribute('color', new THREE.BufferAttribute(m.color, 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(m.aGlow, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(m.ball[0], m.ball[1], m.ball[2]), m.ball[3]);
    const mesh = new THREE.Mesh(g, m.part === 'glass' ? this.glass : this.still);
    mesh.name = `shop rows ${m.part}`;
    mesh.userData.shadow = m.part === 'front' ? 'both' : 'none';
    if (m.part !== 'front') mesh.layers.set(LAYER_DETAIL);
    if (m.part === 'glass') mesh.renderOrder = 2;
    mesh.position.set(...at);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  private build(b: Block): void {
    b.asked = true;
    const turn = b.turn;
    const ground = (x: number, z: number): number => this.world.standAt(x, z, 45) ?? 36.5;
    const at: [number, number, number] = [b.x, 38, b.z];
    const solids: BoxCollision[] = [];
    const rows = b.rows.map((k) => {
      const row = ROWS[k]!;
      const things = thingsOf(row);
      solids.push(...solidsOf(row, things, ground));
      const base = Math.min(...[0.1, 0.5, 0.9].map((t) => {
        const p = row.frame.at(row.frame.long * t, 1.2);
        return ground(p.x, p.z);
      }));
      return { row: k, base, feet: things.map((t) => {
        const p = row.frame.at(t.x, t.out);
        return ground(p.x, p.z);
      }) };
    });
    const n = this.orders++;
    this.waiting.set(n, (made) => {
      if (b.turn !== turn) return;
      const meshes = made.map((m) => this.hang(m, at));
      const show = (): void => {
        if (b.turn !== turn) return;
        b.ready = true;
        this.physics.addObstacles(`shop rows ${ROWS[b.rows[0]!]!.id}`, solids);
      };
      b.meshes = Object.fromEntries(made.map((m, i) => [m.part, meshes[i]]));
      for (const m of meshes) m.visible = false, this.group.add(m);
      const sent = this.world.stream?.uploads?.send(meshes);
      if (sent) void sent.then(show);
      else show();
    });
    this.worker.postMessage({ n, job: { at, rows } satisfies Job });
  }

  private drop(b: Block): void {
    b.turn++;
    b.asked = b.ready = false;
    for (const m of Object.values(b.meshes ?? {})) {
      this.world.stream?.uploads?.forget(m);
      this.group.remove(m);
      m.geometry.dispose();
    }
    b.meshes = null;
    this.physics.addObstacles(`shop rows ${ROWS[b.rows[0]!]!.id}`, []);
  }

  /** Once per picture; orders at most one stretch. */
  update(eye: THREE.Vector3): void {
    let ordered = false;
    for (const b of this.blocks) {
      const far = Math.hypot(eye.x - b.x, eye.z - b.z) - b.half;
      // a little slack, so that nobody walking on the edge builds and drops
      const there = far < NEAR + (b.asked ? 40 : 0) && b.rows.every((k) => {
        const f = ROWS[k]!.frame;
        const p = f.at(f.long / 2, 1.2);
        return this.world.isFull(p.x, p.z);
      });
      if (there && !b.asked && !ordered) this.build(b), (ordered = true);
      else if (!there && b.asked) this.drop(b);
      for (const [part, m] of Object.entries(b.meshes ?? {})) m.visible = b.ready && (part === 'front' || far < FINE);
    }
  }

  state(): { built: number; blocks: number; rows: number; shops: number; triangles: number; near: number } {
    const count = (m: THREE.Mesh | undefined): number => (m ? m.geometry.getAttribute('position').count / 3 : 0);
    const shown = this.blocks.filter((b) => b.ready);
    return { built: shown.length, blocks: this.blocks.length, rows: ROWS.length, shops: ROWS.reduce((n, r) => n + r.units.filter((u) => u.name).length, 0), triangles: shown.reduce((n, b) => n + count(b.meshes!.front), 0), near: shown.reduce((n, b) => n + count(b.meshes!.goods) + count(b.meshes!.glass), 0) };
  }
}
