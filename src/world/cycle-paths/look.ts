// The look of a red cycle path (switch `cyclePaths`), worked out in the streets' own shader: no texture and no program of its own.
// `vUvM.x` = metres from the border to the walkers towards the street (below 0 lies the border itself), `vUvM.y` = metres along,
// `vMask.x` = age, `vMask.y` = width / 4, `vMask.z` = `treeAt` (plan.ts, lay.ts).
import { BORDER } from './plan';

const n = (v: number): string => v.toFixed(4);

/** Numbers of the kinds; `c` (colour) and `sBump` (relief) are the shader's own at that place. */
export const CYCLE_LOOK = (asphalt: number, paving: number, grey: number, tar: number): string => /* glsl */ `
      if ( vKind == ${asphalt} || vKind == ${paving} || vKind == ${grey} || vKind == ${tar} ) {
        float u = vUvM.x, v = vUvM.y, age = vMask.x, wide = vMask.y * 4.0;
        float pw = max( max( fwidth( u ), fwidth( v ) ), 0.0005 );
        float near = 1.0 - smoothstep( 0.012, 0.05, pw ), one = 1.0 - smoothstep( 0.05, 0.16, pw );
        if ( vKind == ${asphalt} || vKind == ${grey} ) { // grit in the surface, pale stones and dark pores
          float grit = sh( floor( vXZ * 210.0 ) );
          c *= 1.0 + near * ( ( grit - 0.5 ) * 0.3 + 0.35 * step( 0.965, grit ) );
        }
        if ( vKind == ${paving} ) { // concrete stones of 20 by 10 cm in rows across the path; no border: the grey stones go on beside it
          vec2 q = vec2( u / 0.2, v / 0.1 );
          q.x += 0.5 * mod( floor( q.y ), 2.0 );
          vec2 cell = floor( q ), f = q - cell, m = min( f, 1.0 - f ) * vec2( 0.2, 0.1 );
          float a = sh( cell ), joint = 1.0 - smoothstep( 0.002, 0.004 + pw, min( m.x, m.y ) );
          c *= 1.0 + ( a - 0.5 ) * 0.3 * one;
          c = mix( c, vec3( 0.05, 0.044, 0.034 ), joint * mix( 0.12, 0.75, near ) );
          sBump.xy += ( vec2( sh( cell + 3.1 ), sh( cell + 7.7 ) ) - 0.5 ) * 0.12 * one;
        }
        // towards the street an edging stone, towards the walkers a white line (younger paths) or two rows of setts
        if ( vKind != ${tar} && vKind != ${paving} ) {
          float stone = smoothstep( - 0.5 * pw, 0.5 * pw, u - ( wide - 0.08 ) );
          float gap = 1.0 - smoothstep( 0.004, 0.005 + pw, 0.5 - abs( fract( v ) - 0.5 ) );
          c = mix( c, vec3( 0.25, 0.24, 0.215 ) * ( 0.86 + 0.24 * sh( vec2( floor( v ), 4.0 ) ) ) * ( 1.0 - 0.5 * gap * near ), stone );
          float side = smoothstep( - 0.5 * pw, 0.5 * pw, - u );
          if ( age < 0.3 ) {
            float line = side * smoothstep( - 0.5 * pw, 0.5 * pw, 0.15 + u );
            float worn = smoothstep( 0.32, 0.6, sn( vXZ * 7.0 ) * 0.5 + sn( vXZ * 31.0 ) * 0.5 + 0.2 - age * 0.6 );
            c = mix( c, vec3( 0.5, 0.49, 0.45 ), line * worn );
          } else if ( side > 0.0 ) {
            vec2 q = vec2( - u / ${n(BORDER / 2)}, v / 0.11 );
            q.y += 0.5 * floor( q.x );
            vec2 cell = floor( q ), f = q - cell, m = min( f, 1.0 - f ) * vec2( ${n(BORDER / 2)}, 0.11 );
            float a = sh( cell + 11.0 );
            // rounded edges, sand and moss in wide joints
            float joint = 1.0 - smoothstep( 0.006, 0.011 + pw, min( m.x, m.y ) + 0.006 * ( sn( vXZ * 40.0 ) - 0.5 ) );
            vec3 sett = vec3( 0.185, 0.185, 0.182 ) * ( 1.0 + ( a - 0.5 ) * 0.55 * one ) * ( 0.9 + 0.2 * sn( vXZ * 60.0 ) );
            vec3 fill = mix( vec3( 0.06, 0.052, 0.04 ), vec3( 0.045, 0.068, 0.018 ), smoothstep( 0.4, 0.65, sn( vXZ * 1.3 ) + 0.3 * vMask.z ) );
            sett = mix( sett, fill, joint * mix( 0.4, 0.95, near ) );
            c = mix( c, sett, side );
            sBump.xy = mix( sBump.xy, ( f - 0.5 ) * vec2( - 0.9, 0.9 ) * smoothstep( 0.25, 0.5, max( abs( f.x - 0.5 ), abs( f.y - 0.5 ) ) ) * near, side );
          }
        }
      }`;
