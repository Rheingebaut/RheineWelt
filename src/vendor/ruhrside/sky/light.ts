// Colours of the sky and of the clouds by the height of the sun, and how clouds are lit in the sky's shader. See ../README.md.
import * as THREE from 'three';
import { between, clamp, mix } from '../sums';
import { CLOUDS_AT } from './shaders';

type Rgb = readonly [number, number, number];
interface Row { el: number; zenith: Rgb; horizon: Rgb; warm: Rgb; rose: Rgb; glow: Rgb; cloud: Rgb }
/** By the sun's height in degrees: over us, all round, towards the sun, a rose band above that, round the sun, sunlight on clouds. */
const HOURS: readonly Row[] = [
  { el: -16, zenith: [0.006, 0.012, 0.032], horizon: [0.042, 0.045, 0.052], warm: [0.05, 0.047, 0.046], rose: [0, 0, 0], glow: [0, 0, 0], cloud: [0, 0, 0] },
  { el: -8, zenith: [0.012, 0.037, 0.092], horizon: [0.056, 0.082, 0.128], warm: [0.55, 0.21, 0.04], rose: [0, 0.016, 0.004], glow: [0, 0, 0], cloud: [0.02, 0.009, 0.006] },
  { el: -3, zenith: [0.035, 0.092, 0.215], horizon: [0.145, 0.19, 0.26], warm: [1.15, 0.43, 0.055], rose: [0.03, 0.045, 0.012], glow: [0.4, 0.18, 0.05], cloud: [0.95, 0.33, 0.12] },
  { el: 1, zenith: [0.08, 0.175, 0.385], horizon: [0.275, 0.325, 0.41], warm: [1.2, 0.52, 0.09], rose: [0.045, 0.05, 0.015], glow: [1.8, 0.82, 0.2], cloud: [1.9, 0.82, 0.3] },
  { el: 3, zenith: [0.09, 0.2, 0.44], horizon: [0.32, 0.385, 0.48], warm: [0.85, 0.51, 0.16], rose: [0.01, 0.015, 0.005], glow: [1.5, 0.87, 0.26], cloud: [1.95, 1.08, 0.5] },
  { el: 6, zenith: [0.1, 0.235, 0.52], horizon: [0.36, 0.43, 0.53], warm: [0.73, 0.52, 0.25], rose: [0, 0, 0], glow: [1.15, 0.82, 0.36], cloud: [1.95, 1.35, 0.82] },
  { el: 17.2, zenith: [0.08, 0.235, 0.64], horizon: [0.58, 0.7, 0.84], warm: [0.82, 0.8, 0.74], rose: [0, 0, 0], glow: [1.5, 1.2, 0.8], cloud: [2.1, 1.66, 1.2] },
  { el: 35, zenith: [0.065, 0.22, 0.7], horizon: [0.6, 0.74, 0.91], warm: [0.62, 0.74, 0.86], rose: [0, 0, 0], glow: [1.2, 1.1, 0.95], cloud: [2.1, 1.95, 1.75] },
];
const PARTS = ['zenith', 'horizon', 'warm', 'rose', 'glow', 'cloud'] as const;
export type HourColours = Record<(typeof PARTS)[number], THREE.Color>;

/** The table between two rows. */
export function hourColours(el: number): HourColours {
  let n = 0;
  while (n < HOURS.length - 2 && el > HOURS[n + 1]!.el) n++;
  const [a, b] = [HOURS[n]!, HOURS[n + 1]!];
  const k = clamp((el - a.el) / (b.el - a.el), 0, 1);
  return Object.fromEntries(PARTS.map((p) => [p, new THREE.Color().setRGB(mix(a[p][0], b[p][0], k), mix(a[p][1], b[p][1], k), mix(a[p][2], b[p][2], k), THREE.LinearSRGBColorSpace)])) as HourColours;
}

export const lum = (c: { r: number; g: number; b: number }): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Share of these colours in the sky itself: all of it while the sun is low or just gone, none at high noon and in the night. */
export const lateShare = (el: number): number => between(-13, -8, el) * (1 - between(9, 20, el));

/** By the sun's height: how much sunlight veils of ice send on, under few clouds and under many. */
const VEIL: readonly Rgb[] = [[-5, 1.5, 1.9], [-2, 1.2, 0.9], [0, 1.25, 1.4], [3, 1.55, 1.55], [12, 1.7, 2.45], [20, 1, 3.3], [33, 1, 3.5]];

/** `cover` of the clouds' map for a sky that is covered so far, 0 … 1. */
export const coverOf = (c: number): number => 0.2 + 0.5 * c + 0.3 * c ** 3;
/** How closed the sky is for the light. */
export const closedOf = (c: number): number => between(0.2, 1, c);
export const thickOf = (c: number): number => mix(1500, 1000, closedOf(c));

export function cloudUniforms(): Record<'uZenith' | 'uHorizon' | 'uWarm' | 'uRose' | 'uGlow' | 'uCloudSun' | 'uCloudSky', { value: THREE.Color }> & Record<'uCloudAir' | 'uVeil', { value: THREE.Vector4 }> &
  Record<'uLightDir' | 'uSunDirS', { value: THREE.Vector3 }> & Record<'uLate' | 'uEven' | 'uEnv' | 'uSkyLevel' | 'uMist', { value: number }> {
  const c = (): { value: THREE.Color } => ({ value: new THREE.Color(0, 0, 0) });
  return {
    uZenith: c(), uHorizon: c(), uWarm: c(), uRose: c(), uGlow: c(), uCloudSun: c(), uCloudSky: c(), uCloudAir: { value: new THREE.Vector4() }, uVeil: { value: new THREE.Vector4() },
    uLightDir: { value: new THREE.Vector3(0, 1, 0) }, uSunDirS: { value: new THREE.Vector3(0, 1, 0) }, uLate: { value: 0 }, uEven: { value: 0 }, uEnv: { value: 0 }, uSkyLevel: { value: 1 }, uMist: { value: 0 },
  };
}

const tmp = new THREE.Color();
const grey = (r: number, g: number, b: number): THREE.Color => tmp.setRGB(r, g, b, THREE.LinearSRGBColorSpace);

/**
 * Sets the colours. `el`: height of the sun; `covered` 0 … 1; `ceiling`: light of a closed sky; `level`: how bright this
 * game's sky is against the table; `sun`, `moon`: where they stand.
 */
export function lightClouds(u: ReturnType<typeof cloudUniforms>, el: number, covered: number, ceiling: THREE.Color, level: number, sun: THREE.Vector3, moon: THREE.Vector3): void {
  const h = hourColours(el);
  const cover = coverOf(covered);
  const n = closedOf(covered);
  const night = 1 - between(-10, -3, el);
  for (const c of Object.values(h)) c.multiplyScalar(level);
  u.uZenith.value.copy(h.zenith);
  u.uHorizon.value.copy(h.horizon);
  u.uWarm.value.copy(h.warm);
  u.uRose.value.copy(h.rose);
  u.uGlow.value.copy(h.glow);
  u.uLate.value = lateShare(el);
  u.uSunDirS.value.copy(sun);
  const dark = el < -8;
  u.uLightDir.value.copy(dark ? moon : sun);
  u.uLightDir.value.y = Math.max(u.uLightDir.value.y, -0.06);
  u.uLightDir.value.normalize();

  const lit = u.uCloudSun.value.copy(h.cloud).lerp(tmp.copy(ceiling).multiplyScalar(0.8), n);
  if (dark) lit.add(grey(0.014, 0.017, 0.025).multiplyScalar(between(-8, -12, el) * level * (1 - n)));
  const sky = u.uCloudSky.value.copy(h.zenith).lerp(h.horizon, 0.6).multiplyScalar(0.95 - 0.5 * night)
    .lerp(tmp.copy(ceiling).multiplyScalar(1.45), n)
    .add(grey(0.013, 0.0095, 0.007).multiplyScalar(night * level * (1 - n)));

  const b = 1 - between(0.5, 0.8, cover);
  const x = between(0.25, 0.5, cover);
  const S = 1 - between(-3, 1.5, el);
  const C = between(5, 24, el);
  const w = 1 - between(-9, -7, el);
  const T = between(0, 0.25, 1 - b);
  const o = Math.max(1, VEIL.findIndex((e, i) => el < e[0] || i === VEIL.length - 1));
  const [k, a] = [VEIL[o - 1]!, VEIL[o]!];
  const j = clamp((el - k[0]) / (a[0] - k[0]), 0, 1);
  const veil = mix(mix(k[1], a[1], j), mix(k[2], a[2], j), x);
  u.uVeil.value.set(lit.r, mix(lit.g, lit.r, mix(0.15, 0.3, between(-5, 0, el)) * b * (1 - between(3, 15, el))), lit.b, mix(1, mix(veil, 0.85 - 0.08 * x, night), b));
  u.uEven.value = b * mix(0.013, 0.037, x);
  lit.lerp(grey(1, mix(1.06, 1, C), mix(0.8, 1, C)).multiplyScalar(lum(lit)), mix(0.32 - 0.16 * S, 0.4, C) * b * (1 - w)).multiplyScalar(
    mix(1, mix(mix(0.4 + 0.05 * S, 0.63, C) * (1 + mix(0.9 - 0.5 * S, 0.15, between(3, 10, el)) * x * (1 - T)) * between(-5, -1.5, el) * (1 - 0.35 * T), 1.35, w), b),
  );
  const P = mix(0.66, 0.45, C) * (1 - 0.6 * S) * (1 - 0.6 * x) * (1 - night);
  const air = b * mix(mix(mix(1.75, 1.45, between(-2.5, 7, el)), 1, between(5, 28, el)) * (1 - mix(0.1, 0.25, C) * x), 0.85 - 0.15 * x, night);
  const of = (v: number, t: number): number => air * mix(v, t * lum(sky), P);
  u.uCloudAir.value.set(of(sky.r, 1.02), of(sky.g, 0.985), of(sky.b, 1.09), b * mix(1, 0.35, night));
  sky.lerp(grey(0.98, 1.01, 1.06).multiplyScalar(lum(sky)), 0.75 * b * (1 - night) * (1 - between(9, 22, el))).multiplyScalar(mix(1, mix(0.85, 1.5 - 0.15 * x, night), b));
}

/** For the shader of the sky: `lateSky` lays the colours of the hour over a sky, `overcast` the clouds. `d` is the direction. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith, uHorizon, uWarm, uRose, uGlow, uCloudSun, uCloudSky, uLightDir, uSunDirS;
uniform vec4 uCloudAir, uVeil; // light of the sky on the heaps of an open sky, a: how open it is; sunlight on veils of ice, a: how much of the clouds' light the town gets
uniform float uLate, uEven, uEnv, uSkyLevel, uMist; // uEnv 1: it is drawn as the light it gives
${CLOUDS_AT}
// how much light drops of fog send where, by the cosine: 21 times the mean at 5 degrees, 4 at 20, next to nothing across
float drops(float u) { float a = 1.98109 - 1.981 * u, b = 1.32138 - 1.1338 * u; return 0.0097 / (a * sqrt(a)) + 0.02395 * (1.0 + 23.4 * u * u) / (b * sqrt(b)); }
vec3 lateSky(vec3 was, vec3 d) {
  if (uLate <= 0.0) return was;
  float up = max(d.y, 0.0), s = max(dot(d, uSunDirS), 0.0), side = dot(d, normalize(vec3(uSunDirS.x, 0.0, uSunDirS.z) + 1e-5)), warm = max(side, 0.0), low = exp(-up * 5.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-up * 3.4));
  // before sunrise and after sunset: a glowing band where the sun is, rose above it and, over the shadow of the earth, opposite
  float bandUp = (up - 0.2) * 5.0, bandOpp = (up - 0.15) * 9.0;
  c = mix(c, uWarm, low * warm * warm * (0.35 + 0.65 * warm * warm));
  c += uRose * (exp(-bandUp * bandUp) * warm * 0.8 + exp(-bandOpp * bandOpp) * max(-side, 0.0) * 0.55);
  c += uGlow * (0.16 * pow(s, 6.0) * (0.3 + 0.7 * low) + 0.3 * pow(s, 40.0) + 0.7 * pow(s, 500.0));
  return mix(was, c * uSkyLevel, uLate);
}
vec3 overcast(vec3 c, vec3 d) {
  if (d.y <= 0.0) return c;
  c /= uSkyLevel;
  float up = d.y;
  vec4 m = cloudsAt(d);
  float l = dot(d, uLightDir), l2 = max(l, 0.0) * max(l, 0.0), rim = l2 * l2 * l2 * l2, thin = 1.0 - m.b;
  float far = exp(-up * mix(13.0, 7.0, uMist)); // clouds far off lie behind the haze
  // high veils: what is dense is grey. The sun reaches them longest: while it is low (late) they glow warmer than all else, and thin ones paler, or the blue behind would make them violet
  float late = smoothstep(-0.2, -0.1, uSunDirS.y) * (1.0 - smoothstep(0.0, 0.075, uSunDirS.y));
  c = mix(c, uVeil.rgb * (0.45 + 0.5 * rim) * mix(vec3(1.0 - 0.4 * m.a), mix(vec3(1.32, 1.57, 3.3), vec3(1.8, 1.2, 1.3), smoothstep(0.2, 0.8, m.a)), late) + uCloudSky * mix(0.5, 0.3, late), m.a * 0.65 * (1.0 - far));
  // where a cloud sends sunlight that has been bounced about in it: most to where the sun is, least across (under a closed sky less of either). What is thin glows round the sun with light that has met one drop only
  float lit = m.r / max(m.b, 0.01), many = mix(0.78 + 0.5 * l2 * l2 + 1.6 * rim * rim * thin, (0.85 + (0.47 * l + 0.55 * l * l) * smoothstep(0.05, 0.6, lit) * mix(0.45, 1.0, smoothstep(0.0, 0.5, thin))) * (1.0 - 0.6 * thin * (1.0 - l2 * l2 * smoothstep(0.0, 0.1, uLightDir.y))), uCloudAir.a), once = -mix(0.06, 0.4, smoothstep(-0.02, 0.1, uLightDir.y)) * uCloudAir.a * min(drops(l), 14.0) * thin * log(max(thin, 0.004)) * smoothstep(0.0, 0.1, thin) * min(1.5 * lit, 1.0);
  float air; vec3 sun;
  if (uEnv > 0.5) { // (the town gets the light of all they send, not what the film makes of it)
    air = mix(uVeil.a, 0.65, uCloudAir.a); sun = uVeil.rgb * uVeil.a * mix(1.0, 0.2, uCloudAir.a);
  } else {
    air = 1.0 - 0.5 * smoothstep(0.2, 1.0, lit) * smoothstep(0.35, 0.9, 1.0 - uCloudSun.b / max(uCloudSun.r, 1e-4)) * uCloudAir.a; // what faces a red sun faces the warm sky round it as well, and little of the blue
    sun = mix(vec3(dot(uCloudSun, vec3(0.2126, 0.7152, 0.0722))) * mix(vec3(0.91, 1.01, 1.17), vec3(0.96, 1.02, 0.96), smoothstep(-0.05, 0.01, uSunDirS.y)), uCloudSun, mix(1.0, smoothstep(0.0, 0.6, lit), uCloudAir.a)); // what has gone through much cloud has lost its colour, and is as blue as the air once the sun has set
  }
  vec3 cc = sun * (m.r * many + once) + air * (uCloudAir.rgb * mix(m.g, m.b, mix(0.25, 0.4, smoothstep(0.1, 0.4, uLightDir.y))) + uCloudSky * m.g * (1.0 - uCloudAir.a));
  cc.g += (0.28 * thin * max(cc.r - cc.g, 0.0) + 0.7 * max(min(cc.r, cc.b) - cc.g, 0.0)) * uCloudAir.a; // no violet: thin orange before blue is golden, and where salmon turns into blue-grey lies grey
  c = mix(c, c * (1.0 - m.b) + mix(cc, c * m.b, far), smoothstep(0.0, 0.14, d.y));
  c += 0.17 * max(min(c.r, c.b) - c.g, 0.0) * smoothstep(0.0, 0.2, m.a + m.b) * vec3(-1.0, 1.0, -1.0);
  if (uEnv > 0.5) c += uVeil.rgb * uVeil.a * uEven;
  return c * uSkyLevel;
}
`;
