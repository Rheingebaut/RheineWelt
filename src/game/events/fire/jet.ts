// The jet as one sees it: streaks of water between the bits that fly (monitor.ts), closer at the nozzle, torn open further out,
// lit by the lamps on the basket and by the fire they fall into. One draw call.
import * as THREE from 'three';
import type { FireValues } from './church-look';
import { DROPS, type Monitor } from './monitor';

/** Streaks between two bits. */
const EACH = 10;

const VERTEX = /* glsl */ `
attribute vec4 from; attribute vec4 to; attribute vec4 seed; // xyz place, w age; seed: 0 … 1 each
uniform float cfShown; uniform vec3 wxLit; uniform vec3 fireAt; uniform float fireHot;
varying vec2 vQ; varying float vA; varying vec3 vC; varying float vMist;
void main() {
  vec3 p = mix( from.xyz, to.xyz, seed.x );
  float age = mix( from.w, to.w, seed.x );
  vec3 way = to.xyz - from.xyz; float len = length( way );
  bool fuzz = seed.w > 0.8;
  float open = 0.05 + 0.34 * age + 0.12 * age * age;
  vec3 off = vec3( seed.y - 0.5, seed.z - 0.5, fract( seed.w * 7.3 ) - 0.5 ) * open * 2.0;
  p += off; p.y -= abs( off.x ) * age * 0.5;
  vec4 v = viewMatrix * vec4( p, 1.0 );
  vec3 d = ( viewMatrix * vec4( way, 0.0 ) ).xyz;
  vec2 along = length( d.xy ) > 0.0001 ? normalize( d.xy ) : vec2( 0.0, 1.0 );
  float wide = max( fuzz ? 0.4 + 0.85 * age : 0.11 + 0.1 * age, - v.z * 0.0012 );
  float high = fuzz ? wide * 1.3 : len * ( 0.75 + 0.5 * seed.y );
  // to the right of its way: the other side round, the sheet shows its back and is not drawn
  v.xy += along * position.y * high + vec2( along.y, -along.x ) * position.x * wide;
  vQ = position.xy * 2.0; vMist = fuzz ? 1.0 : 0.0;
  bool dead = from.w < 0.0 || to.w < 0.0 || len > 6.0;
  float near = smoothstep( 1.0, 3.0, - v.z );
  vA = dead ? 0.0 : ( fuzz ? 0.2 : 0.85 / ( 1.0 + 0.3 * age ) ) * near;
  float glow = fireHot * exp( - distance( p, fireAt ) / 17.0 );
  vC = max( wxLit * 0.95, vec3( 0.8, 0.88, 0.98 ) * cfShown ) + vec3( 1.0, 0.42, 0.13 ) * glow * 1.6 * cfShown + vec3( 0.45, 0.52, 0.62 ) * cfShown * exp( - age * 1.4 );
  gl_Position = vA < 0.004 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * v;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vQ; varying float vA; varying vec3 vC; varying float vMist;
void main() {
  float streak = smoothstep( 1.0, 0.1, abs( vQ.x ) ) * smoothstep( 1.0, 0.55, abs( vQ.y ) );
  gl_FragColor = vec4( vC, vA * mix( streak, smoothstep( 1.0, 0.0, length( vQ ) ), vMist ) ); // mist is round, or its corners show
}`;

export class Jet {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private from: THREE.InstancedBufferAttribute;
  private to: THREE.InstancedBufferAttribute;
  readonly fireAt = { value: new THREE.Vector3() };
  readonly fireHot = { value: 0 };

  constructor(values: FireValues, wxLit: THREE.IUniform) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    const n = DROPS * EACH;
    this.from = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-1), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.to = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-1), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seed[i] = (Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
    for (let i = 0; i < n * 4; i++) seed[i] = Math.abs(seed[i]!);
    g.setAttribute('from', this.from);
    g.setAttribute('to', this.to);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = n;
    const uniforms = { cfShown: values.shown, wxLit, fireAt: this.fireAt, fireHot: this.fireHot };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'fire jet', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true, depthWrite: false }));
    this.mesh.name = 'fire jet';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 24;
    this.mesh.userData.shadow = 'none';
  }

  /** `mouth`: the newest bit is drawn back to it, so that the water begins at the nozzle. */
  update(m: Monitor, mouth: THREE.Vector3): void {
    const [a, b] = [this.from.array as Float32Array, this.to.array as Float32Array];
    for (let i = 0; i < DROPS; i++) {
      const d = m.drops[i]!;
      const next = m.drops[(i + 1) % DROPS]!; // left a moment later
      const last = i === m.newest;
      for (let k = 0; k < EACH; k++) {
        const o = (i * EACH + k) * 4;
        a[o] = d.x;
        a[o + 1] = d.y;
        a[o + 2] = d.z;
        a[o + 3] = d.age;
        b[o] = last ? mouth.x : next.x;
        b[o + 1] = last ? mouth.y : next.y;
        b[o + 2] = last ? mouth.z : next.z;
        b[o + 3] = last ? (m.open && d.age >= 0 && d.age < 0.2 ? 0 : -1) : next.age;
      }
    }
    this.from.needsUpdate = true;
    this.to.needsUpdate = true;
  }
}
