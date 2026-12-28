// Shaders of the clouds: what the sky holds at a place, the way of a ray through it, and how the finished map is read.
// Word for word but for the numbers written in; see ../README.md.

/** Reads the map of the clouds in a direction. r: sunlight, g: light of the sky, b: how much they hide, a: veils of ice above them. */
export const CLOUDS_AT = /* glsl */ `
uniform sampler2D uCloudsWas, uClouds;
uniform vec4 uCloudsMoved; // m: of the old picture, of the new one
uniform vec3 uCloudsHigh; // m the viewer is up in the old picture, in the new one and now
uniform float uCloudsNew;
vec2 cloudUv(vec3 d, vec2 moved, float now, float then) { // now, then: m up to the clouds
  d = normalize(vec3(d.xz * now + moved * d.y, d.y * then)).xzy;
  return d.xz / (1.0 + d.y) * 0.5 + 0.5;
}
vec4 cloudsAt(vec3 d) {
  d.y = max(d.y, 0.004);
  vec3 up = 1800.0 - uCloudsHigh;
  vec4 c = mix(textureLod(uCloudsWas, cloudUv(d, uCloudsMoved.xy, up.z, up.x), 0.0), textureLod(uClouds, cloudUv(d, uCloudsMoved.zw, up.z, up.y), 0.0), uCloudsNew);
  c.a = mix(textureLod(uCloudsWas, cloudUv(d, uCloudsMoved.xy, 8000.0, 8000.0), 0.0).a, textureLod(uClouds, cloudUv(d, uCloudsMoved.zw, 8000.0, 8000.0), 0.0).a, uCloudsNew);
  return c;
}`;

const PLACE = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uShape, uPiece;
uniform sampler2D uNoise;
uniform vec3 uLight;
uniform vec2 uAt;
uniform float uSize, uCover, uThick, uAge;
const float B = 1650.0, R = 6.37e6, UNIT = 600.0; // UNIT: m to the rim for each 1 of body() under an open sky
vec2 shape(vec3 p) { return textureLod(uShape, p, 0.0).rg; } // x: heaps, y: wisps, both around one half and as a rule within 0.15 of it
float n2(vec2 p) { return textureLod(uNoise, p, 0.0).r; }
float closed() { return smoothstep(0.5, 0.8, uCover); } // 1: a sky that has closed up, which has numbers of its own
// Under a closed sky, x: where there are clouds, y: how high they stand, as a share of uThick, z: where undersides hang lower.
// Under an open one they are those of cumulus() in heaps.js, y: how high they stand beside those, w: 0: there are few of them, as in a clear sky, 1: the sky is half closed. Far off that is much the same on all days: there heaps stand before each other until they close up
#ifdef MAPPED
uniform sampler2D uFields; // the same, worked out beforehand round uAt: one reading for four. Its edge lies infinitely far off
vec4 fields(vec2 p) { p -= uAt; return textureLod(uFields, 0.5 + 0.5 * p / (length(p) + 14000.0), 0.0); }
#else
vec4 fields(vec2 p) {
  float kind = n2(p / 43000.0 + 0.13), many = n2((p + uAge * vec2(3.0, -2.5)) / 80000.0 + 0.24), shut = closed(); // (where many are and where few drifts through them: so they come and go)
  vec2 big = textureLod(uNoise, p / 15000.0, 0.0).rg;
  float f = big.x * 0.62 + kind * 0.35 + n2(p / 5200.0 + 0.37) * 0.23;
  return vec4((f - mix(0.86, 0.12, uCover)) * mix(3.2, 2.2, uCover), mix(mix(0.8, 1.0, smoothstep(0.25, 0.75, kind)) * uThick / 1500.0, mix(0.34, 1.0, smoothstep(0.35, 0.75, kind)), shut), big.y - 0.5,
    mix((many - 0.5) * 1.1 + (uCover - 0.2) * 3.2 + 0.36, 0.9, 0.85 * smoothstep(6000.0, 17000.0, length(p - uAt))));
}
#endif
// The piece of sky that cumulus() makes repeats every 14400 m: it is pulled about, so that no two stand in line or look alike
vec2 pulled(vec2 p) { return (p + 2400.0 * sin(p.yx / vec2(9100.0, 8300.0) + 1.5 * sin(p / vec2(13700.0, 11900.0)))) / 14400.0 + 0.35; }
// What it says of a place. x: how far inside a cloud it is: below 0 outside. Where more are wanted than there are in it they grow and join, where fewer they shrink and vanish. y: how much water it holds about there: 0: an old thin remnant, frayed and hardly more than haze,
// 1: a core that still rises, crisp. z: how open the place is: 0: in a deep crease or under a belly, 1: on a crown. q: the place in the piece, as pulled() gives it
vec3 model(vec2 q, float h, vec4 at) {
  vec4 d = textureLod(uPiece, vec3(q.x, h * uThick / at.y / 1600.0, q.y), 0.0);
  d.rg = d.rg * 2.0 - 1.0; d.rg *= 300.0 / (1.0 - abs(d.rg));
  return vec3((mix(d.x, d.y, clamp(at.w, 0.0, 1.0)) + 250.0 * min(at.w, 0.0) + 90.0 * max(at.w - 1.0, 0.0)) * min(at.y, 1.0) / UNIT, d.zw);
}
float heap(vec2 q, float h, vec4 at) { return model(q, h, at).x; }
// and of a closed one (the noise is read at a slant, here and below: else flat undersides would show how it repeats)
float deck(vec3 p, float h, vec4 at) {
  float g = h / at.y, n = shape(vec3(p.x, p.y * 0.75 + dot(p.xz, vec2(0.13, 0.19)) - 0.5 * uAge, p.z) / 2400.0).x - 0.5;
  return min(at.x, 1.0) - g * (0.35 + 0.6 * g) + n * 0.9 * mix(0.15, 1.0, smoothstep(0.0, 0.5, g));
}
vec3 body(vec3 p, float h, vec4 at) {
  float shut = closed();
  return shut < 1.0 ? mix(model(pulled(p.xz), h, at), vec3(shut > 0.0 ? deck(p, h, at) : 0.0, 0.5, 0.5), shut) : vec3(deck(p, h, at), 0.5, 0.5);
}
`;

/** Draws the map: a ray for each pixel. */
export const MARCH = /* glsl */ `
${PLACE}
uniform float uHigh, uRain, uNear; // uNear: 1 where the finest noise is looked at
uniform vec2 uFine; // a step in a cloud: m at least, and as a share of the way there
const float REACH = 0.2; // how far beyond the rim of body() the wind's billows still bulge: as much as carve() takes away in the middle, so that body() alone is the same cloud without its detail
const float LONG = 120.0; // m of a ray, at most, that one place stands for at which light is worked out (twice that without the finest noise, and more beyond 5 km). Were it more, thin clouds would show lines like the grain of wood: from one pixel to the next such a place would run from a near cloud to a far one
const float GAP = 50.0; // m of clear air behind which a cloud is another one
const float SIGMA = 0.03; // how much light dense cloud takes a m
const float OPEN = 0.25; // where field.x is further below 0 than this, the sky is open from top to bottom
const float FREE = 400.0, TORN = 200.0; // m that are free of cloud as a rule, for each 1 that field.x + OPEN and body(), or all of the shape, lie below 0
const float LEG = 2500.0; // m of a ray over which fields() changes evenly enough, under an open sky
// how dense it is v behind the rim: growing heaps are closed after some 40 m, what is frayed (0 to 1) after twice that, and thin remnants hardly ever. x: how steep, y: how even
vec2 rimAt(float h, float frayed, float thin, float shut) {
  float k = clamp(h * 4.0, 0.0, 1.0);
  return mix(mix(mix(mix(vec2(6.5, 0.35), vec2(16.0, 0.8), k), vec2(7.0, 0.3), frayed), vec2(2.4, 0.15), thin), vec2(2.6, 0.35), shut);
}
float ramp(float v, vec2 r) { float u = clamp(v * r.x, 0.0, 1.0); return u * (r.y + (1.0 - r.y) * u); }
float sumTo(float v, vec2 r) { float u = clamp(v * r.x, 0.0, 1.0); return u * u * (0.5 * r.y + (1.0 - r.y) / 3.0 * u) / r.x + max(v - 1.0 / r.x, 0.0); }
// the mean of it between two places on a ray: so a rim lies where it is, and not at the next step
float between(float a, float b, vec2 r) { return abs(b - a) < 0.004 ? ramp(0.5 * (a + b), r) : (sumTo(b, r) - sumTo(a, r)) / (b - a); }
float much(float h) { return smoothstep(0.0, mix(0.02, 0.12, closed()), h) * (0.45 + 0.55 * clamp(h * 3.0, 0.0, 1.0)) * step(h, 1.0); }
// what is torn off their rims. Where they heap up: round billows, small ones on larger ones, with creases between, the smaller the less deep. frayed, 0 to 1: threads and fringes. 0 and less: it only takes away (from v + REACH). near: how much of the finest is looked at
float carve(vec3 p, float h, float near, float frayed) {
  p.y += dot(p.xz, vec2(0.21, 0.13)) - 0.5 * 1.6 * uAge;
  float shut = closed(), open = 0.0, dull = 0.0;
  if (shut < 1.0) {
    vec2 a = shape(p / mix(600.0, 1150.0, uNear) + 0.3) - 0.5, b = near > 0.0 ? (shape((p + vec3(a.y, a.x, -a.y) * 90.0) / 128.0) - 0.5) * near : vec2(0.0);
    a.x = max(a.x, -0.1); // (no pits: where a cloud is thin they would go through. Without the finest noise, b, this one is finer)
    open = min(mix(a.x * mix(0.75, 0.65, uNear) + b.x * 0.26, (a.y * 1.3 + b.y * 0.5) * smoothstep(0.0, 0.08, h), frayed) - REACH, 0.0);
  }
  if (shut > 0.0) {
    vec2 s = shape(p / 440.0 + 0.3), t = near > 0.0 ? (shape((p + vec3(s.y, s.x, -s.y) * 30.0) / 145.0) - 0.5) * near : vec2(0.0);
    dull = min(mix((s.x - 0.5) * 0.22 + t.x * 0.12, (s.y - 0.5) * 0.26, frayed) - REACH, 0.0);
  }
  return mix(open, dull, shut);
}
// how frayed a cloud is: at its foot, and all over where it holds little water. And how thin: so that one sees through
float frays(float wet, float h) { return max(1.0 - smoothstep(0.15, 0.5, wet), 1.0 - smoothstep(0.03, 0.14, h)); }
float thins(float wet) { return 1.0 - smoothstep(0.08, 0.42, wet); }
float at(float y, float h) { return (2.0 * h + h * h / R) / (y + sqrt(y * y + 2.0 * h / R)); } // m to height h, on a round earth
// how far inside a cloud a place is, with what is torn off it. b: what model() says of the place. near: how much of the finest billows is looked at as well
float solid(vec3 b, vec3 p, float h, float near) {
  float v = b.x + REACH;
  return v > 0.0 && v < 0.6 ? v + carve(p, h, near, frays(b.y, h)) * (1.0 - smoothstep(0.4, 0.6, v)) : v;
}
// what comes off a place in a cloud. x: light of the sun, bounced about many times: the more cloud lies on its way there, the less; and turrets, billows and the finest of them each have a side that faces it and one that does not. y: light of the sky: most on crowns, little in creases and under bellies.
// Both follow how open a place is (model().z): so each turret stands out before the next. soft: how frayed it is there
vec2 light(vec3 p, float h, vec4 field, float soft) {
  float foot = clamp(1.3 - 3.0 * uLight.y, 0.0, 1.0), closes = smoothstep(0.0, 0.25, closed()), crowd = clamp(field.w, 0.0, 1.0) * mix(0.35, 1.0, foot) * (1.0 - closes); // 1: a low sun; 1: a sky that is closing up; 1: many clouds about: they light each other, so shade from those farther off counts for less, most so while the sun is low
  float low = 1.0 - smoothstep(0.05, 0.25, h), away = length(p.xz - uAt), fine = (1.0 - low) * (1.0 - smoothstep(9000.0, 20000.0, away)); // how much of carve() is looked at: nothing of what is torn off undersides, and nothing far off
  float dear = fine * uNear, close = uNear * (1.0 - smoothstep(5000.0, 13000.0, away)); // the same for looks that weak cards do without, and how much of its finest billows
  vec3 to = normalize(uLight - vec3(0.0, 0.3 * (1.0 - smoothstep(-0.045, 0.0, uLight.y)), 0.0)); // once the sun has set its glow comes from below
  vec2 q = pulled(p.xz), on = (pulled(p.xz + 800.0 * to.xz) - q) / 800.0; // and how it goes on towards the sun
  vec3 here = model(q, h, field);
  float even = thins(here.y); fine *= 1.0 - even; dear *= 1.0 - even; // thin cloud is as bright all through
  float own = fine > 0.0 ? mix(here.x, solid(here, p, h, close), fine) : here.x, level = max((0.06 - own) * low, -h * uThick / UNIT), way = 0.0, was = 0.0, end = 45.0, gap = 0.0, near = -0.12, turret = -0.35, side = 0.0, far = 0.0;
  p.y += level * UNIT; h += level * UNIT / uThick; own += level;
  for (int j = 0; j < 5; j++) {
    float l = 0.5 * (was + end), hl = h + to.y * l / uThick, k = j == 1 ? fine : j < 3 ? dear : 0.0;
    if (hl > 1.0 || hl < 0.0) break;
    vec3 b = model(q + l * on, hl, field); float v = k > 0.0 ? mix(b.x, solid(b, p + l * to, hl, j == 0 ? close : 0.0), k) : b.x;
    if (j == 0) side = (v - own) * close;
    if (j == 1) near = v - own;
    if (j == 2) turret = v - mix(here.x + level, own, uNear);
    gap = max(gap, -v); // beyond a gap stand other clouds
    way += clamp(v * min(12.0, 3200.0 / l) + 0.0065 * sqrt(l), 0.0, 1.0) * much(hl) * (end - was) * (1.0 + 0.6 * smoothstep(0.1, 0.5, gap)) * (j < 3 ? 1.0 : 1.0 - 0.75 * crowd);
    was = end; end *= 2.83;
  }
  if (foot > 0.0) for (float l = 4600.0; l < 10000.0; l *= 2.1) { // heaps km away throw shade as well while the sun is low, the less the higher one stands
    vec2 c = p.xz + l * to.xz; float hl = h + to.y * l / uThick;
    if (hl > 0.0 && hl < 1.0) far = max(far, smoothstep(-0.6, 0.6, heap(pulled(c), hl, fields(c))) * much(hl) * (1.0 - smoothstep(0.8, 1.0, hl)));
  }
  vec3 b = model(q, h + 110.0 / uThick, field);
  float top = clamp(0.5 - 2.7 * ((dear > 0.0 ? mix(b.x, solid(b, p + vec3(0.0, 110.0, 0.0), h + 110.0 / uThick, 0.0), dear) : b.x) - mix(here.x + level, own, uNear)), 0.0, 1.0);
  float face = clamp(0.5 - 3.4 * near - 4.0 * side, 0.0, 1.0), u = max(way - 40.0 * soft * smoothstep(0.05, 0.25, h), 0.0) / mix(170.0, 290.0, foot);
  float belly = low > 0.0 ? 1.0 + 1.9 * low * max(shape(vec3(p.x, p.y * 2.0, p.z) / 1900.0).y - 0.5 + 0.6 * (shape(p.zxy / 700.0).y - 0.5), -0.12) : 1.0; // undersides have soft folds
  float open = mix(here.z * (1.35 - 0.35 * here.z), 0.5, 0.6 * closes), last = 1.0 - 0.7 * (1.0 - smoothstep(-0.06, -0.045, uLight.y)) * (1.0 - smoothstep(0.0, 0.5, h)); // and from 3 degrees under the horizon on the glow goes from below upwards
  return vec2(last * mix(0.2, 1.24, open) * (mix(0.45, 0.5, foot) + mix(0.65, 0.6, foot) * face) * (mix(0.25, 0.45, foot) + mix(0.85, 0.65, foot) * clamp(0.5 - 1.25 * turret, 0.0, 1.0)) * (0.03 + (1.0 - (0.6 - 0.4 * crowd) * foot * far) / (1.0 + 0.6 * u + 0.4 * u * u)), mix(0.2, 1.08, open) * (0.55 + 0.45 * top)) * belly;
}
// how light a step of a ray is beside that: folds and the outermost rim are darker, folds most where a cloud heaps up. cut: what carve() has taken there
float fold(float cut, float v, float h) { return exp(-mix(0.4, 2.2, smoothstep(0.1, 0.4, h)) * (cut - 0.2)) * (0.94 - 0.24 * exp(-9.0 * max(v, 0.0))); }
// the same under a closed sky
vec2 dull(vec3 p, float h, vec4 field) {
  float inner = deck(p, h, field), way = 0.0, from = 0.0;
  h += field.z * mix(0.08, 0.3, uRain);
  for (int j = 1; j <= 4; j++) {
    float l = 60.0 * float(j * j), hl = h + uLight.y * l / uThick;
    way += ramp(deck(p + uLight * l, hl, field), vec2(2.6, 0.35)) * much(hl) * (l - from);
    from = l;
  }
  // the more cloud lies above, the greyer
  float above = max(min(field.x, 1.0) * field.y * 1.25 - h, 0.0) * clamp((inner + 0.15) * 1.5 + 0.7, 0.0, 1.0);
  return vec2(exp(-0.034 * way) * 0.72 + exp(-0.0075 * way) * 0.28, mix(0.356, 1.139, exp(-above * 3.6)) * (1.0 + field.z * mix(0.2, 1.5, smoothstep(0.5, 1.0, uCover))));
}
// soft noise, two numbers, read across its grain: else all threads would be as long and as wide as its cells. wide: how much a pixel sees there, so that nothing finer is looked at: it would show as hatching
vec2 ice(vec2 p, vec2 scale, vec2 wide) { wide *= scale * 150.0; return textureLod(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * (p * scale), log2(max(max(wide.x, wide.y), 1.0))).rg; }
// small heaps far above (kinds.x) and wisps between them (kinds.y): how much more there is of them than as a rule. The finer, the smaller. Nothing where a pixel sees several of them
float flakes(vec3 p, float fine, vec2 kinds, float wide) { wide *= fine; return wide < 0.13 ? dot(shape(p * fine) - 0.5, kinds) * (1.0 - smoothstep(0.04, 0.13, wide)) : 0.0; }
void main() {
  vec2 q = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.02) { gl_FragColor = vec4(0.0); return; }
  vec3 d = vec3(2.0 * q.x, max(1.0 - r2, 0.0), 2.0 * q.y) / (1.0 + r2), o = vec3(uAt.x, uHigh, uAt.y);
  float up = B - uHigh, t0 = at(d.y, up), end = min(at(d.y, up + uThick), t0 + 12000.0), far = 1.0 - smoothstep(26000.0, 70000.0, t0);
  float shut = closed(), near = uNear * (1.0 - smoothstep(9000.0, 16000.0, t0)), seen = t0 * (1.0 + d.y) * 2.0 / uSize, bent = dot(d.xz, d.xz) / (2.0 * R); // seen: m that a pixel covers there
  float rough = mix(mix(0.2 * (1.0 - smoothstep(16.0, 40.0, seen)), 1.0, 1.0 / (1.0 + seen * seen / 80.0)), 1.0 - smoothstep(18000.0, 34000.0, t0), shut); // how much of carve() is left: the less, the more of it a pixel sees at once
  float fine = max(uFine.x, t0 * uFine.y) * (1.0 + 4.0 * shut * (1.0 - shut)), t = t0 + 0.5 * fine; // (a sky that is closing costs both ways of shaping clouds: so it is looked at less closely)
  float frayed = 0.0, thin = 0.0, last = t0, was = -1.0, through = 1.0, folds = 1.0; // last, was: the place before and what was there
  float begun = t0, most = LONG * (2.0 - uNear) * max(t0 / 5000.0, 1.0) / max(1.0 - shut, 0.001); // where that begins of which what is held stands for, and how long it may be
  float behind = 0.0, more = 0.0, seek = 0.0; // a place behind the next rim and what is there, and how often the rim between has been looked for
  vec4 held = vec4(0.0), one = held; // what has been met and is not lit yet: how much of the pixel it hides, that times how far off it is, times how light it is in itself, and times how frayed. And the latest step alone, for each 1 that it hides
  float rest = 0.0, gone = t0, share = 0.0; // how much the latest step hides; where the ray came out of the last cloud; how much of what was met before such a gap has to be lit by itself
  vec2 sum = vec2(0.0);
  float mark = mix(0.72, 0.5, shut); // as soon as one sees through less than that, what has been met is lit
  float leg = t0; // where the stretch begins between whose ends the fields change evenly
  vec4 field = vec4(0.0), from = field, to = field;
  if (shut < 1.0) { from = fields((d * t0 + o).xz); to = fields((d * (t0 + LEG) + o).xz); }
  bool over = false;
  // on from one place that is lit to the next: so the neighbours that a card works on at once get there together, and it does not work out light at each step for some of them.
  // A place is lit behind each cloud, and before that a few in it, each in the middle of what hides a share of it. Nothing of this goes by whole steps or by whether there is a gap at all: else lines show where it is one more
  for (int i = 0; !over;) {
    for (; i < 170; i++) {
      over = share <= 0.0 && (t > end || through < 0.015 || far <= 0.0 || i == 169);
      if (over || share > 0.0 || (held.x > 0.0 && (through < mark || last - begun > most || (was <= 0.0 && t - gone > GAP * (1.0 - shut))))) break;
      vec3 p = d * t + o;
      if (shut > 0.0) field = fields(p.xz);
      else {
        if (t > leg + LEG) { leg += LEG; from = to; to = fields((d * (leg + LEG) + o).xz); }
        field = mix(from, to, (t - leg) / LEG);
      }
      float h = (d.y * t + bent * t * t - up) / uThick, v = shut < 1.0 ? 1.0 : field.x + OPEN, free = -field.x * FREE, cut = 0.0;
      if (v > 0.0) {
        vec3 b = body(p, h, field);
        v = b.x + REACH; free = -v * mix(mix(0.85, 1.6, smoothstep(0.1, 0.9, -v)) * UNIT, FREE, shut);
        h += shut * field.z * mix(0.08, 0.3, uRain);
        thin = thins(b.y) * (1.0 - shut); frayed = mix(frays(b.y, h), 1.0 - smoothstep(0.03, 0.25, h), shut);
        if (v > 0.0) {
          float bites = rough * mix(smoothstep(0.15, 0.4, through), 1.0, shut); // (nothing of it shows farther in, nor where hardly any light comes from)
          if (bites > 0.0 && v < 0.6) cut = -carve(p, h, near * (1.0 - smoothstep(0.2, 0.3, v)), frayed) * bites * (1.0 - smoothstep(0.4, 0.6, v));
          v -= cut + REACH * (1.0 - bites); free = -v * TORN;
        }
      }
      // from outside into a cloud: the rim lies between. It is looked for along a straight line from what was there to what is here, and the places behind it are counted from there: so neighbours look at neighbouring places, else lines show where one of them has taken a step more
      if (was <= 0.0 && (v > 0.0 || seek > 0.0)) {
        if (v > 0.0) { behind = t; more = v; } else { last = t; was = v; }
        seek += 1.0;
        if (seek < 8.0 && behind - last > 1.0 && more > 0.004) { t = mix(last, behind, clamp(was / (was - more), 0.12, 0.88)); continue; }
        if (held.x > 0.0) { share = smoothstep(0.25 * GAP, GAP, behind - gone) * (1.0 - shut); begun = mix(begun, behind, share); } else begun = behind;
        last = behind; was = 1e-5; seek = rest = 0.0; t = last + 0.6 * fine;
        continue;
      }
      if (v > 0.0) folds = mix(fold(cut, v, h), 0.9, thin);
      vec2 rim = rimAt(h, frayed, thin, shut);
      rim.x *= 1.0 - 0.55 * (1.0 - shut) * smoothstep(6.0, 18.0, seen); // (as wide as a photograph shows them: they never end from one pixel to the next)
      rest = was > 0.0 ? through * (1.0 - exp(-SIGMA * (1.0 - 0.75 * thin) * between(was, v, rim) * much(h) * (t - last))) : 0.0;
      through -= rest;
      if (through < 0.015) { rest += through; through = 0.0; } // what is left is as light as where one sees no farther
      one = vec4(1.0, 0.5 * (last + t), folds, frayed);
      held += rest * one;
      if (v <= 0.0 && was > 0.0) gone = t;
      last = t; was = v;
      // inside no farther than past half of what one sees through, and five times as far where hardly any of it shows
      t += v > 0.0 ? clamp(0.7 / (SIGMA * max(ramp(v, rim) * much(h), 0.01)), 0.2 * fine, max(fine, 17.0 * thin)) * mix(5.0, 1.0, smoothstep(0.15, 0.85, through)) : clamp(free, 3.6 * fine, mix(1300.0, 200.0, shut) + 0.04 * t0);
    }
    if (held.x > 0.0) {
      if (share <= 0.0) { // what the latest step hides beyond the mark, or beyond that length, waits for the next place
        float all = max(rest, 1e-6), part = 2.0 * (last - one.y);
        rest = over ? 0.0 : max(clamp(mark - through, 0.0, rest) * (1.0 - shut), rest * clamp((last - begun - most) / max(part, 0.01), 0.0, 1.0)); held -= rest * one;
        if (through < mark || last - begun > most) { begun = last - part * rest / all; mark = (through + rest) * mix(0.3, 0.72, (1.0 - shut) * smoothstep(0.72, 1.0, through + rest)); }
        share = 1.0;
      }
      float l = held.y / max(held.x, 1e-6), h = (d.y * l + bent * l * l - up) / uThick;
      vec3 p = d * l + o;
      if (shut > 0.0) field = fields(p.xz);
      if (shut < 1.0) sum += (1.0 - shut) * share * held.z * light(p, h, field, held.w / max(held.x, 1e-6));
      if (shut > 0.0) sum += shut * held.x * dull(p, h, field);
      held = (1.0 - share) * held + rest * one; share = 0.0;
    }
  }
  float left = max(through - 0.015, 0.0) / 0.985; // what shows through ends evenly where rays do
  sum *= (1.0 - left) / max(1.0 - through, 0.001);
  // high above, drawn out by the wind: threads of ice, sheets of small heaps, here and there a milky veil. Each is there over some regions only, some 40 km wide
  float tc = at(d.y, 8000.0), veil = 0.0;
  vec2 c = (d.xz * tc + o.xz) / 70000.0, there = textureLod(uNoise, c * 0.2 + 0.21, 1.0).rg - 0.5;
  float threads = smoothstep(0.0, 0.24, there.x), milk = smoothstep(0.06, 0.24, -there.y);
  if (far > 0.0 && (max(threads, milk) > 0.0 || there.y > -0.27)) { // (farther off every sheet has ended: else it would be cut off along a straight line)
    vec2 bend = textureLod(uNoise, c * 0.9 + 0.4, 3.0).rg - 0.5, e = normalize(d.xz + 1e-5), wide = (abs(vec2(e.x * 0.8 + e.y * 0.6, e.y * 0.8 - e.x * 0.6)) / max(d.y, 0.02) + 1.0) * tc * (1.0 + d.y) * 2.0 / uSize / 70000.0;
    vec2 f = vec2(c.x * 0.8 + c.y * 0.6, c.y * 0.8 - c.x * 0.6) + there.yx * vec2(0.1, 0.15) + bend.yx * vec2(0.04, 0.05), b = ice(f, vec2(0.9, 3.0), wide); // f: along the wind, and across; b: bands that all the rest lies in
    float sheet = min((there.y - 0.09) * 14.0, 0.0) + (b.g - 0.56) * 7.0, pix = max(wide.x, wide.y);
    // bands fray into threads, and those into finer ones; each bends with what it lies in and runs a little across it, or all would look combed. What bends them also thins them out here and gathers them there
    if (max(threads, milk) > 0.0) {
      vec2 g = f + (b.gr - 0.5) * vec2(0.02, 0.022), m = ice(g + vec2(0.0, 0.2) * g.x + 0.3, vec2(2.4, 9.0), wide); g += (m.gr - 0.5) * vec2(0.008, 0.006);
      vec2 n = ice(g - vec2(0.0, 0.12) * g.x + 0.7, vec2(6.5, 26.0), wide); float hair = 0.35 + n.g + 0.5 * (uNear > 0.0 ? ice(g + vec2(0.0, 0.06) * g.x + 0.1, vec2(20.0, 70.0), wide).r : 0.5);
      veil = 0.2 * milk * smoothstep(0.24, 0.85, b.r * 0.6 + m.r * 0.4) * hair;
      veil += (1.0 - veil) * threads * (1.0 - exp(-0.06 * b.r - 1.3 * hair * smoothstep(0.4, 1.0, b.r * 0.5 + m.r * 0.3 + n.r * 0.2 + 0.7 * bend.x)));
    }
    // a sheet is closed in its middle, in places in rows like sand under water, and tears towards its rim, until only flakes are left
    if (sheet > -1.8) {
      vec3 p = vec3(f.x * 0.75, dot(f, vec2(0.31, 0.23)), f.y * 1.1);
      float big = flakes(p, 14.0, vec2(1.2, 1.0), pix), rows = sin(597.0 * f.x + 9.0 * b.r + 6.0 * big) * (1.0 - smoothstep(0.1, 0.3, pix * 95.0)) * smoothstep(0.35, 0.6, b.r);
      sheet += big + flakes(p + 0.01, 47.0, vec2(1.8, 1.0), pix) * (0.6 + smoothstep(0.65, 0.35, b.r)) + flakes(p + 0.02, 140.0, vec2(1.1), pix) + 0.55 * rows;
      veil += (1.0 - veil) * 0.75 * smoothstep(-0.4, 3.8, sheet);
    }
  }
  gl_FragColor = vec4(vec3(sum, 1.0 - left) * far, veil * far);
  gl_FragColor.rg += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; // so that no steps of 8 bits show in dark clouds
}`;

/** What `fields()` says, worked out beforehand. */
export const FIELDS = /* glsl */ `
${PLACE}
void main() {
  vec2 m = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  gl_FragColor = fields(uAt + m * 14000.0 / max(1.0 - length(m), 0.01));
}`;
