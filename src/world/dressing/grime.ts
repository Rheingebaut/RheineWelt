// Dirt of the street on posts, traffic lights and bins, in the shader of the parked cars' opaque material: points with 4/4 in their
// fourth colour channel get it. It is worked out from the place of the copy, so no two copies are alike and none changes between
// visits: dust on what lies flat, splashes at the foot, dark and pale marks of rain below edges, green algae on the side that
// looks north, and remains of stickers at hand height on what is as thin as a post. Glossy plastic (the bins) sheds most of it. No picture, no shader program more.
export const GRIMY = 4;

export const grimeVertex = {
  head: 'flat varying float vSeed; varying vec3 vSpot; varying vec3 vWorldTurn;',
  body: `vSpot = position; vSeed = 0.; vWorldTurn = normal;
#ifdef USE_INSTANCING
  vSeed = fract(sin(dot(floor(instanceMatrix[3].xz * 4.), vec2(12.9898, 78.233))) * 43758.5453); vWorldTurn = mat3(instanceMatrix) * normal;
#endif`,
};

export const grimeFragment = {
  head: `flat varying float vSeed; varying vec3 vSpot; varying vec3 vWorldTurn;
float grimeDice(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 9173.13); }
float grimeNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(grimeDice(i), grimeDice(i + vec2(1., 0.)), f.x), mix(grimeDice(i + vec2(0., 1.)), grimeDice(i + 1.), f.x), f.y); }
/** rough = of the clean thing. Returns how dirty the spot is, for the roughness. */
float grime(inout vec3 c, float rough) {
  vec3 n = normalize(vWorldTurn); vec3 p = vSpot;
  float s = vSeed, much = (.4 + .6 * s) * mix(.3, 1.25, smoothstep(.2, .4, rough)), far = smoothstep(30., 8., length(vViewPosition));
  float along = p.x + p.z * 1.37 + s * 13.;
  float broad = grimeNoise(vec2(along * 11., p.y * 4.)), upright = 1. - abs(n.y);
  float dust = smoothstep(.35, .95, n.y) * (.4 + .4 * broad), splash = smoothstep(.5, .02, p.y) * (.15 + .7 * broad);
  float dirt = clamp(much * (dust + splash), 0., .75);
  c = mix(c, vec3(.19, .165, .13), dirt);
  float run = smoothstep(.55, .95, grimeNoise(vec2(along * 85., p.y * 2.2))) * upright * far;
  c *= 1. - .5 * much * run;
  c += vec3(.05, .047, .04) * much * smoothstep(.62, .98, grimeNoise(vec2(along * 60. + 31., p.y * 1.7))) * upright * far;
  float green = smoothstep(.15, .9, -n.z) * smoothstep(.45, .85, broad + .35 * grimeDice(vec2(s, 3.)) - .05 * p.y) * .65;
  c = mix(c, vec3(.05, .068, .022), min(.8, green * 1.3));
  float r = length(p.xz);
  if (r < .1 && p.y > 1.4 && p.y < 2.1 && far > 0.) { // posts only: paper that somebody tore off again
    float turn = atan(p.z, p.x);
    for (int i = 0; i < 3; i++) {
      vec2 k = vec2(s * 7., float(i));
      if (grimeDice(k) > .75) continue;
      vec2 at = vec2(abs(mod(turn - 6.2832 * grimeDice(k + 1.) + 3.1416, 6.2832) - 3.1416) * r, p.y - 1.5 - .5 * grimeDice(k + 2.));
      vec2 half_ = vec2(.022 + .02 * grimeDice(k + 3.), .025 + .035 * grimeDice(k + 4.));
      float torn = grimeNoise(vec2(at.x * 90., at.y * 90.) + k * 9.), whole = grimeDice(k + 5.);
      float on = step(at.x, half_.x) * step(abs(at.y), half_.y) * smoothstep(.42, .5, torn + whole * .6 - .12);
      vec3 paper = mix(vec3(.5, .48, .42), mix(vec3(.35, .07, .05), vec3(.06, .16, .3), grimeDice(k + 6.)), step(.66, whole) * .8);
      c = mix(c, paper * (.75 + .35 * torn), on * far); dirt = mix(dirt, .7, on);
    }
  }
  return max(dirt, green);
}`,
};
