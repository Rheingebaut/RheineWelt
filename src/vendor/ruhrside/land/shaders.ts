// Shader code: fields with their hedges, woods, and towns with streets, houses and gardens, drawn from nothing but the place. See ../README.md.

/** Needs `uHazeDir`, the way to the sun, and `uFarNight`: x how far the lamps are on, y share of the windows that are lit. */
export const LAND = /* glsl */ `
float landLot(vec2 p) { uvec2 q = uvec2(ivec2(p)); uint h = q.x * 374761393u + q.y * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; return float(h ^ (h >> 16u)) * 2.3283064e-10; }
float landNoise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(landLot(i), landLot(i + vec2(1.0, 0.0)), f.x), mix(landLot(i + vec2(0.0, 1.0)), landLot(i + 1.0), f.x), f.y); }
// the crowns of a wood are light on the side of the sun: how much more or less than all of it. px: m a point of the picture covers
float landCrowns(vec2 p, float px) {
  if (px > 11.0) return 1.0;
  vec2 to = uHazeDir.xz / max(length(uHazeDir.xz), 0.01) * 2.4, a = p + to, b = p - to;
  return 1.0 + 1.5 * (1.0 - smoothstep(3.0, 11.0, px)) * ((landNoise(b / 8.3) - landNoise(a / 8.3)) * 0.65 + (landNoise(b / 4.1) - landNoise(a / 4.1)) * 0.5);
}
float landPoint(vec2 p) { return sqrt(length(dFdx(p)) * length(dFdy(p))); }

// which quarter a place is in, how that is turned, and how far it is to the main road; where in its block, and how large that is
vec4 landPart(vec2 p, out vec2 block, out vec2 e, out vec2 size) {
  p += 13.0 * vec2(sin(p.y / 83.0), sin(p.x / 97.0)) + 5.0 * vec2(sin(p.y / 29.0), sin(p.x / 37.0));
  vec2 part = floor(p / 640.0), q = p - (part + 0.5) * 640.0; float road = 320.0 - max(abs(q.x), abs(q.y)), turn = 1.57 * landLot(part);
  q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
  size = vec2(mix(88.0, 150.0, landLot(part + 1.0)), mix(56.0, 78.0, landLot(part + 2.0))); block = floor(q / size); e = q - block * size;
  block += part * 17.0;
  return vec4(landLot(part + 5.0), turn, road, landLot(block));
}
// what stands there in a town: its colour from above, and how high it is. wall: the colour of its walls, or none
vec4 landAt(vec2 p, out vec3 wall) {
  vec2 block, e, size; vec4 part = landPart(p, block, e, size);
  vec2 side = min(e, size - e); float kind = part.x, turn = part.y, road = part.z, sort = part.w, off = min(min(side.x, side.y), road), crowns = landNoise(p / 8.5) * 0.62 + landNoise(p / 3.9) * 0.38;
  wall = vec3(0.0);
  vec3 grass = mix(vec3(0.05, 0.066, 0.027), vec3(0.085, 0.104, 0.046), landNoise(p / 17.0));
  vec4 c = vec4(off < 3.4 ? vec3(0.088, 0.088, 0.09) : off < 5.2 ? vec3(0.16, 0.155, 0.145) : mix(grass, vec3(0.15, 0.14, 0.125), step(0.62, landNoise(p / 11.0 + 9.0))), 0.0); // (yards and paths)
  float tree = crowns - (sort < 0.07 ? 0.42 : off < 5.2 ? 0.66 : kind > 0.72 ? 0.6 : 0.5);
  vec2 lot = vec2(0.0); float high = 0.0, ridge = 0.0; bool works = sort > 0.94, flats = kind < 0.2;
  if (works) { if (off > 13.0) { lot = block; high = 8.0; } }
  else if (sort < 0.07) {} // a park
  else if (flats) { float bar = fract(e.x / 36.0) * 36.0; if (bar > 12.0 && bar < 23.0 && side.y > 10.0 && road > 14.0) { lot = block + floor(e.x / 36.0); high = 12.0; ridge = (bar - 17.5) / 5.5; } }
  else if (side.y > 8.0 && side.y < 19.0 && road > 12.0) {
    float wide = kind > 0.72 ? 13.0 : 16.0, n = floor(e.x / wide), in1 = e.x - n * wide;
    lot = block * 31.0 + vec2(n, step(size.y * 0.5, e.y));
    if (side.x > 5.0 && (kind > 0.72 || (in1 > 3.0 && in1 < 13.0)) && landLot(lot + 3.0) > 0.12) { high = kind > 0.72 ? 10.0 + 3.0 * landLot(lot + 1.0) : 6.5 + 2.0 * landLot(lot + 1.0); ridge = (side.y - 13.5) / 5.5 * (e.y * 2.0 < size.y ? 1.0 : -1.0); }
  }
  if (high > 0.0) {
    float a = landLot(lot), b = landLot(lot + 7.0);
    vec3 roof = works ? mix(vec3(0.12), vec3(0.28, 0.27, 0.25), step(0.6, a)) : a < 0.27 ? vec3(0.16, 0.078, 0.052) : a < 0.66 ? vec3(0.06, 0.062, 0.064) : a < 0.84 ? vec3(0.094, 0.077, 0.062) : vec3(0.165, 0.165, 0.158);
    vec2 way = (flats ? vec2(cos(turn), -sin(turn)) : vec2(sin(turn), cos(turn))) * sign(ridge);
    wall = b < 0.7 ? mix(vec3(0.24, 0.225, 0.19), vec3(0.46, 0.45, 0.41), fract(b * 9.0)) : vec3(0.12, 0.074, 0.054);
    c = vec4(roof * (works ? 1.0 : 1.0 + 0.42 * dot(way, uHazeDir.xz)), high - (works ? 0.0 : 2.5 * abs(ridge)));
  } else if (tree > 0.0) c = vec4(mix(vec3(0.024, 0.037, 0.015), vec3(0.05, 0.068, 0.026), smoothstep(0.0, 0.22, tree)), min(3.0 + 46.0 * tree, 11.0));
  return c;
}

float landBare = 0.0; // how far no snow stays there: walls, and the sides of trees
// pale specks as large as a point of the picture, whatever that covers: what is left of white walls and halls from far off
float landSpecks(vec2 p, float px) {
  float l = log2(max(px, 8.0) * 1.7), n = floor(l), a = landLot(floor(p / exp2(n)) + n), b = landLot(floor(p / exp2(n + 1.0)) + n + 1.0);
  return mix(a * a * a * a, b * b * b * b, l - n);
}
// What is left of trees and their shade where a point of the picture covers more than one: dark spots as large as that, 0 to 1
float landSpots(vec2 p, float px) {
  float l = log2(max(px, 6.0) * 1.5), n = floor(l);
  return smoothstep(0.35, 0.65, mix(landNoise(p / exp2(n)), landNoise(p / exp2(n + 1.0)), l - n));
}
// at: the place on the ground that a line of sight ends at, back: how far it goes for each m down, towards the eye; px: m a point of the picture covers, sharp: 0 to 1, how far houses can be told apart. glow: the street lamps and the windows one sees of it at night
vec3 landTown(vec2 at, vec2 back, float px, float sharp, out vec2 glow) {
  float steep = 1.0 / (1.0 + length(back)); // (from low down the houses hide the streets)
  vec3 mean = vec3(0.0);
  if (sharp < 1.0) mean = (vec3(0.044, 0.053, 0.03) * (0.7 + 0.6 * landNoise(at / 190.0)) + vec3(0.135, 0.13, 0.118) * landSpecks(at, px)) * mix(0.6, 1.15, landSpots(at + 400.0, px));
  glow = vec2(min(1.0, 0.1 + 2.2 * steep), 0.0);
  float sunny = clamp(0.5 + dot(normalize(back + 1e-4), uHazeDir.xz), 0.0, 1.0);
  landBare = 0.3;
  if (sharp <= 0.0) return mean;
  vec2 hit = at;
  vec3 wall, side = vec3(0.0); vec4 c = landAt(at, wall); float into = 0.0, h = 0.0;
  for (int i = 0; i < 5; i++) {
    h = 13.0 * (1.0 - (float(i) + 0.5) / 5.0); hit = at + back * h;
    vec4 there = landAt(hit, side);
    if (there.a > h) { into = there.a - h; c = vec4(there.rgb, h); break; }
  }
  if (into <= 0.0) { hit = at; h = 0.0; side = wall; }
  bool house = side.r > 0.0, front = house && into > 2.4;
  if (front) c.rgb = side * mix(0.3, 1.05, sunny); else if (into > 0.0 && !house) c.rgb *= 1.0 - 0.09 * into;
  if (uFarNight.x > 0.0) glow = mix(glow, vec2(into > 0.0 || c.a > 1.0 ? 0.0 : 1.0, front ? 0.16 * step(1.0 - 0.55 * uFarNight.y, landLot(floor(hit / 3.3) + floor(h))) : 0.0), sharp); // (a window is a fifth of its piece of wall)
  landBare = mix(0.3, front ? 1.0 : !house && (into > 0.0 || c.a > 1.0) ? 0.65 : 0.0, sharp);
  if (c.a < 4.0) { vec4 over = landAt(hit + uHazeDir.xz / max(uHazeDir.y, 0.2) * 5.0, wall); if (over.a > 5.0 + c.a) c.rgb *= 0.36; } // in the shade of something
  return mix(mean, c.rgb, sharp);
}
// the street lamp next to a place in its block: how far along the street and how far to the middle of that it is, whether the street runs up the block, and a number of its own, the same from either side of the street
vec4 landLamp(vec2 block, vec2 e, vec2 size) {
  vec2 to = mix(-e, size - e, step(0.5 * size, e)), each = size / max(vec2(1.0), floor(size / 45.0 + 0.5)), row = floor(e / each), along = (row + 0.5) * each - e, edge = block + step(0.0, to);
  return abs(to.x) < abs(to.y) ? vec4(along.y, to.x, 1.0, landLot(vec2(edge.x, block.y) * 17.0 + vec2(0.0, row.y))) : vec4(along.x, to.y, 0.0, landLot(vec2(block.x, edge.y) * 17.0 + vec2(row.x + 9.0, 0.0)));
}
// its streets in the light of their lamps at night, as bright as those of the city's own picture
vec3 landLamps(vec2 p, float px) {
  vec2 block, e, size; vec4 part = landPart(p, block, e, size); vec2 to = landLamp(block, e, size).xy; float wide = 6.0 + 0.7 * px;
  return vec3( 1.0, 0.7, 0.43 ) * 0.1 * mix(0.06, 0.85 * 36.0 / (wide * wide) * (1.0 - smoothstep(0.3, 1.0, length(vec2(to.x, min(abs(to.y), part.z))) / wide)), 1.0 - smoothstep(8.0, 22.0, px));
}
// a field, and how much of it is the hedge between two
vec3 landField(vec2 at, float px, out float hedge) {
  vec2 bent = at + 120.0 * vec2(sin(at.y * 0.0023), sin(at.x * 0.0017)) + 34.0 * vec2(sin(at.y * 0.0091), sin(at.x * 0.0083));
  float row = floor(bent.y / 290.0), wide = 130.0 + 220.0 * landLot(vec2(row, 3.0)), along = bent.x / wide + 9.0 * landLot(vec2(row, 7.0)), lot = landLot(vec2(floor(along), row)), clump = landNoise(at / 13.0);
  vec2 e = vec2(fract(along) * wide, fract(bent.y / 290.0) * 290.0);
  float edge = min(min(e.x, wide - e.x), min(e.y, 290.0 - e.y));
  hedge = (1.0 - smoothstep(2.0, 4.0 + px, edge + 7.0 * (1.0 - clump) - 2.0)) * min(1.0, 8.0 / px) * step(0.3, landLot(vec2(floor(along + 0.5), row + step(0.5, fract(bent.y / 290.0))) + 4.0));
  vec3 crop = lot < 0.5 ? vec3(0.05, 0.073, 0.022) : lot < 0.88 ? vec3(0.066, 0.085, 0.029) : lot < 0.95 ? vec3(0.098, 0.098, 0.045) : vec3(0.068, 0.064, 0.04);
  return mix(crop, vec3(0.076, 0.088, 0.033), smoothstep(60.0, 160.0, px)) * (0.8 + 0.24 * landNoise(at / 60.0) + 0.16 * landNoise(at / 23.0));
}
`;
