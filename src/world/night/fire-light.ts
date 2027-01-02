// The light of one fire: warm, without shadows, on the ground, the tent, the car and whoever stands there. And the light of
// one burst far away (`burstLight`: fireworks, a burning roof, lightning), which comes from one side over everything alike.
//
// As with the headlights (headlight.ts) this is no lamp of three.js: the number of those is compiled into every lit shader,
// so one more would build them all anew when a fire is lit. A few lines in every lit material read two shared values instead.
import * as THREE from 'three';

const fire = {
  /** In the camera's frame. */
  flAt: { value: new THREE.Vector3() },
  /** Black = off. */
  flLight: { value: new THREE.Color(0, 0, 0) },
  /** x = square of the metres at which nothing of it is left, y = how fast it falls off on the way. */
  flReach: { value: new THREE.Vector2(256, 0.22) },
  /** Towards the burst, in the camera's frame. */
  flSky: { value: new THREE.Vector3(0, 1, 0) },
  /** Black = off. */
  flBurst: { value: new THREE.Color(0, 0, 0) },
};
/** The turning blue lamps of the fire engines: one more such light, whose two beams sweep round. */
const blue = {
  blAt: { value: new THREE.Vector3() },
  /** Black = off. */
  blLight: { value: new THREE.Color(0, 0, 0) },
  /** Where one beam points, in the camera's frame; the other goes the opposite way. */
  blBeam: { value: new THREE.Vector3(1, 0, 0) },
  blReach: { value: 1 },
};
const blueAt = new THREE.Vector3();
const beam = new THREE.Vector3();
/** Of a camp fire. */
const REACH = 16;
const at = new THREE.Vector3();
/** What the fire is set to. While something flashes, its place in the materials is lent to the flash. */
const own = { light: new THREE.Color(0, 0, 0), reach: new THREE.Vector2(256, 0.22) };
const flash = { at: new THREE.Vector3(), light: new THREE.Color(0, 0, 0), reach: new THREE.Vector2(1, 1) };
const towards = new THREE.Vector3(0, 1, 0);

const PARS = 'uniform vec3 flAt; uniform vec3 flLight; uniform vec2 flReach; uniform vec3 flSky; uniform vec3 flBurst; uniform vec3 blAt; uniform vec3 blLight; uniform vec3 blBeam; uniform float blReach;\n';
const LIGHT = /* glsl */ `
#ifdef RE_Direct
if ( flLight.r > 0.0 ) {
  vec3 flTo = flAt - geometryPosition;
  float flFar = dot( flTo, flTo );
  if ( flFar < flReach.x ) {
    float flRim = 1.0 - flFar / flReach.x;
    directLight.direction = normalize( flTo );
    directLight.color = flLight * ( flRim * flRim / ( 1.0 + flFar * flReach.y ) );
    directLight.visible = true;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
}
if ( blLight.b > 0.0 ) {
  vec3 blTo = blAt - geometryPosition;
  float blFar = dot( blTo, blTo );
  if ( blFar < blReach ) {
    float blRim = 1.0 - blFar / blReach, blSide = abs( dot( normalize( blTo ), blBeam ) );
    directLight.direction = normalize( blTo );
    directLight.color = blLight * ( blRim * blRim / ( 1.0 + blFar * 0.012 ) * ( 0.06 + 0.94 * pow( blSide, 14.0 ) ) );
    directLight.visible = true;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
}
if ( flBurst.r + flBurst.g + flBurst.b > 0.0 ) {
  directLight.direction = flSky;
  directLight.color = flBurst;
  directLight.visible = true;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#endif
#include <lights_fragment_maps>`;

/** Adds it to a lit material's shader. The same for all, so it is not part of the program's name. */
export function fireShader(shader: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, fire, blue);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <lights_fragment_maps>', LIGHT);
}

export const fireLight = {
  /** `strength` 0 = out. Colour in the units of look.ts (full sun = 3). A bigger fire reaches further. */
  set(x: number, y: number, z: number, strength: number, reach = REACH): void {
    at.set(x, y, z);
    own.reach.set(reach * reach, 0.22 * (REACH / reach) ** 2);
    own.light.setRGB(10 * strength, 4.4 * strength, 1.35 * strength);
  },
  /**
   * A flash of a fraction of a second at a place (a speed camera). It takes the place of the fire for that long, so it costs
   * nothing. Colour with its strength in it, red above 0; 0, 0, 0 = over, and the fire is back.
   */
  flash(x: number, y: number, z: number, r: number, g: number, b: number, reach: number): void {
    flash.at.set(x, y, z);
    flash.light.setRGB(r, g, b);
    flash.reach.set(reach * reach, 0.02);
  },
  /** Blue lamps at a place, their beams turned to this angle. `strength` 0 = off. */
  blue(x: number, y: number, z: number, angle: number, strength: number, reach = 60): void {
    blueAt.set(x, y, z);
    beam.set(Math.sin(angle), 0, Math.cos(angle));
    blue.blReach.value = reach * reach;
    blue.blLight.value.setRGB(0.25 * strength, 1.1 * strength, 9 * strength);
  },
  /** In the frame of the camera that draws now. */
  aim(camera: THREE.Camera): void {
    const flashes = flash.light.r > 0;
    fire.flLight.value.copy(flashes ? flash.light : own.light);
    fire.flReach.value.copy(flashes ? flash.reach : own.reach);
    if (fire.flLight.value.r > 0) fire.flAt.value.copy(flashes ? flash.at : at).applyMatrix4(camera.matrixWorldInverse);
    if (blue.blLight.value.b > 0) {
      blue.blAt.value.copy(blueAt).applyMatrix4(camera.matrixWorldInverse);
      blue.blBeam.value.copy(beam).transformDirection(camera.matrixWorldInverse);
    }
    const { r, g, b } = fire.flBurst.value;
    if (r + g + b > 0) fire.flSky.value.copy(towards).transformDirection(camera.matrixWorldInverse);
  },
};

/**
 * A light so far away that it comes from the same side everywhere. There is one for the whole game: the last who sets it has it.
 * It throws no shadow and so reaches behind walls as well: keep it weak (the moon is 0.26, full sun 3).
 */
export const burstLight = {
  /** Direction towards it (any length), and its colour with its strength in it; 0, 0, 0 = out. */
  set(x: number, y: number, z: number, r: number, g: number, b: number): void {
    towards.set(x, y, z);
    fire.flBurst.value.setRGB(r, g, b);
  },
};
