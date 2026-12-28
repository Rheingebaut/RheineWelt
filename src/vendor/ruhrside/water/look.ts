// Material and picture of the white water, from ruhrside.com (see ../README.md). A `MeshStandardMaterial` with their
// shaders in it, so that sun, sky, shadows and haze are those of the game.
import * as THREE from 'three';
import { LOOK, SWELL, WAKE_LOOK } from './shaders';

/** One lap of the picture of small waves, pixels. */
const SIZE = 256;

function mulberry(seed: number): () => number {
  let n = seed;
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let r = Math.imul(n ^ (n >>> 15), 1 | n);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Red, green: slope of the waves; blue: their height; alpha: the web of foam. It goes on without a seam. */
export function wavePixels(): Uint8Array {
  const rnd = mulberry(4711);
  const out = new Uint8Array(SIZE * SIZE * 4);
  const wave = Float32Array.from({ length: SIZE }, (_, t) => Math.sin((t / SIZE) * Math.PI * 2));
  const [sx, sz, high] = [new Float32Array(SIZE * SIZE), new Float32Array(SIZE * SIZE), new Float32Array(SIZE * SIZE)];
  for (let t = 0; t < 36; t++) {
    const long = 2 + 26 * (t / 36) ** 1.5;
    const a = t % 2 ? (rnd() - 0.5) * 1.6 : rnd() * Math.PI * 2;
    const [c, l] = [Math.round(Math.cos(a) * long), Math.round(Math.sin(a) * long)];
    const u = (Math.hypot(c, l) || 1) ** -1.35;
    const d = Math.floor(rnd() * SIZE);
    for (let y = 0, i = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++, i++) {
        const s = c * x + l * y + d;
        const f = wave[(s + SIZE / 4) & 255]! * u;
        high[i]! += wave[s & 255]! * u;
        sx[i]! += f * c;
        sz[i]! += f * l;
      }
    }
  }
  const mean = (v: Float32Array): number => Math.sqrt(v.reduce((sum, w) => sum + w * w, 0) / v.length);
  const s = (0.26 / Math.hypot(mean(sx), mean(sz))) * Math.SQRT2;
  const h = 0.22 / mean(high);
  const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
  const cells = [9, 21].map((n) => ({ n, at: Float32Array.from({ length: n * n * 2 }, () => rnd()) }));
  const web = ({ n, at }: (typeof cells)[number], x: number, y: number): number => {
    const [i, a] = [x * n, y * n];
    const [o, p] = [Math.floor(i), Math.floor(a)];
    let [c, l] = [9, 9];
    for (let q = p - 1; q <= p + 1; q++) {
      for (let r = o - 1; r <= o + 1; r++) {
        const k = (((q + n) % n) * n + ((r + n) % n)) * 2;
        const f = (r + at[k]! - i) ** 2 + (q + at[k + 1]! - a) ** 2;
        if (f < c) [l, c] = [c, f];
        else if (f < l) l = f;
      }
    }
    return 1 - Math.min(1, (Math.sqrt(l) - Math.sqrt(c)) * 1.9);
  };
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i++) {
      const m = (x / SIZE + sx[i]! * s * 0.03 + 1) % 1;
      const q = (y / SIZE + sz[i]! * s * 0.03 + 1) % 1;
      out[i * 4] = byte(0.5 + 0.5 * sx[i]! * s);
      out[i * 4 + 1] = byte(0.5 + 0.5 * sz[i]! * s);
      out[i * 4 + 2] = byte(0.5 + high[i]! * h);
      out[i * 4 + 3] = byte(web(cells[0]!, m, q) * 0.6 + web(cells[1]!, m, q) * 0.4);
    }
  }
  return out;
}

let waves: THREE.DataTexture | null = null;
function waveTexture(): THREE.DataTexture {
  if (waves) return waves;
  waves = new THREE.DataTexture(wavePixels(), SIZE, SIZE, THREE.RGBAFormat);
  waves.name = 'waves';
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
  waves.magFilter = THREE.LinearFilter;
  waves.minFilter = THREE.LinearMipmapLinearFilter;
  waves.generateMipmaps = true;
  waves.anisotropy = 8;
  waves.needsUpdate = true;
  return waves;
}

type Uniforms = Record<string, THREE.IUniform>;

const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vWPos;
uniform sampler2D uWaves;
vec3 viewNormalToWorld(vec3 n) { return (vec4(n, 0.0) * viewMatrix).xyz; }
`;
// the sun is the first of the game's directional lights
const SUN = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
  vec3 uSunDir = viewNormalToWorld(directionalLights[0].direction);
  #else
  vec3 uSunDir = vec3(0.0, 1.0, 0.0);
  #endif
`;

function patched(name: string, uniforms: Uniforms, vertex: { head: string; place: string }, fragment: { head: string; look: string; normal: string }, slip: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -slip, polygonOffsetUnits: -slip });
  m.name = name;
  m.userData.weather = 'none'; // rain and snow do nothing to it, the haze does
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uWaves: { value: waveTexture() } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\n${vertex.head}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex.place}\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${FRAGMENT_HEAD}${fragment.head}\nvoid main() {`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${SUN}${fragment.look}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix) * (${fragment.normal}));`);
  };
  m.customProgramCacheKey = () => `ruhrside ${name}`;
  return m;
}

/** Spray and splashes. */
export const sprayMaterial = (name: string, uniforms: Uniforms, head: string, place: string): THREE.MeshStandardMaterial =>
  patched(name, uniforms, { head, place }, {
    head: 'varying vec4 vS;\nvarying vec4 vF;\nvarying vec3 vN;\nflat varying float vPart;',
    look: LOOK,
    normal: 'sThrough > 0.5 ? sN + uSunDir * 0.9 : sN',
  }, 2);

/** Their river is lighter than the game's, and it is the river itself: its waves without foam need not be seen through. */
const WAKE = WAKE_LOOK.replace('vec3(0.17, 0.25, 0.21)', 'vec3(0.1, 0.145, 0.122)').replace('smoothstep(0.003, 0.05, length(wSwell) + rough1 * 0.1)', '0.7 * smoothstep(0.003, 0.09, length(wSwell) + rough1 * 0.1)');

/** The waves behind a hull. Theirs is a part of their river; here it lies over the game's own water. */
export const wakeMaterial = (uniforms: Uniforms, head: string, place: string): THREE.MeshStandardMaterial =>
  patched('wake-of-hull', uniforms, { head: `${head}\n${SWELL}`, place }, {
    head: `uniform float uNow;\nvarying vec4 vRun, vWide;\nvarying vec3 vStir;\nvarying vec2 vLeft;\nvec2 wSwell = vec2(0.0);\n${SWELL}`,
    look: /* glsl */ `
  float uTime = uNow, wFoam = 0.0;
  vec2 p = vWPos.xz, wSlope = vec2(0.0);
  diffuseColor.rgb = vec3(0.014, 0.022, 0.018); // the game's river (src/world/surfaces.ts)
  ${WAKE}
  float sRough = mix(0.08, 0.7, wFoam);`,
    normal: 'vec3(-wSlope.x, 1.0, -wSlope.y)',
  }, 1);
