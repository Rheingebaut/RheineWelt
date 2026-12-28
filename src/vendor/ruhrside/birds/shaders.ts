// How a bird moves its wings, legs and neck, and its plumage, from ruhrside.com; word for word.
import { HIP, LOOKS } from './shape';

/** aPose: wings spread, beat, standing, pecking. aKind: which look, bob of the head, step, tips of the wings. */
export const BIRD_SHAPE = /* glsl */ `
attribute vec3 aSpread, aSpreadN;
attribute vec4 aInfo, aPose;
attribute vec2 aGrid;
attribute vec4 aKind;
uniform float uWing[${LOOKS.length}];
float beat, tips; // of the wings: aPose.y, aKind.w
vec2 turn(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
vec3 birdAt(vec3 p0, vec3 p1, bool dir) {
  vec3 p = mix(p0, p1, aPose.x);
  if (aInfo.x > 1.5 && aInfo.x < 2.5) { // legs: they swing in turn, and are drawn up in flight
    if (dir) return p;
    // half of a step each foot stays where it is while the body goes on (0.07 a step), the other half it is lifted and brought ahead
    float ph = fract(aKind.z / 6.28318 + aInfo.z * 0.25 + 0.25), on = ph < 0.5 ? 1.0 - ph * 4.0 : -cos((ph - 0.5) * 6.28318), lift = ph < 0.5 ? 0.0 : sin((ph - 0.5) * 6.28318);
    float steps = step(0.001, abs(sin(aKind.z)));
    p.z += aInfo.y * (0.035 * on * steps - aPose.x * 0.05 * (1.0 - aPose.z));
    p.y += aInfo.y * (lift * 0.024 * steps + aPose.x * 0.06 * (1.0 - aPose.z)) - 0.02 * beat * aPose.x;
    p.y += ${HIP};
    return p;
  }
  if (aInfo.x > 0.5 && aInfo.x < 1.5) { // wings
    vec3 root = dir ? vec3(0.0) : vec3(aInfo.z * 0.04, 0.034, 0.0);
    // the hand comes after the arm, and is drawn in on the way up
    float hand = smoothstep(0.3, 0.85, aInfo.y), up = max(0.0, beat - tips) * aPose.x;
    float a = mix(beat, tips, hand) * aPose.x * (0.75 + 0.4 * aInfo.y) * aInfo.z;
    p -= root;
    if (!dir) { p.x *= mix(1.0, uWing[int(aKind.x + 0.5)], aPose.x) * (1.0 - 0.34 * up * hand); p.z -= 0.05 * up * hand; }
    p.xy = turn(p.xy, a);
    p += root;
  } else if (!dir) { // the neck is raised on the ground and stretched out in flight
    p.y += aInfo.y * 0.014 * aPose.z * (1.0 - aPose.w);
    p.z += aInfo.y * (-0.018 * aPose.z + aKind.y);
    p.y -= aInfo.y * 0.022 * (1.0 - aPose.z);
  }
  // the whole bird about its hips
  float tilt = -0.36 * aPose.z + 1.05 * aPose.w;
  p.yz = turn(p.yz, tilt);
  if (!dir) p.y += ${HIP} - 0.02 * beat * aPose.x; // the body goes up as the wings go down
  return p;
}
`;

export const PLUMAGE = /* glsl */ `
float birdHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float birdNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(birdHash(i), birdHash(i + vec2(1.0, 0.0)), f.x), mix(birdHash(i + vec2(0.0, 1.0)), birdHash(i + vec2(1.0)), f.x), f.y); }
// feathers that lie over each other like tiles, p: across them, and back along them: x: light of this one, at its edge less; y: what is its own
vec2 birdTiles(vec2 p) {
  vec2 best = vec2(0.0);
  for (int k = 1; k >= 0; k--) {
    float row = floor(p.y) + float(k) - 1.0, c = floor(p.x + 0.5 * mod(row, 2.0)), s = (p.x + 0.5 * mod(row, 2.0) - c - 0.5) * 2.0, end = row + 1.75 - 0.6 * s * s, in1 = end - p.y;
    if (in1 > 0.0) { best = vec2(0.72 + 0.34 * smoothstep(0.0, 0.3, in1) - 0.14 * smoothstep(0.5, 1.6, in1) + 0.03 * sin(s * 26.0 + in1 * 9.0), birdHash(vec2(c, row))); }
  }
  return best;
}
vec3 plumage(vec3 view, vec3 n, out float gloss) {
  float look = floor(vLook.x + 0.5), dove = 1.0 - step(4.5, look), skin = floor(vSkin.x + 0.5);
  vec3 c = vBird;
  gloss = 0.78;
  if (skin > 4.5) { // an eye: a ring of orange round the pupil, all dark on crows and gulls
    float d = vSkin.y;
    gloss = 0.08;
    return mix(vec3(0.006), dove > 0.5 ? vec3(0.62, 0.17, 0.02) : vec3(0.02, 0.013, 0.01), smoothstep(0.4, 0.48, d)) * mix(1.0, 0.35, smoothstep(0.75, 0.9, d));
  }
  if (skin > 3.5) { gloss = 0.4; return mix(c, vec3(0.62, 0.59, 0.56), dove * smoothstep(0.1665, 0.164, vRest.z) * smoothstep(0.0555, 0.058, vRest.y)) * (0.85 + 0.3 * birdNoise(vRest.zy * 900.0)); }
  if (skin > 2.5) { // tail: long feathers side by side, a dark band before their ends
    float f = vSkin.z * 6.0, s = fract(f) - 0.5, band = smoothstep(0.6, 0.66, vSkin.y + 0.02 * sin(f * 8.0)) * mix(1.0, 1.0 - 0.45 * smoothstep(0.93, 0.97, vSkin.y), dove);
    return mix(c, vTip, band) * (0.78 + 0.3 * smoothstep(0.5, 0.36, abs(s)) - 0.12 * smoothstep(0.05, 0.0, abs(s)) + 0.05 * sin(vSkin.y * 160.0 + abs(s) * 30.0));
  }
  if (skin > 1.5) return c * (0.72 + 0.45 * smoothstep(0.1, 0.5, abs(fract(vSkin.y * (vSkin.w > 0.5 ? 9.0 : 14.0)) - 0.5)));
  if (skin > 0.5) {
    float u = vSkin.y, v = vSkin.z, ragged = 0.03 * (birdNoise(vec2(u * 60.0, v * 9.0)) - 0.5), hand = smoothstep(0.56, 0.62, u + (v - 0.4) * 0.28);
    vec2 tile = birdTiles(vec2(u * 17.0, v * 5.2));
    float quill = u * 17.0, s = fract(quill) - 0.5, long1 = max(hand, smoothstep(0.6, 0.64, v));
    vec3 cover = c * mix(1.0, tile.x * (0.92 + 0.16 * tile.y), 1.0);
    if (look == 1.0) cover = mix(cover, vBar, 0.85 * step(0.45, tile.y) * smoothstep(0.6, 0.5, u) * smoothstep(0.12, 0.2, v) * smoothstep(0.9, 1.0, tile.x));
    vec3 flight = mix(c, vTip, hand) * (0.74 + 0.36 * smoothstep(0.5, 0.3, abs(s)) - 0.18 * smoothstep(0.05, 0.0, abs(s)) + 0.04 * sin(v * 130.0 + abs(s) * 24.0));
    c = mix(cover, flight, long1);
    if (dove > 0.5) { float bars = max(smoothstep(0.7, 0.73, v + ragged) * smoothstep(0.87, 0.84, v + ragged) * smoothstep(0.53, 0.47, u) * smoothstep(0.06, 0.12, u), smoothstep(0.42, 0.45, v + ragged) * smoothstep(0.57, 0.54, v + ragged) * smoothstep(0.46, 0.4, u) * smoothstep(0.14, 0.2, u)); c = mix(c, vBar * (0.8 + 0.3 * tile.x), bars); }
    gloss = look == 5.0 ? 0.42 : 0.72;
    return c;
  }
  float around = atan(vRest.x, vRest.y - 0.02) * 9.0, neck = smoothstep(0.066, 0.085, vRest.z) * smoothstep(0.136, 0.118, vRest.z), small = smoothstep(0.1, 0.14, vRest.z);
  vec2 tile = birdTiles(vec2(around * 0.9, -vRest.z * 95.0)), fine = birdTiles(vec2(around * 1.5, -vRest.z * 210.0));
  c *= mix(0.6 + 0.4 * tile.x + 0.08 * tile.y, 0.72 + 0.28 * fine.x, small);
  // the neck of a pigeon shimmers green and purple, as one looks at it; a crow is blue black
  float turn1 = 0.5 + 0.5 * sin(dot(view, n) * 5.5 + vRest.y * 60.0 + tile.y * 0.9), red = look == 3.0 ? 0.35 : look == 4.0 ? 0.3 : 1.0;
  if (dove > 0.5) { c = mix(c, mix(vec3(0.02, 0.17, 0.09), vec3(0.2, 0.045, 0.17), turn1) * (0.45 + 0.8 * tile.x), neck * 0.55 * red); gloss = mix(gloss, 0.38, neck * red); }
  if (look == 5.0) { c += vec3(0.0, 0.004, 0.012) * turn1; gloss = 0.45; }
  if (look == 6.0) c = mix(c, vec3(0.03, 0.028, 0.03), smoothstep(0.0065, 0.004, length(vec2(vRest.z - 0.1345, vRest.y - 0.0625)))); // a gull in winter has a spot behind its eye
  return c;
}
`;
