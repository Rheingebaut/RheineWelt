// Everything of the two feasts that is made of simple bodies: one lit material for all of it. The colour of a corner has a
// fourth number: how much that corner shines by itself (lantern paper, a flame in a glass).
import * as THREE from 'three';
import { toLinear } from '../shared/sculpt';

type V3 = readonly number[];
const ZERO: V3 = [0, 0, 0];
const ONE: V3 = [1, 1, 1];

export class Pieces {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private glow = 0;
  private at = new THREE.Matrix4();

  /** From here on corners shine so much (0 = not). */
  shine(glow: number): this {
    this.glow = glow;
    return this;
  }
  /** From here on everything stands here. */
  place(x = 0, y = 0, z = 0, turn: V3 = ZERO): this {
    this.at.makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2])).setPosition(x, y, z);
    return this;
  }

  add(g: THREE.BufferGeometry, paint: string, at: V3 = ZERO, turn: V3 = ZERO, size: V3 = ONE): this {
    const own = new THREE.Matrix4().compose(new THREE.Vector3(at[0], at[1], at[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(turn[0], turn[1], turn[2])), new THREE.Vector3(size[0], size[1], size[2])).premultiply(this.at);
    const flat = g.index ? g.toNonIndexed() : g;
    const normal = new THREE.Matrix3().getNormalMatrix(own);
    const [p, n] = [flat.getAttribute('position'), flat.getAttribute('normal')];
    const [r, gr, b] = toLinear(paint);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(own);
      this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(normal).normalize();
      this.n.push(v.x, v.y, v.z);
      this.c.push(r, gr, b, this.glow);
    }
    return this;
  }
  box(w: number, h: number, d: number, paint: string, at: V3 = ZERO, turn: V3 = ZERO): this {
    return this.add(new THREE.BoxGeometry(w, h, d), paint, at, turn);
  }
  ball(r: number, paint: string, at: V3 = ZERO, size: V3 = ONE, n = 10): this {
    return this.add(new THREE.SphereGeometry(r, n, Math.max(5, n - 3)), paint, at, ZERO, size);
  }
  rod(a: V3, b: V3, r: number, paint: string, sides = 6, r2 = r): this {
    const [u, v] = [new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])];
    const d = v.clone().sub(u);
    const g = new THREE.CylinderGeometry(r2, r, d.length(), sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(g, paint, u.add(v).multiplyScalar(0.5).toArray());
  }
  /** A flat outline, `thick` deep, its face towards ±z. */
  cut(points: readonly (readonly [number, number])[], thick: number, paint: string, at: V3 = ZERO, turn: V3 = ZERO, size: V3 = ONE): this {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2);
    return this.add(g, paint, at, turn, size);
  }
  lathe(points: readonly (readonly [number, number])[], paint: string, at: V3 = ZERO, turn: V3 = ZERO, size: V3 = ONE, n = 16): this {
    return this.add(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), n), paint, at, turn, size);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    g.computeBoundingSphere();
    return g;
  }
  mesh(name: string, shadow: 'both' | 'none' = 'both'): THREE.Mesh {
    const m = new THREE.Mesh(this.geometry(), piecesMaterial());
    m.name = name;
    m.userData.shadow = shadow;
    return m;
  }
}

/** Tissue with a light behind it: hot and pale round the flame, deep in colour towards the edges, with fibres and creases. The flame of every lantern sits at (0, −0.33, 0) of its own frame. */
const PAPER = `
float grain(vec3 p) { return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.55); }
float soft(vec3 p) { vec3 f = fract(p); f = f * f * (3. - 2. * f); float a = 0.;
  for (int i = 0; i < 8; i++) { vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2); vec3 w = mix(1. - f, f, o); a += w.x * w.y * w.z * grain(p + o); } return a; }
vec3 paper(vec3 c, vec3 p) {
  vec3 d = p - vec3(0., -.33, 0.);
  float near = exp(-dot(d, d) * 42.);
  float fibre = .8 + .24 * soft(p * vec3(60., 190., 60.)) + .2 * (soft(p * 26.) - .5);
  float crease = 1. - .22 * smoothstep(.46, .5, abs(fract(p.y * 9. + soft(p * 11.) * .7) - .5));
  vec3 deep = c * mix(c, vec3(1.), .08);
  return mix(deep * .62, mix(deep, vec3(1., .7, .3), .12) * 1.55, near) * fibre * crease;
}`;

/** How bright what shines is now; set once per picture. */
export const shine = { value: 0 };
let material: THREE.MeshStandardMaterial | null = null;
export function piecesMaterial(): THREE.MeshStandardMaterial {
  if (material) return material;
  material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  material.name = 'feast';
  material.onBeforeCompile = (s) => {
    s.uniforms.uShine = shine;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHere;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHere = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uShine; varying vec3 vHere;\n${PAPER}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vColor.a > 0.) diffuseColor.rgb *= .35;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vColor.a > 0.) totalEmissiveRadiance += paper(vColor.rgb, vHere) * vColor.a * uShine;');
  };
  material.customProgramCacheKey = () => 'feast';
  return material;
}

/** Numbers by chance that are the same every time. */
export function dice(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
