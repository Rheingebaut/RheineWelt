// The glass of a mirror: shows the last picture drawn for it as it looks from where the eye is now, bent like the glass, with
// drops, dust, a dark ground rim, and dimmed at night.
import * as THREE from 'three';
import { MIRRORS, type Optics } from './optics';

const VERTEX = 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAGMENT = /* glsl */ `
uniform sampler2D uShot, uGrain; uniform highp sampler2D uDeep;
uniform mat4 uWorld, uOwn; // from a place in what was drawn to where it is seen now, if it stays where it is or goes with the car
uniform vec4 uTile; // where in the shared picture: corner, size, 0 … 1
uniform vec4 uSize; // m: half the glass, half of what was drawn in its plane
uniform vec4 uMid; // m: the middle of that; on which side is outside; m as far as one's own car reaches
uniform vec2 uDepths; // near and far
uniform vec4 uBend; // wide, past
uniform vec4 uLook; // round, how much light is left, is there a picture, night
uniform vec3 uTint, uWet, uSky;
varying vec2 vAt;
vec3 hashed(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec2 inTile(vec2 q) { return uTile.xy + clamp(q * 0.5 + 0.5, 0.004, 0.996) * uTile.zw; }
vec3 behind(vec2 at) {
  vec2 q = at; float far = 0.0;
  for (int i = 0; i < 2; i++) {
    float d = texelFetch(uDeep, ivec2(inTile(q) * vec2(textureSize(uDeep, 0))), 0).r, z = uDepths.x * uDepths.y / (uDepths.y - d * (uDepths.y - uDepths.x));
    vec4 c = vec4(q, d * 2.0 - 1.0, 1.0), h;
    far = d < 0.99999 ? z / uDepths.y : 0.0; // the sky keeps its own colour
    if (z < uMid.w) h = uOwn * c; else h = uWorld * c;
    q += at - h.xy / h.w;
  }
  return mix(textureLod(uShot, inTile(q), 0.0).rgb, uSky, smoothstep(0.45, 0.97, far)); // haze before the end of what was drawn
}
void main() {
  vec2 g = vAt / uSize.xy;
  float out1 = g.x * uMid.z, past = max(out1 - uBend.z, 0.0), px = max(length(dFdx(vAt)), length(dFdy(vAt)));
  vec2 m = g * (uBend.x + uBend.y * dot(g, g));
  m.x += uMid.z * past * past * uBend.w;
  vec2 at = (m * uSize.xy - uMid.xy) / uSize.zw;
  at.x = -at.x;
  // drops, each a small lens that shows all upside down
  float k = 0.0, rim = 0.0, glint = 0.0;
  vec2 lens = vec2(0.0);
  if (uWet.x > 0.004) for (int l = 0; l < 3; l++) {
    float size = l == 0 ? 0.013 : l == 1 ? 0.0075 : 0.0042;
    vec2 c = vAt / size + float(l) * 17.3, id = floor(c);
    vec3 h = hashed(id);
    float life = uWet.y / 16.0 + h.z, born = floor(life), age = (life - born) * 16.0;
    vec3 f = hashed(id + born * 7.31);
    if (f.z > uWet.x * 0.8) continue;
    float r = (0.14 + 0.28 * f.x * f.x) * min(1.0, age * 5.0 + 0.3);
    vec2 p = fract(c) - 0.5 - (f.xy - 0.5) * (1.0 - 2.0 * r) * 0.9;
    p.y *= p.y > 0.0 ? 0.78 : 1.0;
    float d = length(p) / r, in1 = 1.0 - smoothstep(1.0 - min(0.9, px / (size * r)), 1.0, d);
    if (in1 > k) { k = in1; lens = p / r; rim = smoothstep(0.55, 1.0, d); glint = 1.0 - smoothstep(0.1, 0.35, length(p / r - vec2(-0.3, 0.45))); }
  }
  vec3 col = behind(at - lens * k * 0.55) * uTint;
  float inside;
  if (uLook.x > 0.0) { vec2 e = abs(vAt) - uSize.xy + uLook.x; inside = uLook.x - length(max(e, 0.0)) - min(max(e.x, e.y), 0.0); }
  else { vec2 e = pow(abs(g) + 1e-5, vec2(-uLook.x)); inside = (1.0 - pow(e.x + e.y, -1.0 / uLook.x)) * min(uSize.x, uSize.y); }
  // dimmed: lamps behind are to be seen, but not to blind
  col *= uLook.y; col /= 1.0 + uLook.w * 1.2 * max(col.r, max(col.g, col.b));
  col *= 1.0 - k * rim * 0.55; col += uSky * k * (glint * 0.5 + 0.03);
  col = mix(col, uSky * 0.4, uWet.x * 0.1 * (1.0 - k));
  // dust, where nobody wipes
  vec4 grain = texture2D(uGrain, vAt / 0.12);
  col += uSky * (0.006 + 0.022 * grain.a * grain.r + 0.02 * grain.b) * (1.2 - 0.6 * smoothstep(-1.0, 0.2, g.y));
  // the line where the outer part begins, and the ground rim
  if (uBend.z < 1.0) col *= 1.0 - 0.55 * clamp(1.0 - abs(out1 - uBend.z) * uSize.x / max(px, 0.0005), 0.0, 1.0);
  col *= mix(0.22, 1.0, smoothstep(0.0, 0.0042, inside));
  gl_FragColor = vec4(mix(uSky * 0.12, col, uLook.z), 1.0);
}`;

/** The radius of the corners from the outline itself; null = it has none to speak of. */
export function roundOf(shape: THREE.BufferGeometry, [w, h]: readonly [number, number]): number | null {
  const uv = shape.getAttribute('uv');
  let far = 0;
  for (let i = 0; i < uv.count; i++) far = Math.max(far, Math.abs(uv.getX(i)) + Math.abs(uv.getY(i)));
  const r = (w + h - far) / (2 - Math.SQRT2);
  return r < Math.min(w, h) * 0.8 ? Math.max(r, 0.002) : null;
}

/** One program for all glasses; they differ in numbers only. */
export function mirrorGlass(grain: THREE.Texture | null): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: 'mirror glass', vertexShader: VERTEX, fragmentShader: FRAGMENT,
    uniforms: {
      uShot: { value: null }, uDeep: { value: null }, uGrain: { value: grain },
      uWorld: { value: new THREE.Matrix4() }, uOwn: { value: new THREE.Matrix4() }, uTile: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSize: { value: new THREE.Vector4(1, 1, 1, 1) }, uMid: { value: new THREE.Vector4(0, 0, 1, 0) }, uDepths: { value: new THREE.Vector2(1, 2) },
      uBend: { value: new THREE.Vector4(1, 0, 9, 0) }, uLook: { value: new THREE.Vector4(0.01, 1, 0, 0) },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uWet: { value: new THREE.Vector3() }, uSky: { value: new THREE.Color() },
    },
  });
  return m;
}

/** The numbers of one glass: its size, its bend, its corners. */
export function setGlass(m: THREE.ShaderMaterial, o: Optics, shape: THREE.BufferGeometry): void {
  const kind = MIRRORS[o.glass.slot];
  const u = m.uniforms;
  u.uSize!.value.set(o.glass.half[0], o.glass.half[1], o.wide[0], o.wide[1]);
  u.uMid!.value.set(o.mid, 0, o.side, 0);
  u.uBend!.value.set(...kind.wide, ...kind.past);
  u.uLook!.value.set(roundOf(shape, o.glass.half) ?? kind.round, 1, 0, 0);
  u.uTint!.value.set(...kind.tint);
}
