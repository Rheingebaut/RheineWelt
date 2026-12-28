// The land to the horizon (switch `farLand`): fields, woods, towns and water where the far view has no pictures, and beyond
// all data. A coarse map says what is where (tools/bake/far_land.py), the shader draws the rest from the place alone.
import * as THREE from 'three';
import mapUrl from '@region/content/far/land.webp?url';
import box from '@region/content/far/land.json';
import { LAND } from '../../vendor/ruhrside/land/shaders';
import { read } from '../files';
import { dark } from '../night/dark';

/** Metres at which the haze is closed over this land; the camera itself sees 5.5 km (`WITHIN_SIGHT` in materials.ts). */
export const LAND_END = 14000;
/** Towards the edge of the map the haze closes over so many metres, whatever the distance. */
const RIM = 3000;

const nothing = new THREE.DataTexture(new Uint8Array([0, 0, 255, 255]), 1, 1);
nothing.needsUpdate = true;
const map = { value: nothing as THREE.Texture };
const at = { value: new THREE.Vector4(box.x0, box.z0, 1 / (box.width * box.step), 1 / (box.height * box.step)) };
const night = { get value() { return NIGHT.set(Math.min(1, dark.value * 2), 0.5); } };
const NIGHT = new THREE.Vector2();

/** Fetches the map; until it is there, and without it, all is fields. */
export async function loadLand(): Promise<void> {
  const picture = await createImageBitmap(await (await read(mapUrl)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(picture);
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  map.value = t;
}

/** How far the haze has closed because the map ends there, 0 … 1; `p` = place on the map. */
export const LAND_RIM = /* glsl */ `
float landRim( vec2 p ) { vec2 e = min( p - uLandAt.xy, uLandAt.xy + 1.0 / uLandAt.zw - p ); return 1.0 - smoothstep( 0.0, ${RIM.toFixed(1)}, min( e.x, e.y ) ); }`;

/** For a standard material that has `vGroundXZ`; its haze is closed in materials.ts. */
export function drawLand(s: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(s.uniforms, { uLandMap: map, uLandAt: at, uFarNight: night });
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uLandMap; uniform vec4 uLandAt; uniform vec2 uFarNight;
vec3 uHazeDir = vec3( 0.4, 0.8, 0.4 ); // the way to the sun
${LAND}${LAND_RIM}`)
    .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
      #if NUM_DIR_LIGHTS > 0
      uHazeDir = directionalLights[ 0 ].direction * mat3( viewMatrix );
      #endif
      vec2 landP = vGroundXZ, landTo = - ( - vViewPosition * mat3( viewMatrix ) ).xz;
      float landUp = max( ( vViewPosition * mat3( viewMatrix ) ).y, 0.0 ), landPx = landPoint( landP ), landSharp = 1.0 - smoothstep( 6.0, 16.0, min( length( dFdx( landP ) ), length( dFdy( landP ) ) ) );
      vec3 landIs = texture2D( uLandMap, ( landP - uLandAt.xy ) * uLandAt.zw ).rgb;
      float landWay = ( landIs.b * 255.0 - 127.0 ) * 2.0; // m to the water's edge
      float landDry = 1.0 - clamp( 0.5 - landWay / max( landPx, 1.0 ), 0.0, 1.0 ) * min( 1.0, 60.0 / landPx );
      float landBuilt = smoothstep( 0.4, 0.52, landIs.r + 0.5 * ( landNoise( landP / 170.0 ) - 0.5 ) ) * smoothstep( 28.0, 40.0, landWay );
      vec2 landGlow = vec2( 0.0 );
      {
        vec2 back = landTo / max( landUp, 0.04 * length( landTo ) + 0.1 );
        float rough = landNoise( landP / 60.0 ) * 0.6 + landNoise( landP / 23.0 ) * 0.4, hedge = 0.0, over = 0.0;
        float wood = smoothstep( 0.46, 0.54 + landPx * 0.002, landIs.g + ( rough - 0.5 ) * 0.8 );
        if ( landWay < 26.0 ) wood = max( wood, smoothstep( 26.0, 20.0, landWay ) * smoothstep( 0.42, 0.5, landNoise( landP / 19.0 ) ) );
        vec3 c = vec3( 0.0 );
        if ( landBuilt < 1.0 ) {
          if ( wood < 1.0 ) {
            c = landField( landP, landPx, hedge );
            if ( landPx < 30.0 ) { landField( landP + back * 4.0, landPx, over ); over *= 1.0 - smoothstep( 20.0, 30.0, landPx ); } // hedges stand up
            c = mix( c, vec3( 0.036, 0.052, 0.021 ), max( hedge, over ) );
          }
          if ( wood > 0.0 ) c = mix( c, mix( vec3( 0.025, 0.039, 0.017 ), vec3( 0.043, 0.059, 0.023 ), landNoise( landP / 70.0 ) ) * landCrowns( landP, landPx ) * mix( 0.8, 1.15, landSpots( landP, landPx ) ), wood );
        }
        if ( landBuilt > 0.0 ) c = mix( c, landTown( landP, back, landPx, landSharp, landGlow ), landBuilt );
        // the lower one looks over the land, the more one sees of trees and houses from the side
        float sides = ( 1.0 - exp( - length( back ) * mix( 0.025, 0.15, max( wood, landBuilt ) ) ) ) * ( 1.0 - 0.5 * landBuilt * landSharp ) * smoothstep( 0.0, 25.0, landWay ) * ( 1.0 - 0.6 * smoothstep( 25.0, 110.0, landPx ) );
        c = mix( c, c * 0.4 + vec3( 0.036, 0.05, 0.022 ) * mix( 1.8, 1.0, smoothstep( -0.6, 0.6, dot( landTo, uHazeDir.xz ) / max( length( landTo ), 1.0 ) ) ), sides * ( 1.0 - landBuilt * landSharp ) );
        diffuseColor.rgb = mix( vec3( 0.012, 0.021, 0.022 ), c, landDry );
      }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( 0.12, 1.0, landDry );')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if ( uFarNight.x > 0.0 && landBuilt > 0.0 ) totalEmissiveRadiance += ( landLamps( landP, landPx ) * landGlow.x + vec3( 1.0, 0.66, 0.36 ) * landGlow.y ) * uFarNight.x * landBuilt * 0.35;`);
}
