// Shader code: drops that stand on a skin and water that runs down it. See ../README.md.

/** On the outside of a vehicle, in metres of its own frame; needs `wxAir` (z: seconds). */
export const ON_SKIN = /* glsl */ `
vec3 soakHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
/** xyz: where in the drop this is, from its middle (0) to its edge (1), w: how much of the pixel it covers. p: m; n: out of the skin; s: m from one to the next; share: of the places that have one; px: m a pixel covers; big: how much smaller they are here. */
vec4 soakBead(vec3 p, vec3 n, float s, float share, float px, float big) {
  p += 0.16 * s * sin(p.yzx * (2.6 / s) + p.zxy * (1.1 / s)); // (none is quite round)
  vec3 c = floor(p / s), h = soakHash(c + 3.7), k = soakHash(c * 1.7 + 91.3);
  float age = fract(wxAir.z / (30.0 + 60.0 * k.x) + k.y); // it grows, and one day another runs into it
  float r = s * (0.13 + 0.35 * h.x * h.x) * big * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.985, 1.0, age));
  if (k.z > share || r < 1e-5) return vec4(0.0);
  vec3 d = p - (c + 0.5 + (h.zxy - 0.5) * (1.0 - 2.0 * r / s)) * s;
  float off = dot(d, n), R2 = r * r - off * off;
  if (R2 <= 0.0) return vec4(0.0);
  float R = sqrt(R2), soft = clamp(px / R, 0.02, 1.0);
  vec3 t = (d - n * off) / R;
  t.y -= 0.22 * (1.0 - n.y * n.y) * (1.0 - dot(t, t)); // on a wall it hangs: thickest low down
  float q = length(t);
  return vec4(t, (1.0 - smoothstep(1.0 - soft, 1.0 + 0.15 * soft, q)) * smoothstep(0.0, 0.25, R / r));
}
/** Water that runs down a wall: m.x along it, m.y up. tilt: across, film: how much of the pixel it covers, lane: how clean it has swept what is beside it. */
void soakRuns(vec2 m, float px, float much, inout float tilt, inout float film, inout float lane) {
  for (int l = 0; l < 2; l++) {
    float wide = l == 0 ? 0.071 : 0.047, col = floor(m.x / wide + float(l) * 0.37), x0 = (fract(m.x / wide + float(l) * 0.37) - 0.5) * wide;
    vec3 h = soakHash(vec3(col, float(l) * 7.0 + 1.0, 5.0));
    if (h.x > much) continue;
    float way = wxAir.z * (0.035 + 0.09 * h.y) + h.z * 17.0;
    way += 0.07 * sin(way * 12.0 + h.x * 40.0); // it waits, and runs on
    float lap = floor(way / 2.3), head = 1.95 - (way - lap * 2.3), up = m.y - head;
    vec3 g = soakHash(vec3(col, lap, float(l) + 11.0));
    float x = x0 - (g.x - 0.5) * wide * 0.4 - 0.0075 * sin(m.y * (7.0 + 9.0 * g.y) + g.z * 20.0) - 0.0036 * sin(m.y * (31.0 + 12.0 * h.y) + g.y * 30.0) - 0.0012 * sin(m.y * 97.0);
    if (up < 0.0 || up > 1.7) continue;
    float r = 0.0034 + 0.0016 * g.z, half_ = up < r ? sqrt(max(r * r - (up - r) * (up - r), 0.0)) : mix(r * 0.8, r * 0.42, smoothstep(0.0, 0.16, up));
    float body = clamp((half_ - abs(x)) / max(px, 1e-5) + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / max(px, 1e-5)) * (1.0 - smoothstep(0.12, 0.75, up) * 0.85) * smoothstep(0.0, 0.05, 1.7 - up);
    if (body > film) { film = body; tilt = clamp(x / max(half_, 1e-4), -1.0, 1.0) * clamp(1.5 * half_ / max(px, 1e-5), 0.0, 1.0); } // (thinner than a pixel it has no left and right)
    lane = max(lane, (1.0 - smoothstep(r * 1.1, r * 1.1 + max(px, 0.002), abs(x))) * (1.0 - smoothstep(0.1, 1.5, up)));
  }
}
`;

/** On a windscreen, in metres across and up it; needs `wxLens` (y: seconds). */
export const ON_PANE = /* glsl */ `
vec3 dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
/** Beads of rain in cells of size m: the one at p, if it is more there than what is. lens: from its middle to its edge, -1 to 1. */
void beads(vec2 p, float size, float seed, float px, float since, float many, inout float k, inout vec2 lens, inout float r_) {
  vec2 c = p / size + seed, id = floor(c); vec3 h = dice(id);
  float life = wxLens.y / 7.0 + h.z, born = floor(life), age = (life - born) * 7.0; vec3 g = dice(id + born * 7.31);
  if (g.z > many || age > since) return;
  float r = (0.13 + 0.31 * g.x * g.x) * min(1.0, age * 7.0 + 0.4) * (1.0 - smoothstep(6.2, 7.0, age) * 0.8);
  vec2 q = fract(c) - 0.5 - (g.xy - 0.5) * (1.0 - 2.0 * r) * 0.92;
  q.y *= q.y > 0.0 ? 0.8 : 1.04; q.x *= 1.0 + 0.22 * sin(h.x * 40.0 + q.y / r * 2.1); q.y += 0.16 * r * sin(h.y * 50.0 + q.x / r * 2.4); // water clings where it can: none is round
  float d = length(q) / r, soft = min(0.9, 0.8 * px / (size * r)), in_ = (1.0 - smoothstep(1.0 - soft, 1.0 + 0.35 * soft, d)) * min(1.0, 2.2 * size * r / px);
  if (in_ > k) { k = in_; lens = q / r; r_ = size * r; }
}
/** Water that runs: across, along: m, along the way it goes; moved: how far all has. It leaves a crooked track with beads in it. */
void runs(float across, float along, float moved, float wide, float seed, float px, float since, float many, inout float k, inout vec2 lens, inout float r_) {
  float bent = 0.0045 * sin(along * 37.0 + seed) + 0.0022 * sin(along * 91.0 + seed * 3.0), col = floor((across + bent) / wide); vec3 h = dice(vec2(col, seed));
  float from = moved * (0.55 + 0.9 * h.x) + h.y * 9.0 - along, lap = floor(from / 0.48), y = from - lap * 0.48; vec3 g = dice(vec2(col + seed * 7.0, lap));
  if (g.z > many || since < 1.2) return;
  float jig = 0.0035 * sin(along * (120.0 + 60.0 * g.x) + g.y * 20.0), x = across + bent - (col + 0.5 + (g.x - 0.5) * 0.6) * wide - jig, big = 0.0026 + 0.0022 * g.y, d, r, in_; vec2 q;
  if (y < big * 3.4) { q = vec2(x, (y - big) * (y > big ? 0.42 : 1.0)) / big; r = big; } // the drop, drawn out behind
  else {
    float cell = floor(along / 0.0075); vec3 b = dice(vec2(cell, col * 3.0 + lap + seed)); r = (0.0005 + 0.0017 * b.x * b.x) * (1.0 - smoothstep(0.1, 0.42, y));
    if (b.z < 0.3) r *= 0.2; q = vec2(x - (b.y - 0.5) * 0.0016, along - (cell + 0.5) * 0.0075) / max(r, 1e-5); q.y *= 0.62;
  }
  if (r < 1e-4) return;
  d = length(q); float soft = min(0.9, 0.8 * px / r); in_ = (1.0 - smoothstep(1.0 - soft, 1.0 + 0.35 * soft, d)) * min(1.0, 2.2 * r / px);
  if (in_ > k) { k = in_; lens = q; r_ = r; }
  float line = big * 0.5 * (1.0 - smoothstep(0.03, 0.4, y)) * (0.75 + 0.25 * sin(along * 310.0 + h.x * 9.0)); // and a thin wet line
  if (y > big && line > 1e-4) { d = abs(x) / line; soft = min(0.9, 0.8 * px / line); in_ = (1.0 - smoothstep(1.0 - soft, 1.0 + 0.35 * soft, d)) * min(1.0, 2.4 * line / px) * 0.9; if (in_ > k) { k = in_; lens = vec2(clamp(x / line, -1.0, 1.0), 0.0); r_ = line; } }
}
`;
