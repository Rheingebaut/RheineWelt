// What the house materials (../houses.ts) draw in addition when the fronts have depth. No material of its own and no
// picture: the wall material and the kit material get a branch each, so the number of shader programs stays what it was.
import type * as THREE from 'three';
import { skySeen } from '../look';
import { surfaceClock } from '../surfaces';

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const on = (s: string, at: string, more: string): string => s.replace(`#include <${at}>`, `#include <${at}>\n${more}`);

/** Bricks, tiles and grain by maths. What is finer than a pixel turns into its average instead of shimmering. */
const MATTER = /* glsl */ `
float seen(float size, float fw) { return clamp(1.6 - fw * 2.4 / size, 0., 1.); }
/** 1 on a stone, 0 in the joint; fall = how the surface drops towards the joint. */
float stone(vec2 at, vec2 size, float shift, float joint, vec2 fw, out vec2 id, out vec2 fall) {
  vec2 q = at / size; id.y = floor(q.y); q.x += shift * mod(id.y, 2.); id.x = floor(q.x);
  vec2 f = (fract(q) - .5) * size, edge = size * .5 - abs(f);
  vec2 k = smoothstep(vec2(joint * .5) - fw * .5, vec2(joint * .5) + fw * .5 + .001, edge);
  k = mix(1. - joint / size, k, clamp(1.6 - fw * 8. / size, 0., 1.)); // far off: the average
  fall = sign(f) * (1. - smoothstep(vec2(joint * .5), vec2(joint * 1.6), edge));
  return k.x * k.y;
}
vec2 grainFall(vec2 p) { float a = bn(p); return vec2(a - bn(p + vec2(.35, 0.)), a - bn(p + vec2(0., .35))); }`;

/** The slope of what the maths draws takes the place of the picture's relief. */
const RELIEF = '#include <normal_fragment_maps>\n#ifdef USE_NORMALMAP_TANGENTSPACE\n if (uMatter >= 0) normal = normalize( tbn * vec3( matterFall, 1. ) );\n#endif';
const BRICK = `vec2 id, fall; float in1 = stone(at, vec2(.25, .0813), .5, .011, fw2, id, fall), near = seen(.06, fw), mid = seen(.22, fw);
    float one = bh(id + floor(age * 97.)), two = bh(id * 1.7 + 4.);
    vec3 b = vColor.rgb * (1. + mid * ((one - .5) * .46 - step(.93, two) * .3)); b *= mix(vec3(1.), vec3(1.08, .98, .9), (two - .5) * mid);
    b *= 1. + near * .24 * (bn(at * 70.) - .5);
    vec3 mortar = mix(vec3(.34, .32, .29), vColor.rgb, .25);
    c = mix(mortar, b, in1) * 1.06; fall1 = (fall * .55 + grainFall(at * 60.) * .5) * near;`;
/** By number: `uMatter` picks one, so all walls share one program and all roofs another, as before. */
const MATERIAL: Record<string, string> = {
  // 24 by 7.1 cm with joints of 1 cm: courses of a real wall, every brick in a tone of its own
  brick: BRICK,
  // plaster: felted smooth, scratched or combed, by house; some of it mended
  render: `float kind = fract(age * 7.3), near = seen(.02, fw), mid = seen(.12, fw);
    c = vColor.rgb * (1. + near * .18 * (bn(at * 60.) - .5) + mid * .12 * (bn(at * 13.) - .5));
    c *= mix(1., .94 + .1 * age, smoothstep(.70, .72, bn(at * vec2(.35, .5) + age * 31.)));
    fall1 = grainFall(at * (kind < .4 ? 95. : 55.)) * near * (kind < .4 ? .3 : .8) + (kind > .75 ? grainFall(at * vec2(34., 9.)) : grainFall(at * 21.)) * mid * .3;`,
  // slabs of a storey's height with open joints
  concrete: `vec2 id, fall; float in1 = stone(at, vec2(3., 1.4), 0., .02, fw2, id, fall), near = seen(.02, fw), mid = seen(.1, fw);
    c = vColor.rgb * (.95 + .1 * bh(id + floor(age * 97.))) * (1. + near * .14 * (bn(at * 55.) - .5) + mid * .12 * (bn(at * 5.) - .5));
    c *= mix(1. - .5 * mid, 1., in1); fall1 = fall * .5 * mid + grainFall(at * 60.) * .3 * near;`,
  // pantiles: rows of 34 cm that lie over each other, waves of 21 cm. Each measure fades by itself: first the single tile, then the waves,
  // then the rows, and last bands of three rows, so that a roof keeps its courses to about 80 m and is a plain tone beyond
  tiles: `float nx = seen(.05, fw2.x), ny = seen(.16, fw2.y), waves = seen(.213, fw2.x), rows = seen(.34, fw2.y), bands = seen(1.02, fw2.y);
    vec2 q = vec2(at.x / .213, at.y / .34), id = floor(q), f = fract(q); float wave = -cos(f.x * 6.2832);
    c = vColor.rgb * (1. + min(nx, ny) * .32 * (bh(id + floor(age * 97.)) - .5) + rows * .12 * (bh(vec2(id.y, age)) - .5)) * (1. + waves * .16 * wave);
    c *= mix(mix(.93, .93 - .20 * cos(f.y * 6.2832 - .6), rows), .5 + .5 * smoothstep(0., .13, f.y), ny);
    c *= 1. + (1. - ny) * bands * (.16 * (bh(vec2(floor(q.y / 3.), age * 7.)) - .5) - .09 * cos(q.y / 3. * 6.2832));
    fall1 = vec2(-sin(f.x * 6.2832) * .6 * nx, (1. - smoothstep(.0, .12, f.y)) * -.5 * ny);`,
  slate: `vec2 id, fall; float in1 = stone(at, vec2(.25, .2), .5, .006, fw2, id, fall), mid = seen(.16, fw);
    c = vColor.rgb * (1. + mid * .4 * (bh(id + floor(age * 97.)) - .5)) * mix(1., .6 + .4 * in1, mid);
    fall1 = fall * vec2(.3, .5) * mid;`,
};

/** Light without the sun: brighter and warmer on the sun's side, blue on the other, and warm from the ground below. */
const air = (shade: string, low: string): string => /* glsl */ `#include <aomap_fragment>
  #if NUM_DIR_LIGHTS > 0
  { vec3 nW = inverseTransformDirection(normal, viewMatrix), sW = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
    float to = dot(normalize(nW.xz + 1e-4), normalize(sW.xz + 1e-4)) * (1. - abs(nW.y));
    reflectedLight.indirectDiffuse *= ${shade} * (1. + .14 * to) * mix(vec3(.96, 1., 1.07), vec3(1.05, 1., .94), .5 + .5 * to) * (1. + vec3(.10, .08, .05) * ${low}); }
  #endif`;

/** Walls and roofs: their matter; on walls also shade and soot under the eaves and damp above the ground; every house in its own measure. */
export function wallDepth(s: Shader, name: string, roof: boolean, uvUnit: number): void {
  const kinds = roof ? ['tiles', 'slate'] : ['render', 'brick', 'concrete'];
  const matter = kinds.map((k, i) => `if (uMatter == ${i}) { ${MATERIAL[k]} }`).join(' else ');
  s.uniforms.uMatter = { value: kinds.indexOf(name === 'clinker' ? 'brick' : name) }; // -1: gravel and felt keep their picture
  s.vertexShader = on(on(s.vertexShader, 'common', 'varying float vAlong;'), 'begin_vertex', `vAlong = uv.x / ${uvUnit}.;`);
  // houses.ts has put its own noise and dirt in before: this comes between the picture and that dirt
  s.fragmentShader = s.fragmentShader.replace('void main() {', `varying float vAlong; uniform int uMatter;\n${MATTER}\nvoid main() {`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
    vec2 matterFall = vec2(0.); float matterShade = 1.;
    // the colour of the house is its number: one house, one measure of age
    float age = fract(sin(dot(floor(vColor.rgb * 255. + .5), vec3(12.99, 78.23, 37.72))) * 4375.85);
    {
      vec2 at = vec2(vAlong, vUp), fall1 = vec2(0.), fw2 = fwidth(at); float fw = max(fw2.x, fw2.y); vec3 c = diffuseColor.rgb;
      ${matter}
      float broad = bn(at * vec2(.16, .3) + age * 40.), cloud = bn(at * vec2(.9, .55) + age * 90.);
      c *= (.90 + .18 * broad) * (.94 + .12 * cloud);
      ${roof ? 'c = mix(c, c * vec3(.62, .72, .5), smoothstep(.5, .85, bn(at * .7 + age * 21.)) * (.15 + .4 * age)); // moss' : `float below = vColor.a * 20.;
      // rain runs down in narrow lines from the eaves
      float line = bn(vec2(at.x * 3.1 + age * 70., vUp * .12)) * .7 + .3 * bn(vec2(at.x * 11., vUp * .3));
      c *= 1. - (.06 + .16 * age) * smoothstep(.5, .8, line) * step(below, 19.) * exp(-max(below, 0.) * .3);
      // damp and green above the ground, soot of the street below the first floor
      c = mix(c, c * vec3(.62, .65, .55), smoothstep(.8 + .5 * age, .0, vUp + (cloud - .5) * .9) * (.3 + .4 * age));
      c *= 1. - .08 * smoothstep(4.5, 1., vUp + cloud);
      matterShade = (1. - .42 * exp(-max(below, 0.) * 2.4) * step(below, 19.)) * (1. - .36 * exp(-max(vUp, 0.) * 4.5));
      c *= mix(1., matterShade, .45);`}
      diffuseColor.rgb = max(c, vec3(.004)); matterFall = fall1;
    }`)
    .replace('#include <normal_fragment_maps>', RELIEF)
    .replace('#include <aomap_fragment>', air('matterShade', roof ? '0.' : 'exp(-max(vUp, 0.) * .5)'));
}

/** What the panes of a wall mirror: the game's own sky of the moment with its clouds (`scene.environment`, which the weather keeps up to date), a little
 *  blurred, and below it a calm band of fronts and street. It depends on the place on the wall and the direction alone, never on the window, so that
 *  one picture runs on from pane to pane. */
const MIRRORED = /* glsl */ `
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
uniform float uSkySeen;
vec3 mirrored(vec3 p, vec3 r, vec3 n, vec3 lit, float ground) {
  vec3 sky = textureLod(envMap, envMapRotation * vec3(r.x, max(r.y, .02), r.z), roughnessToMip(.07)).rgb * uSkySeen;
  sky = mix(vec3(dot(sky, vec3(.25, .6, .15))), sky, .68) * vec3(.94, 1., .97); // coated glass takes some of the blue and leans to green
  vec3 q = p + r * (21. / max(dot(r, n), .2)); // 21 m to the other side; at flat angles no farther than 100 m
  float y = q.y - ground;
  vec3 fronts = mix(vec3(.34, .34, .335), vec3(.46, .44, .41), smoothstep(-1., 3., y)) * lit;
  return mix(sky, fronts, smoothstep(11., 4., y) * .85);
}
#endif`;

/** Behind the pane of a home. By day the glass evens out what is behind it; at night an unlit room is all but black. Lamps are warm; a television,
 *  the one cool light, is rare and dim. `TV`: whether this room has one on. */
const HOME_GLASS = (tv: string): string => /* glsl */ `if (glass && vPF.y < .5) {
  diffuseColor.rgb = mix(vec3(.045, .052, .06), diffuseColor.rgb, .6) * mix(1., .45, uNight);
  float shine = dot(kitGlow, vec3(.3, .59, .11));
  if (${tv}) kitGlow = shine * vec3(.07, .10, .14) * (.8 + .2 * bn(vec2(uTv * 2.3, vSeed * 90.)));
  else kitGlow = mix(kitGlow, shine * vec3(1.24, .93, .54), smoothstep(.62, .95, kitGlow.b / max(kitGlow.r, 1e-4)));
}`;

/** Before the room of a shop: a low stage with goods in two rows, each at its own depth, so that they shift against the room when one walks past. */
const DISPLAY = /* glsl */ `
vec3 display(vec3 r, vec3 p, vec3 rd, float service, float seed, vec2 wh) {
  vec3 hit = p + rd * ((-5. - p.z) / rd.z);
  r *= .55 + .45 * smoothstep(2.9, 1.4, abs(hit.x)); // corners far from the lamps
  for (int i = 1; i >= 0; i--) {
    float z = i > 0 ? -.75 : -.38, cellw = service > .5 ? 1.3 : .62;
    vec3 q = p + rd * ((z - p.z) / rd.z); if (abs(q.x) > wh.x * .5 + .3) continue;
    float k = q.x / cellw + float(i) * .5 + seed * 7., id = floor(k), x = (fract(k) - .5) * cellw, y = q.y - .42;
    float a = bh(vec2(id, seed * 91. + float(i))), c = bh(vec2(id * 3.1, seed * 47.)), shape = 0.; vec3 col;
    if (service > .5) { // plants on the sill
      float leaf = length(vec2(x, (y - .33) * .9)) + .12 * bn(vec2(q.x, y) * 22.);
      shape = a > .45 ? max(step(abs(x), .08) * step(y, .16), step(leaf, .22)) : 0.; col = y < .15 ? vec3(.30, .14, .08) : vec3(.05, .10, .035) * (.6 + bn(q.xy * 40.));
    } else if (a > .62) { // a dummy with clothes
      float w = y > 1.02 ? .075 : y > .5 ? .19 - .06 * abs(y - .85) : .15; shape = step(abs(x), w) * step(y, 1.22) * step(.02, abs(y - 1.03));
      col = y > 1.02 ? vec3(.5, .46, .4) : mix(vec3(c, .3, 1. - c), vec3(.35), .55) * .5;
    } else if (a > .18) { float h = .18 + .5 * c; shape = step(abs(x), .1 + .12 * c) * step(y, h); col = mix(vec3(a, c, .4), vec3(.4), .5) * (.45 + .25 * step(h - .05, y)); }
    if (y < 0.) { shape = 1.; col = vec3(.30, .28, .25) * (.6 + .4 * smoothstep(-.42, 0., y)); }
    shape *= step(0., q.y);
    r = mix(r, col * (.7 + .3 * smoothstep(-.2, .2, x)) * (i > 0 ? .6 : .85), shape);
  }
  return r;
}`;

/** Kit: doors of steel and wood that age, lamps beside doors, and the shade inside every opening. */
export function kitDepth(s: Shader): void {
  s.uniforms.uSkySeen = skySeen;
  s.uniforms.uTv = surfaceClock;
  // the evening's homes (../night/evening.ts) say themselves which room has a television
  const tv = s.fragmentShader.includes('vec4 vHome') ? 'fract(vHome.w * 7.7 + vHome.y) >= .92' : 'fract(vSeed * 57.7) > .97';
  s.vertexShader = on(on(s.vertexShader, 'common', 'flat varying vec3 vAcross; flat varying float vFoot;'), 'project_vertex', 'vFoot = instanceMatrix[3].y; vAcross = (viewMatrix * modelMatrix * vec4(instanceMatrix[0].xyz, 0.)).xyz;');
  s.fragmentShader = on(s.fragmentShader, 'envmap_physical_pars_fragment', MIRRORED) // it reads the sky picture
    .replace('vec3 shopRoom(', 'uniform float uTv; flat varying vec3 vAcross; flat varying float vFoot;\nvec3 shopRoom(')
    .replace('vec3 room(vec3 p', `${DISPLAY}\nvec3 room(vec3 p`)
    // by day the room is dim behind the pane; its lamps count at night
    .replace('kitGlow = r * .35; }', 'r = display(r, vL, normalize(vL - vCamL), step(1.5, vPF.y), vSeed, vWH); kitGlow = r * .16; }')
    .replace('if (vKind > 5.5) {', /* glsl */ `if (vKind > 6.5) {
        float own = fract(vSeed * 37.7), hi = vWH.y - vL.y;
        if (vKind > 9.5) { // bricks set on edge over an opening
          float n = vL.x / .0813, w1 = fwidth(n) * .5, near = clamp(1.6 - fwidth(vL.x) * 40., 0., 1.);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.33, .31, .28), diffuseColor.rgb * (.8 + .4 * bh(vec2(floor(n), own))), smoothstep(.44 + w1, .44 - w1, abs(fract(n) - .5))), near);
        } else if (vKind > 7.5 && vKind < 8.5) { // lamp
          diffuseColor.rgb = vec3(.8, .78, .72);
          kitGlow = vec3(1., .66, .34) * 2.6 * lampNow(uNight, .15 + .5 * own);
        } else if (vKind > 8.5) { // wood: grain along the boards, bleached and cracked where rain gets
          float grain = bn(vec2(vL.x * 70. + own * 90., vL.y * 2.2)) * .6 + bn(vec2(vL.x * 190., vL.y * 5.)) * .4;
          diffuseColor.rgb *= .84 + .3 * grain;
          diffuseColor.rgb *= mix(vec3(.62, .60, .55), vec3(1.), smoothstep(-.02, .3 + .25 * own, vL.y + (grain - .5) * .2));
        } else { // painted steel: dull patches, dirt from the lintel, splashes and rust at the foot
          float patchy = bn(vec2(vL.x * 1.3 + own * 50., vL.y * 1.1));
          float run = bn(vec2(vL.x * 16. + own * 80., vL.y * .7)) * bn(vec2(vL.x * 5. + own * 20., 1.));
          diffuseColor.rgb *= .88 + .18 * patchy;
          diffuseColor.rgb *= 1. - .38 * smoothstep(.16, .5, run) * exp(-hi * 1.2);
          float foot = exp(-max(vL.y, 0.) * 5.) * (.45 + .7 * patchy);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .115, .09), .5 * foot);
          float rust = smoothstep(.62, .8, bn(vec2(vL.x * 9. + own * 33., vL.y * 5.))) * exp(-max(vL.y - .04, 0.) * 9.) * step(.45, own);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .065, .025), .75 * rust);
        }
      } else if (vKind > 5.5) {`)
    // painted and stone parts are never one flat tone
    .replace('diffuseColor.rgb = vOwn * vT;', `diffuseColor.rgb = vOwn * vT;
          if (vKind > .5 && vKind < 2.5) diffuseColor.rgb *= (.92 + .16 * bn(vL.xy * vec2(1.7, 2.3) + vSeed * 40. + vFoot * 3.)) * mix(1., .93 + .14 * bn(vL.xy * 60. + vL.z * 40.), clamp(1.6 - length(fwidth(vL)) * 90., 0., 1.));`)
    .replace('#include <roughnessmap_fragment>', `${HOME_GLASS(tv)}\n#include <roughnessmap_fragment>`)
    // glass: the panes of a wall lie in one plane, each window at most a sixth of a degree out of it
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (glass) normal = normalize(normal + normalize(vAcross) * ((fract(vSeed * 91.7) - .5) * .006) + (viewMatrix * vec4(0., 1., 0., 0.)).xyz * ((fract(vSeed * 47.3) - .5) * .006));`)
    // two panes mirror a sixth head-on and nearly all at a flat angle (three.js works out the rise)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM ) && defined( RE_IndirectSpecular ) && NUM_DIR_LIGHTS > 0
      if (glass) {
        material.specularColor = material.specularColorBlended = vec3(.18);
        vec3 pW = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 lit = (directionalLights[0].color * max(0., dot(directionalLights[0].direction, -nonPerturbedNormal)) + irradiance) * RECIPROCAL_PI;
        radiance = mirrored(pW, reflect(normalize(pW - cameraPosition), inverseTransformDirection(normal, viewMatrix)), inverseTransformDirection(nonPerturbedNormal, viewMatrix), lit, min(cameraPosition.y - 1.7, vFoot - .3)); // one ground for all storeys: the viewer's
      }
      #endif`)
    // the sun comes into an opening only as far as lintel and jamb let it: worked out for every pixel, sharp at any distance
    .replace('#include <lights_fragment_begin>', /* glsl */ `#include <lights_fragment_begin>
      if (vL.z < -.004 && vWH.y > .3) {
        vec3 ax = normalize(vAcross), up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, out3 = cross(ax, up);
        #if NUM_DIR_LIGHTS > 0
          vec3 sun = directionalLights[0].direction;
          vec3 l = vec3(dot(sun, ax), dot(sun, up), dot(sun, out3));
          vec2 hit = vL.xy - l.xy * (vL.z / max(l.z, .02));
          float soft = .006 + .02 * length(fwidth(vL.xy));
          float open = smoothstep(soft, -soft, abs(hit.x) - vWH.x * .5) * smoothstep(soft, -soft, hit.y - vWH.y);
          reflectedLight.directDiffuse *= open; reflectedLight.directSpecular *= open;
          // what frame, sill and pavement in the sun throw back into the sides of the opening
          if (vKind > .5 && vKind < 1.5) reflectedLight.indirectDiffuse += .16 * max(l.z, 0.) * directionalLights[0].color * diffuseColor.rgb * RECIPROCAL_PI;
        #endif
        float deep = min(-vL.z, .3);
        vec2 e = vec2(vWH.x * .5 - abs(vL.x), vWH.y - vL.y);
        insideShade = (1. - .5 * exp(-max(e.y, 0.) / deep * 1.1)) * (1. - .28 * exp(-max(e.x, 0.) / deep * 1.4));
      }`)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= insideShade;')
    .replace('vec3 kitGlow = vec3(0.);', 'vec3 kitGlow = vec3(0.); float insideShade = 1.;');
}

/** Dirt below sills: with a second number of 2 it is the soft shade under whatever stands out of the wall. If the instance says how far that stands out,
 *  the edge of its shadow is worked out from the sun as well: a sill throws one of a few centimetres, too fine for the shadow pictures. */
export function shadeBelow(s: Shader): void {
  s.vertexShader = on(on(s.vertexShader, 'common', 'flat varying float vOut;'), 'project_vertex', 'vOut = iSize.z;');
  s.fragmentShader = on(on(on(s.fragmentShader, 'common', 'flat varying float vOut;'), 'alphamap_fragment', `if (vPS.y > 1.5) {
    diffuseColor.rgb = vec3(.012, .013, .016);
    float fade = vOut > 0. ? .2 : vSz.y;
    diffuseColor.a = vPS.x * pow(1. - clamp(vS.y / fade, 0., 1.), 1.8) * smoothstep(vSz.x * .5 + .05, vSz.x * .5 - .06, abs(vS.x));
  }`), 'lights_fragment_end', /* glsl */ `#if NUM_DIR_LIGHTS > 0
  if (vPS.y > 1.5 && vOut > 0.) {
    vec3 n3 = normalize(vNormal), up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, sun = directionalLights[0].direction;
    vec3 l = vec3(dot(sun, cross(up, n3)), dot(sun, up), dot(sun, n3));
    float below = vS.y - .03, rise = max(l.y, .02), soft = .003 + .7 * fwidth(vS.y);
    float cover = smoothstep(soft, -soft, below * l.z / rise - vOut) * smoothstep(soft, -soft, abs(vS.x + below * l.x / rise) - vSz.x * .5) * step(0., l.z);
    // what the sun alone gives here, after all shadows, against all light
    const vec3 eye = vec3(.3, .59, .11);
    float direct = min(dot(reflectedLight.directDiffuse, eye), dot(directionalLights[0].color * diffuseColor.rgb, eye) * max(l.z, 0.) * RECIPROCAL_PI);
    diffuseColor.a = max(diffuseColor.a, cover * direct / max(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, eye), 1e-6));
  }
  #endif`);
}
