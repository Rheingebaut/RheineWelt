// Collects triangles for the boulevard: the river wall's builder (riverside/shape.ts), and on top of it places by matrix,
// skins of sculpted figures, and movement that the graphics chip does by itself (look.ts).
import * as THREE from 'three';
import type { Skin } from '../../game/events/shared/sculpt';
import { Shape, type Paint, type V } from '../riverside/shape';

/** A part swings about `pivot` round `axis` (0 x, 1 y, 2 z) by `angle` radians, once in `seconds`; all in the frame it is built in. */
export interface Swing {
  pivot: V;
  axis: 0 | 1 | 2;
  angle: number;
  seconds: number;
  /** 0..1, where it begins. */
  from?: number;
}
/** Everything built goes round an upright axis through (x, z), once in `seconds` (below nought: the other way), and up and down by `bob`. */
export interface Round {
  x: number;
  z: number;
  seconds: number;
  bob?: number;
  from?: number;
}

const STILL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

export class Form extends Shape {
  private stack: THREE.Matrix4[] = [];
  private now = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private moves: number[] = [];
  private own = STILL;
  private moved = false;
  /** Own light of everything added from now on is multiplied by this. */
  gain = 1;

  constructor(private readonly origin: V = [0, 0, 0]) {
    super();
    this.warp = (p) => {
      this.v.set(p[0], p[1], p[2]).applyMatrix4(this.now);
      return [this.v.x - this.origin[0], this.v.y - this.origin[1], this.v.z - this.origin[2]];
    };
  }

  /** Builds `what` in a frame of its own. */
  in(m: THREE.Matrix4, what: () => void): void {
    this.stack.push(this.now.clone());
    this.now.multiply(m);
    what();
    this.now = this.stack.pop()!;
  }
  /** … at a place, turned by `turn` radians to the left, `size` times as large. */
  at(x: number, y: number, z: number, turn: number, what: () => void, size = 1): void {
    this.in(new THREE.Matrix4().makeRotationY(turn).scale(this.v.clone().setScalar(size)).setPosition(x, y, z), what);
  }

  /** A ball, flattened or stretched by `squash`. */
  ball(x: number, y: number, z: number, r: number, paint: Paint, glow = 0, squash: V = [1, 1, 1], sides = 8): void {
    const n = r < 0.045 ? 3 : 5;
    const rings = Array.from({ length: n + 1 }, (_, i) => [i === 0 || i === n ? 0 : Math.sin((i / n) * Math.PI) * r, -Math.cos((i / n) * Math.PI) * r] as const);
    this.in(new THREE.Matrix4().makeScale(...(squash as [number, number, number])).setPosition(x, y, z), () => this.turned(0, 0, rings, sides, paint, glow));
  }
  /** An upright half ring: handle, arch. */
  bow(x: number, y: number, z: number, r: number, thick: number, paint: Paint, glow = 0, sides = 8): void {
    let last: V | null = null;
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI;
      const p: V = [x + Math.cos(t) * r, y + Math.sin(t) * r, z];
      if (last) this.rod(last, p, thick, paint, 4, glow);
      last = p;
    }
  }

  /** What `what` builds swings; within `round` it can swing too. */
  swing(s: Swing, what: () => void): void {
    const p = this.warp(s.pivot);
    const a = this.v.set(s.axis === 0 ? 1 : 0, s.axis === 1 ? 1 : 0, s.axis === 2 ? 1 : 0).transformDirection(this.now);
    // the axis is one of the frame's own; the length carries the angle
    this.with([p[0], p[1], p[2], (2 * Math.PI) / s.seconds, a.x * s.angle, a.y * s.angle, a.z * s.angle, (s.from ?? 0) * 2 * Math.PI, ...this.own.slice(8)], what);
  }
  round(r: Round, what: () => void): void {
    const p = this.warp([r.x, 0, r.z]);
    this.with([...this.own.slice(0, 8), p[0], p[2], r.seconds ? (2 * Math.PI) / r.seconds : 0, (r.bob ?? 0) + Math.floor((r.from ?? 0) * 64) * 4], what);
  }
  private with(own: number[], what: () => void): void {
    const before = this.own;
    this.own = own;
    // what stood still so far
    if (!this.moved) for (let i = 0; i < this.g.length; i++) this.moves.push(...STILL);
    this.moved = true;
    what();
    this.own = before;
  }

  override tri(a: V, b: V, c: V, paint: Paint, glow: number | readonly number[] = 0, uv?: readonly number[], smooth?: readonly V[]): void {
    const from = this.g.length;
    super.tri(a, b, c, paint, glow, uv, smooth);
    for (let i = from; i < this.g.length; i++) {
      if (this.g[i]! > 0) this.g[i]! *= this.gain;
      if (this.moved) this.moves.push(...this.own);
    }
  }

  /** A sculpted skin, in the colours it was painted with, under a picture (fur, rock). */
  skin(s: Skin, paint: Paint, glow = 0): void {
    const n = new THREE.Vector3();
    const mirrored = this.now.determinant() < 0;
    const at: V[] = [];
    const out: V[] = [];
    for (let i = 0; i < s.position.length; i += 3) {
      at.push(this.warp([s.position[i]!, s.position[i + 1]!, s.position[i + 2]!]));
      n.set(s.normal[i]!, s.normal[i + 1]!, s.normal[i + 2]!).transformDirection(this.now);
      out.push([n.x, n.y, n.z]);
    }
    for (let k = 0; k < s.index.length; k += 3) {
      // in a mirrored frame the corners go round the other way
      const [a, b, c] = [s.index[k]!, s.index[k + (mirrored ? 2 : 1)]!, s.index[k + (mirrored ? 1 : 2)]!];
      // the picture is laid on from the side the face looks to most
      const [x, y, z] = [0, 1, 2].map((i) => Math.abs(s.normal[a * 3 + i]! + s.normal[b * 3 + i]! + s.normal[c * 3 + i]!)) as [number, number, number];
      const [u, w] = y > x && y > z ? [0, 2] : x > z ? [2, 1] : [0, 1];
      for (const i of [a, b, c]) {
        this.p.push(...at[i]!);
        this.n.push(...out[i]!);
        this.uv.push(s.position[i * 3 + u]! / paint.size, s.position[i * 3 + w]! / paint.size, paint.layer);
        this.c.push(s.color[i * 3]! * paint.colour[0], s.color[i * 3 + 1]! * paint.colour[1], s.color[i * 3 + 2]! * paint.colour[2]);
        this.g.push(glow > 0 ? glow * this.gain : glow);
        if (this.moved) this.moves.push(...this.own);
      }
    }
  }

  /** `moving` = for the material of moving things, also if nothing of it moves. */
  override geometry(moving = this.moved): THREE.BufferGeometry {
    const g = super.geometry();
    if (moving) {
      while (this.moves.length < this.g.length * 12) this.moves.push(0);
      const all = new THREE.InterleavedBuffer(Float32Array.from(this.moves), 12);
      g.setAttribute('aPivot', new THREE.InterleavedBufferAttribute(all, 4, 0));
      g.setAttribute('aSwing', new THREE.InterleavedBufferAttribute(all, 4, 4));
      g.setAttribute('aRound', new THREE.InterleavedBufferAttribute(all, 4, 8));
    }
    return g;
  }
}
