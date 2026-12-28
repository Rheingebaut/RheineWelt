// Flames of torches and of the great fire: sheets that turn to the eye, all in one drawing. No light of their own.
import * as THREE from 'three';
import { dark, NIGHT_EXPOSURE } from '../../../world/night/dark';

const VERTEX = `
attribute vec4 aAt; attribute vec3 aAs; // place and noise; width, height, how it leans
varying vec2 vQ; varying float vSeed;
void main() {
  vec3 right = normalize(vec3(viewMatrix[0].x, 0., viewMatrix[2].x));
  vQ = vec2(position.x * 2., position.y); vSeed = aAt.w;
  vec3 p = aAt.xyz + right * (position.x * aAs.x + aAs.z * position.y * position.y) + vec3(0., position.y * aAs.y, 0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAGMENT = `
varying vec2 vQ; varying float vSeed; uniform float time; uniform float bright;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.55); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
void main() {
  float y = vQ.y, t = time * 1.7 + vSeed * 23.;
  float a = n2(vec2(vQ.x * 2.1 + vSeed * 7., y * 2.3 - t)), b = n2(vec2(vQ.x * 5.3, y * 5. - t * 1.6 + vSeed * 3.)), c = n2(vec2(vQ.x * 12., y * 10. - t * 2.3));
  float n = a * .55 + b * .3 + c * .15;
  float x = vQ.x + (a - .5) * 1.3 * y + (b - .5) * .5 * y;
  float wide = .78 * sqrt(max(0., 1. - y)) * (.4 + .6 * smoothstep(0., .16, y));
  float body = 1. - smoothstep(.3, 1., abs(x) / max(.02, wide * (.45 + 1.05 * n)));
  float shape = body * smoothstep(1.05, .4, y + (.52 - n) * 1.15) * smoothstep(0., .05, y);
  if (shape < .01) discard;
  float heat = clamp(shape * 1.2 - y * .6 + (n - .5) * .5, 0., 1.);
  vec3 k = mix(vec3(.8, .05, .004), vec3(1., .24, .02), smoothstep(.05, .45, heat));
  k = mix(k, vec3(1., .52, .1), smoothstep(.55, 1., heat));
  gl_FragColor = vec4(k * bright * (.3 + .9 * heat), shape);
}`;

export interface Flame {
  x: number;
  y: number;
  z: number;
  wide: number;
  high: number;
  lean?: number;
  seed: number;
}

export class Flames {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private at: THREE.InstancedBufferAttribute;
  private as: THREE.InstancedBufferAttribute;

  constructor(readonly room: number, name: string, private strength = 1.7) {
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('aAt', (this.at = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4)));
    g.setAttribute('aAs', (this.as = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { time: { value: 0 }, bright: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 22;
    this.mesh.userData.shadow = 'none';
  }

  update(dt: number, list: readonly Flame[]): void {
    const n = Math.min(this.room, list.length);
    for (let i = 0; i < n; i++) {
      const f = list[i]!;
      this.at.setXYZW(i, f.x, f.y, f.z, f.seed);
      this.as.setXYZ(i, f.wide, f.high, f.lean ?? 0);
    }
    this.at.needsUpdate = this.as.needsUpdate = true;
    this.mesh.geometry.instanceCount = n;
    const u = this.mesh.material.uniforms;
    u.time!.value = (u.time!.value + dt) % 1000;
    u.bright!.value = this.strength / (1 + (NIGHT_EXPOSURE - 1) * dark.open);
  }

  drop(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
