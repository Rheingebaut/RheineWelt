// The fields in the ground's shader (src/world/surfaces.ts): rows, furrows, clods and wheel tracks with their relief
// near the camera. The colour of a field comes from the painted picture (paint.ts); this only shares it out between the
// rows and the earth between them, so that both agree wherever one fades into the other.
import * as THREE from 'three';
import { KINDS, MAP_N, MOST, STEP, TRACKS, type Field } from './data';
import { FIELD_LOOK, GROWTH, grows } from './look';

/** What the shader has to know of each field: direction of the rows, kind, seed. In the order of the map. */
export function fieldPlaces(fields: readonly Field[]): THREE.Vector4[] {
  return Array.from({ length: MOST }, (_, i) => {
    const f = fields[i];
    return f ? new THREE.Vector4(f.ux, f.uz, f.kind, f.seed) : new THREE.Vector4(0, 0, 0, 0);
  });
}
/** For tiles without a field: they share the shader of the others. */
export const NO_FIELDS = fieldPlaces([]);

/** Ground classes and fields as one picture: the ground's shader has no room for another. */
export function fieldPicture(map: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(map, MAP_N, MAP_N, THREE.RGBAFormat); // nearest, linear numbers, no smaller levels
  t.needsUpdate = true;
  return t;
}

const looks = KINDS.map((k) => FIELD_LOOK[k]);
const list = (type: string, name: string, of: (l: (typeof looks)[number]) => readonly number[]): string =>
  `const ${type} ${name}[ ${looks.length} ] = ${type}[ ${looks.length} ]( ${looks.map((l) => `${type}( ${of(l).map((v) => v.toFixed(5)).join(', ')} )`).join(', ')} );`;

export const FIELD_PARS = /* glsl */ `
        uniform vec4 uFieldOf[ ${MOST} ];
        vec2 fieldCell( ivec2 at ) { vec4 t = texelFetch( uSurface, clamp( at, ivec2( 0 ), ivec2( ${MAP_N - 1} ) ), 0 ); return t.a > 0.5 ? vec2( 0.0 ) : floor( t.gb * 255.0 + 0.5 ); } // which one, steps to its edge
        ${list('vec3', 'F_SOIL', (l) => l.soil)}
        ${list('vec3', 'F_LEAF', (l) => l.leaf)}
        const float F_GROWS[ ${looks.length} ] = float[ ${looks.length} ]( ${KINDS.map((k) => (grows(k) ? '1.0' : '0.0')).join(', ')} );
        ${list('vec4', 'F_ROW', (l) => [l.row, l.cover, l.relief, l.tracks ? 1 : 0])}`;

/** Metres from the eye at which the rows have faded into the painted picture. */
const FADE = [170, 260] as const;

/** Goes after the ground's own colouring and before `winterGreen`: changes c, groundSlope, groundRough, groundShine. `fieldPhoto`: the painted picture. */
export const FIELD_COLOUR = /* glsl */ `
          vec2 fdx = dFdx( vGroundXZ ), fdz = dFdy( vGroundXZ );
          float fieldK = 1.0 - smoothstep( ${FADE[0].toFixed(1)}, ${FADE[1].toFixed(1)}, camDist );
          int fieldN = fieldK > 0.0 ? int( fieldCell( ivec2( floor( st + 0.5 ) ) ).x ) : 0;
          vec4 fo = fieldN > 0 ? uFieldOf[ fieldN - 1 ] : vec4( 0.0 );
          if ( fo.x != 0.0 || fo.y != 0.0 ) {
            int kind = int( fo.z + 0.5 );
            vec4 row = F_ROW[ kind ];
            vec2 over = vec2( - fo.y, fo.x );
            float v = dot( vGroundXZ, over ), pv = dot( abs( over ), abs( fdx ) + abs( fdz ) ); // metres across the rows, and in one pixel
            ivec2 at = ivec2( floor( st ) );
            vec2 part = fract( st );
            vec4 near4 = vec4( fieldCell( at ).y, fieldCell( at + ivec2( 1, 0 ) ).y, fieldCell( at + ivec2( 0, 1 ) ).y, fieldCell( at + ivec2( 1, 1 ) ).y ) * ${STEP.toFixed(2)};
            float edge = mix( mix( near4.x, near4.y, part.x ), mix( near4.z, near4.w, part.x ), part.y );
            vec4 e1 = textureLod( uDetail, vGroundXZ * 1.63, log2( max( px * 417.0, 1.0 ) ) ), e2 = textureLod( uDetail, vGroundXZ * 0.31, log2( max( px * 79.0, 1.0 ) ) );

            row.y = mix( row.y, min( ${GROWTH.most.toFixed(2)}, row.y * ( ${GROWTH.least.toFixed(2)} + ${GROWTH.more.toFixed(2)} * fract( fo.w * 13.7 ) ) ), F_GROWS[ kind ] ); // sown early or late
            vec3 fmean = mix( F_SOIL[ kind ], F_LEAF[ kind ], row.y );
            // no field was worked as evenly as the next, nor in all its places: lines come and go, and fade with the distance
            float patchy = textureLod( uDetail, vGroundXZ * 0.021 + fo.w, 0.0 ).a;
            float lines = mix( 1.0, 0.2 + 0.5 * fract( fo.w * 5.3 ), smoothstep( 25.0, 130.0, camDist ) ) * mix( 0.45 + 1.1 * patchy, 1.0, nearK );

            // rows: 1 in the middle of one, 0 between; where they are finer than a pixel, their share of the ground
            float bent = v + ( e2.r - 0.5 ) * row.x * 0.5;
            float phase = bent / row.x, fw = pv / row.x, seen = ( 1.0 - smoothstep( 0.3, 0.75, fw ) ) * min( lines, 1.0 );
            float mid = 1.0 - abs( fract( phase ) - 0.5 ) * 2.0; // 0 between the rows, 1 in the middle
            float rag = ( e1.a - 0.5 ) * 0.9, soft = 0.16 + fw;
            float k = mix( row.y, smoothstep( 1.0 - row.y - soft, 1.0 - row.y + soft, mid + rag ), seen );
            float turn = 6.2831853 * phase;
            float rise = sin( turn ) * row.z * seen;
            if ( kind == 3 ) { // turned earth leans to one side
              k = mix( row.y, 0.5 - 0.5 * cos( turn ) + ( e1.a - 0.5 ) * 0.7, seen );
              rise = ( sin( turn ) + 0.45 * sin( 2.0 * turn ) ) * row.z * seen;
            }
            // seen flat, what stands in the rows hides the earth between them
            float flat1 = smoothstep( 0.72, 0.97, 1.0 - abs( dot( normalize( vViewPosition ), ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) );
            if ( row.w > 0.5 && kind < 3 || kind == 6 || kind == 7 ) k = mix( k, 1.0, 0.55 * flat1 * ( 1.0 - 0.6 * nearK ) );
            vec3 full = mix( fieldPhoto, fmean * dot( fieldPhoto, vec3( 0.3, 0.6, 0.1 ) ) / dot( fmean, vec3( 0.3, 0.6, 0.1 ) ), 1.0 - smoothstep( 15.0, 90.0, camDist ) ); // near: the true hue, that of the plants
            vec3 fc = full * mix( F_SOIL[ kind ], F_LEAF[ kind ], clamp( k, 0.0, 1.0 ) ) / fmean;
            vec2 fs = over * rise;

            // wheel tracks, pressed in
            if ( row.w > 0.5 ) {
              float tv = mod( v, ${TRACKS.period.toFixed(1)} ) - ${TRACKS.middle.toFixed(1)}, off = abs( tv ) - ${TRACKS.half.toFixed(1)};
              float track = ( 1.0 - smoothstep( ${(TRACKS.wide / 2 - 0.06).toFixed(2)}, ${(TRACKS.wide / 2 + 0.06).toFixed(2)} + pv, abs( off ) ) ) * ( 1.0 - smoothstep( 0.2, 0.7, pv ) );
              float lug = sin( dot( vGroundXZ, fo.xy ) * 24.0 + abs( off ) * 14.0 ) * ( 1.0 - smoothstep( 0.04, 0.12, px ) );
              fc = mix( fc, full * F_SOIL[ kind ] / fmean * ( 0.82 + 0.1 * lug ), track * 0.85 );
              fs = mix( fs, over * off * sign( tv ) * 1.6 + fo.xy * lug * 0.15, track );
            }

            // crumbs and clods, coarse where it is ploughed
            float loose = 1.0 - clamp( k, 0.0, 1.0 ) * ( kind < 3 || kind == 6 || kind == 7 ? 0.7 : 0.0 );
            float coarse = kind == 3 ? 1.0 : kind == 9 ? 0.6 : 0.35;
            fs += ( ( e1.gb - 0.5 ) * 1.1 * fineK + ( e2.gb - 0.5 ) * 0.7 * midK ) * loose * coarse;
            fc *= 1.0 + ( e1.a - 0.5 ) * 0.5 * fineK * loose + ( e2.a - 0.5 ) * 0.16 * midK;
            if ( nearK > 0.0 && K_LAYER[ 7 ] >= 0.0 ) {
              float s7 = K_SCALE[ 7 ];
              fc *= mix( vec3( 1.0 ), textureGrad( uKitC, vec3( vGroundXZ * s7, K_LAYER[ 7 ] ), fdx * s7, fdz * s7 ).rgb / uKitMean[ int( K_LAYER[ 7 ] + 0.5 ) ], 0.55 * nearK * loose );
            }

            // the grass at the edge keeps what the ground made of it
            float in1 = fieldK * smoothstep( 0.55, 0.95 + min( px, 0.6 ), edge + ( e2.a - 0.5 ) * 0.5 );
            c = mix( c, fc, in1 );
            groundSlope = mix( groundSlope, fs, in1 );
            groundRough = mix( groundRough, 0.96, in1 );
            groundShine = mix( groundShine, 0.2, in1 );
          }`;
