// The band of tall grass, reeds and dry stalks along streams and ditches (switch `bankPlants`). Where each stands is worked out
// with the water of a tile (src/water/bank-line.ts); here they are drawn round the camera, few lists for the whole town. They use
// the material of the ground plants, whose picture has a plain green patch: blades are cut from that and take their colour from
// their corners, so there is no program and no picture more.
import * as THREE from 'three';
import { banks, type BankKind, type BankPlant } from '../../water/bank-line';
import { winter } from '../season';

/** Metres to where they are drawn, and from where the simpler shape stands in. */
const REACH = 75;
const SIMPLE = 16;
const MOST = 1600;
/** The plain green patch and the seed heads in the picture of the ground plants (tools/assets/vegetation-viewer/pipeline/groundcover.js). */
const GREEN = [0.77, 0.81] as const;
const HEADS = { x: 0.253, y: 0.503, w: 0.244, h: 0.494 };
/** The patch's own colour, linear: a blade's colour is given over it. */
const PATCH = [0.089, 0.162, 0.028] as const;
type Rgb = readonly [number, number, number];
const FOOT: Rgb = [0.05, 0.062, 0.022];
const LEAF: Rgb = [0.1, 0.135, 0.04];
const TIP: Rgb = [0.2, 0.19, 0.075];
const REED: Rgb = [0.27, 0.225, 0.115];

/** A shape made of blades and cards with the attributes of the ground plants. */
class Shape {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private wind: number[] = [];
  private idx: number[] = [];
  private s: number;
  constructor(seed: number) {
    this.s = seed;
  }
  r(a = 0, b = 1): number {
    this.s = (this.s * 16807) % 2147483647;
    return a + ((b - a) * this.s) / 2147483647;
  }
  private put(p: Rgb, n: Rgb, u: number, v: number, c: Rgb, sway: number, phase: number): number {
    this.pos.push(...p);
    this.nor.push(...n);
    this.uv.push(u, v);
    this.col.push(...c);
    this.wind.push(sway, sway * 0.4, phase);
    return this.pos.length / 3 - 1;
  }
  /** A blade from (x, z), `out` radians from upright at its foot, bending over to `over` at its tip. */
  blade(x: number, z: number, way: number, length: number, width: number, out: number, over: number, rows: number, from: Rgb, to: Rgb): void {
    const [cx, cz, phase] = [Math.cos(way), Math.sin(way), this.r()];
    const tilt = this.r(-0.5, 0.5);
    const [sx, sz] = [-cz * Math.cos(tilt) - cx * Math.sin(tilt), cx * Math.cos(tilt) - cz * Math.sin(tilt)];
    let [d, y] = [0, 0];
    let last: [number, number] | null = null;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      if (i) {
        const a = out + (over - out) * ((i - 0.5) / rows) ** 1.5;
        d += (Math.sin(a) * length) / rows;
        y += (Math.cos(a) * length) / rows;
      }
      const half = (width / 2) * (1 - t ** 2.2) + 0.0015;
      const c = [0, 1, 2].map((k) => (from[k]! + (to[k]! - from[k]!) * t) / PATCH[k]!) as unknown as Rgb;
      const n: Rgb = [cx * 0.35, 0.93, cz * 0.35];
      const side = (e: number): number => this.put([x + cx * d + sx * half * e, y, z + cz * d + sz * half * e], n, GREEN[0], GREEN[1], c, t * t * 0.9, phase);
      const now: [number, number] = [side(-1), side(1)];
      if (last) this.idx.push(last[0], last[1], now[1], last[0], now[1], now[0]);
      last = now;
    }
  }
  /** The picture of seed heads on an upright card. */
  heads(x: number, z: number, way: number, height: number, width: number, bottom: number, shade: number): void {
    const [cx, cz, phase] = [Math.cos(way), Math.sin(way), this.r()];
    const ids = [0, 1].flatMap((v) =>
      [-0.5, 0.5].map((u) => this.put([x + cx * width * u, bottom + (height - bottom) * v, z + cz * width * u], [cz * 0.3, 0.95, -cx * 0.3], HEADS.x + (u + 0.5) * HEADS.w, HEADS.y + (1 - (v * (height - bottom) + bottom) / height) * HEADS.h, [shade, shade, shade], v * 0.8, phase)),
    );
    this.idx.push(ids[0]!, ids[1]!, ids[3]!, ids[0]!, ids[3]!, ids[2]!);
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const f = (a: number[], n: number): THREE.Float32BufferAttribute => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)).setAttribute('normal', f(this.nor, 3)).setAttribute('uv', f(this.uv, 2)).setAttribute('color', f(this.col, 3)).setAttribute('_wind', f(this.wind, 3));
    g.setIndex(this.idx);
    return g;
  }
}

/** `near`: the full plant; else few, wide blades that keep its outline. */
function shapeOf(kind: Exclude<BankKind, 'leaves'>, near: boolean): THREE.BufferGeometry {
  const s = new Shape(kind === 'sedge' ? 77 : kind === 'reed' ? 1201 : 4021);
  if (kind === 'reed') {
    for (let i = 0; i < (near ? 9 : 5); i++) {
      const [x, z, way, h] = [s.r(-0.28, 0.28), s.r(-0.28, 0.28), s.r(0, 6.283), s.r(1.05, 1.65)];
      s.blade(x, z, way, h, near ? 0.009 : 0.024, 0.03, 0.18, 2, FOOT, REED);
      for (let l = 0; l < (near ? 3 : 1); l++) s.blade(x, z, way + l * 2.4 + s.r(0, 0.8), s.r(0.55, 0.95), near ? 0.017 : 0.04, 0.16, 1.5, near ? 4 : 2, LEAF, REED);
      s.heads(x + Math.cos(way) * 0.12, z + Math.sin(way) * 0.12, way, h + 0.12, 0.42, h * 0.62, 0.9);
    }
    return s.done();
  }
  const tall = kind === 'stalks';
  for (let i = 0; i < (near ? (tall ? 16 : 34) : tall ? 7 : 13); i++) {
    const way = i * 2.399 + s.r(-0.4, 0.4);
    const r = 0.11 * Math.sqrt(s.r());
    const old = s.r() < 0.4; // last year's leaves are straw and lie lower
    s.blade(Math.cos(way) * r, Math.sin(way) * r, way, s.r(0.45, 0.85), near ? s.r(0.007, 0.013) : 0.036, s.r(0.08, 0.5), old ? s.r(1.7, 2.3) : s.r(1.0, 1.8), near ? 4 : 2, old ? LEAF : FOOT, old ? REED : i % 3 ? LEAF : TIP);
  }
  if (tall) for (let i = 0; i < (near ? 4 : 2); i++) s.heads(s.r(-0.06, 0.06), s.r(-0.06, 0.06), i * 0.9, s.r(0.85, 1.15), 0.5, 0, 0.85);
  return s.done();
}

type List = { mesh: THREE.InstancedMesh; tree: THREE.InstancedBufferAttribute; n: number };

export class StreamBank extends THREE.Group {
  private lists = new Map<string, List>();
  private last = new THREE.Vector3(1e9, 0, 0);
  private seen = -1;
  private year = -1;
  drawn = { instances: 0, triangles: 0 };

  /** `leaves`: the litter of the ground plants with its material, which all of them share; `grows`: false on laid ground. */
  constructor(leaves: { geometry: THREE.BufferGeometry; material: THREE.Material }, private grows: (x: number, z: number) => boolean) {
    super();
    this.name = 'stream bank';
    const add = (name: string, geometry: THREE.BufferGeometry): void => {
      const tree = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
      geometry.setAttribute('aTree', tree);
      const mesh = new THREE.InstancedMesh(geometry, leaves.material, MOST);
      mesh.name = `stream bank ${name}`;
      mesh.userData.shadow = 'receive';
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.add(mesh);
      this.lists.set(name, { mesh, tree, n: 0 });
    };
    for (const kind of ['sedge', 'reed', 'stalks'] as const) for (const near of [true, false]) add(`${kind}${near ? '' : ' far'}`, shapeOf(kind, near));
    add('leaves', leaves.geometry.clone());
  }

  update(camera: THREE.PerspectiveCamera): void {
    const p = camera.position;
    if (this.seen === banks.version && this.year === winter.value && p.distanceToSquared(this.last) < 4) return;
    [this.seen, this.year] = [banks.version, winter.value];
    this.last.copy(p);
    for (const l of this.lists.values()) l.n = 0;
    const [m, q, turn, at, size, axis, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];
    for (const [key, plants] of banks.tiles) {
      const [x0, z0] = key.split('_').map(Number) as [number, number];
      if (p.x < x0 - REACH || p.x > x0 + 500 + REACH || p.z < z0 - REACH || p.z > z0 + 500 + REACH) continue;
      for (const e of plants) {
        const d = Math.hypot(e.x - p.x, e.z - p.z, e.y - p.y);
        if (d > REACH) continue;
        const l = this.lists.get(e.kind === 'leaves' || d < SIMPLE ? e.kind : `${e.kind} far`)!;
        if (l.n >= MOST || !this.grows(e.x + e.nx * 0.5, e.z + e.nz * 0.5)) continue;
        const grown = Math.min(1, (REACH - d) / (REACH * 0.2)) * e.size;
        // it hangs over the water: turned about the line of the bank
        q.setFromAxisAngle(axis.set(-e.nz, 0, e.nx), e.lean).multiply(turn.setFromAxisAngle(up, e.turn));
        l.mesh.setMatrixAt(l.n, m.compose(at.set(e.x, e.y, e.z), q, size.setScalar(grown)));
        l.tree.setXYZW(l.n++, ...toneOf(e, winter.value));
      }
    }
    this.drawn = { instances: 0, triangles: 0 };
    for (const l of this.lists.values()) {
      l.mesh.count = l.n;
      l.mesh.visible = l.n > 0;
      l.mesh.instanceMatrix.needsUpdate = l.tree.needsUpdate = true;
      this.drawn.instances += l.n;
      this.drawn.triangles += (l.n * l.mesh.geometry.index!.count) / 3;
    }
  }
}

/** Colour factor: more straw in winter, a little warmer or cooler from plant to plant; the last number as in scatter.ts. */
function toneOf(e: BankPlant, winter: number): [number, number, number, number] {
  if (e.kind === 'leaves') return [e.tone * 0.5, e.tone * 0.52, e.tone * 0.6, 2];
  const straw = winter * (0.35 + 0.65 * ((e.turn * 7.3) % 1));
  return [e.tone * (0.85 + 0.45 * straw), e.tone * (1 + 0.08 * straw), e.tone * (0.9 + 0.3 * straw), 1];
}
