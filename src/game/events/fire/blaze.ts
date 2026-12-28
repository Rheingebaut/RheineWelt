// Flames, sparks and the column of smoke over the roof. Every flame and every cloud has its fixed place on the roof and lives by
// the clock in the shader; the processor only sets the heat of ten sectors. One draw call each.
import * as THREE from 'three';
import { SECTOR_AT, type FireValues } from './church-look';
import { SECTORS, roofPoint } from './place';

const FLAMES = 230;
const CLOUDS = 260;
const SPARKS = 420;

const HEAD = /* glsl */ `
uniform float cfHeat[${SECTORS}]; uniform float cfTime; uniform float cfShown; uniform vec2 wind;
attribute vec4 leaf; // where on the roof, w its own number 0 … 1
${SECTOR_AT}
float h11( float n ) { return fract( sin( n * 91.345 ) * 4731.13 ); }`;

const FLAME_V = /* glsl */ `
${HEAD}
varying vec2 vQ; varying float vSeed; varying float vHot;
void main() {
  float heat = sectorAt( cfHeat, leaf.xyz );
  // each comes and goes in its own beat; the more heat, the more of them stand
  float beat = 0.72 + 0.28 * sin( cfTime * ( 1.1 + leaf.w ) + leaf.w * 40.0 );
  float here = smoothstep( leaf.w * 0.75, leaf.w * 0.75 + 0.25, heat );
  float high = ( 3.0 + 8.5 * h11( leaf.w * 7.0 ) * h11( leaf.w * 7.0 ) ) * ( 0.35 + 0.75 * heat ) * beat * here;
  float wide = ( 2.2 + 2.6 * h11( leaf.w * 3.0 ) ) * ( 0.5 + 0.5 * here );
  vec3 mid = ( modelMatrix * vec4( leaf.xyz, 1.0 ) ).xyz;
  vec3 right = normalize( vec3( viewMatrix[0].x, 0.0, viewMatrix[2].x ) );
  vQ = vec2( position.x * 2.0, position.y ); vSeed = leaf.w; vHot = heat;
  vec3 p = mid + right * position.x * wide + vec3( 0.0, position.y * high - 0.7, 0.0 );
  p.xz += wind * position.y * position.y * high * 0.16;
  // tested a little nearer than it stands: no straight edge where the sheet goes into the roof
  vec4 v = viewMatrix * vec4( p, 1.0 ), near = projectionMatrix * vec4( v.xy, min( v.z + 2.6, -0.3 ), 1.0 );
  gl_Position = projectionMatrix * v;
  gl_Position.z = near.z / near.w * gl_Position.w;
  if ( here < 0.01 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
}`;
const FLAME_F = /* glsl */ `
varying vec2 vQ; varying float vSeed; varying float vHot; uniform float cfTime; uniform float cfShown;
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  float y = vQ.y, t = cfTime * 1.15 + vSeed * 57.0;
  float n = vn( vec2( vQ.x * 1.7 + vSeed * 9.0, y * 2.4 - t ) ) * 0.55 + vn( vec2( vQ.x * 3.9 - vSeed * 5.0, y * 5.2 - t * 1.7 ) ) * 0.3 + vn( vec2( vQ.x * 9.0, y * 11.0 - t * 2.6 ) ) * 0.15;
  float x = vQ.x + ( n - 0.5 ) * 1.5 * y + 0.16 * sin( t * 0.8 + y * 3.4 ) * y;
  float wide = 0.72 * ( 1.0 - y * 0.92 );
  float body = 1.0 - smoothstep( 0.2, 1.0, abs( x ) / ( wide * ( 0.45 + 1.05 * n ) ) );
  float a = body * smoothstep( 1.0, 0.4, y + ( 0.55 - n ) * 1.1 ) * smoothstep( 0.0, 0.2, y );
  if ( a < 0.01 ) discard;
  float heat = clamp( a * 1.3 - y * 0.75, 0.0, 1.0 );
  vec3 c = mix( vec3( 0.95, 0.13, 0.012 ), vec3( 1.0, 0.36, 0.045 ), smoothstep( 0.03, 0.4, heat ) );
  c = mix( c, vec3( 1.0, 0.54, 0.12 ), smoothstep( 0.5, 1.0, heat ) );
  gl_FragColor = vec4( c * cfShown * ( 0.42 + 0.85 * heat ), a * 0.72 );
}`;

const SMOKE_V = /* glsl */ `
${HEAD}
varying vec2 vQ; varying float vA; varying vec3 vC; varying float vS;
uniform vec3 wxLit; uniform float cfSmoke;
void main() {
  float life = 15.0 + 9.0 * h11( leaf.w * 5.0 );
  float turn = cfTime / life + leaf.w * 7.0, age = fract( turn );
  vec3 from = leaf.xyz;
  float heat = sectorAt( cfHeat, from );
  float s = age * life;
  float rise = ( 1.0 - exp( - s * 0.16 ) ) * 62.0 + s * 2.6;
  vec3 mid = ( modelMatrix * vec4( mix( from, vec3( 0.0, from.y, from.z * 0.75 ), min( 1.0, age * 2.5 ) * 0.5 ), 1.0 ) ).xyz;
  mid.y += rise + 1.5;
  mid.xz += wind * ( s * s * 0.17 + s * 1.3 );
  mid.xz += ( vec2( h11( leaf.w + floor( turn ) ), h11( leaf.w * 2.0 + floor( turn ) ) ) - 0.5 ) * rise * 0.2;
  float size = 5.0 + 30.0 * pow( age, 0.7 );
  float a = h11( leaf.w * 11.0 ) * 6.283 + s * 0.07 * ( leaf.w - 0.5 ), c = cos( a ), d = sin( a );
  vec2 q = position.xy; vQ = q * 2.0; vS = leaf.w * 13.0;
  q = vec2( q.x * c - q.y * d, q.x * d + q.y * c ) * size;
  vec3 right = vec3( viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x ), up = vec3( viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y );
  float strong = max( heat, cfSmoke );
  vA = strong * smoothstep( 0.0, 0.05, age ) * pow( 1.0 - age, 1.1 ) * 0.8;
  // lit from below by the fire; steam from wet embers is paler
  float under = ( 0.55 + 0.45 * smoothstep( 0.5, -0.5, q.y / size ) ) * exp( - rise / 17.0 );
  // near the fire it glows, higher up it is black against the sky's last light
  vC = wxLit * mix( 0.45, 0.07, heat ) + vec3( 1.0, 0.25, 0.04 ) * under * heat * 0.8 * cfShown;
  gl_Position = vA < 0.004 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( mid + right * q.x + up * q.y, 1.0 );
}`;
const SMOKE_F = /* glsl */ `
varying vec2 vQ; varying float vA; varying vec3 vC; varying float vS;
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  float r = length( vQ ); if ( r > 1.0 ) discard;
  float n = vn( vQ * 1.9 + vS ) * 0.5 + vn( vQ * 4.3 - vS * 2.0 ) * 0.3 + vn( vQ * 9.1 + vS * 3.0 ) * 0.2;
  float a = vA * smoothstep( 0.95, 0.1, r + ( n - 0.5 ) * 1.5 ) * smoothstep( 1.0, 0.8, r );
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( vC * ( 0.25 + 1.5 * n * n ), a );
}`;

const SPARK_V = /* glsl */ `
${HEAD}
varying float vA; varying vec2 vQ;
void main() {
  float life = 3.0 + 4.5 * h11( leaf.w * 5.0 );
  float turn = cfTime / life + leaf.w * 7.0, age = fract( turn ), n = floor( turn ) + leaf.w * 100.0;
  float heat = sectorAt( cfHeat, leaf.xyz ), s = age * life;
  vec3 mid = ( modelMatrix * vec4( leaf.xyz, 1.0 ) ).xyz;
  mid.y += s * ( 5.5 + 5.0 * h11( n ) ) - s * s * 0.45;
  mid.xz += wind * s * ( 1.2 + 1.6 * h11( n * 1.7 ) ) + 1.4 * vec2( sin( s * 2.3 + n ), cos( s * 1.9 + n * 2.0 ) ) * age * 2.0;
  vA = step( h11( n * 3.1 ), heat ) * ( 1.0 - age ) * ( 0.6 + 0.4 * sin( cfTime * 20.0 + n ) );
  vec4 v = viewMatrix * vec4( mid, 1.0 );
  // never thinner than a pixel or so
  float size = max( 0.16, - v.z * 0.0021 );
  v.xy += position.xy * size * vec2( 1.0, 1.7 );
  vQ = position.xy * 2.0;
  gl_Position = vA < 0.01 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * v;
}`;
const SPARK_F = /* glsl */ `
varying float vA; varying vec2 vQ; uniform float cfShown;
void main() { gl_FragColor = vec4( vec3( 1.0, 0.42, 0.09 ) * 3.4 * cfShown * vA * smoothstep( 1.0, 0.2, length( vQ ) ), 1.0 ); }`;

/** Small repeatable numbers: the fire looks the same after every start. */
function numbers(seed: number): () => number {
  let a = seed;
  return () => ((a = (a * 16807) % 2147483647) % 100000) / 100000;
}

function leaves(count: number, seed: number, high: (r: number) => number, inwards: number): THREE.InstancedBufferGeometry {
  const r = numbers(seed);
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  const at = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = roofPoint(i % SECTORS, r(), high(r()));
    at.set([x * inwards, y, z, r()], i * 4);
  }
  g.setAttribute('leaf', new THREE.InstancedBufferAttribute(at, 4));
  g.instanceCount = count;
  return g;
}

export class Blaze {
  readonly group = new THREE.Group();
  /** Metres a second the smoke is carried, x and z. */
  readonly wind = { value: new THREE.Vector2(1.5, 0.35) };
  /** Smoke and steam without flames, 0 … 1. */
  readonly smoulder = { value: 0 };

  constructor(values: FireValues, wx: { wxLit: THREE.IUniform }) {
    const uniforms = { cfHeat: values.heat, cfTime: values.time, cfShown: values.shown, wind: this.wind, cfSmoke: this.smoulder, wxLit: wx.wxLit };
    const add = (name: string, g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, order: number, blending: THREE.Blending = THREE.NormalBlending): void => {
      const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, blending }));
      mesh.name = name;
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      mesh.userData.shadow = 'none';
      this.group.add(mesh);
    };
    const flames = leaves(FLAMES, 41, (r) => Math.sqrt(r) * 0.98, 0.97);
    // a flame stands on its place, a cloud has it in its middle
    flames.setAttribute('position', new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).getAttribute('position'));
    add('church smoke', leaves(CLOUDS, 77, (r) => 0.35 + 0.6 * r, 0.8), SMOKE_V, SMOKE_F, 20);
    add('church flames', flames, FLAME_V, FLAME_F, 22);
    add('church sparks', leaves(SPARKS, 13, (r) => 0.3 + 0.7 * r, 0.8), SPARK_V, SPARK_F, 23, THREE.AdditiveBlending);
  }
}
