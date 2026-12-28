// The floor of Benrath's platforms (switch `stationBenrath`) as kinds of the street shader (streets.ts): it lends the ground
// textures, the rain and the snow, and no shader program is added. The slabs are worked out per pixel, so that none
// is like the other: dark concrete slabs of 30 x 20 cm in rows across the platform under the canopy, mended asphalt beyond.
import { isOn } from '../../../core/switches';
import type { Look } from '../../streets';

type Hard = (tex: string, metres: number, colour: [number, number, number], more?: Partial<Look>) => Look;

export const floorKinds = (hard: Hard): Record<string, Look> => (isOn('stationBenrath') ? {
  platform_slabs: hard('asphalt_new', 0.9, [0.098, 0.095, 0.091], { bump: 0.7, shine: 0.42 }),
  platform_asphalt: hard('asphalt', 1.7, [0.168, 0.16, 0.148], { bump: 0.9 }),
  /** Along the railing of a stair and at the housings of the lifts. */
  platform_patch: hard('asphalt', 1.3, [0.125, 0.117, 0.104], { bump: 1, order: 2 }),
  /** Below the station, on the ramp, in the hall. */
  tunnel_tiles: hard('asphalt_new', 0.7, [0.45, 0.335, 0.24], { bump: 0.5, shine: 0.5 }),
  ramp_tiles: hard('asphalt_new', 0.7, [0.34, 0.31, 0.265], { bump: 0.7 }),
  hall_tiles: hard('asphalt_new', 0.7, [0.52, 0.41, 0.285], { bump: 0.25, shine: 0.62 }),
  platform_kerb: hard('asphalt_new', 1.6, [0.235, 0.215, 0.185], { bump: 1, order: 3, joint: 2 }),
  /** What the blind follow with a stick (guide.ts): ribs along the way, studs where something begins, branches or ends. */
  guide_ribs: hard('asphalt_new', 0.8, [0.4, 0.385, 0.35], { bump: 0.4, order: 3 }),
  guide_studs: hard('asphalt_new', 0.8, [0.4, 0.385, 0.35], { bump: 0.4, order: 3 }),
  guide_ribs_dark: hard('asphalt_new', 0.8, [0.1, 0.099, 0.098], { bump: 0.4, order: 3 }),
  guide_studs_dark: hard('asphalt_new', 0.8, [0.1, 0.099, 0.098], { bump: 0.4, order: 3 }),
} : {});

/** Goes where a street's colour `c` and relief `sBump` are ready; `vUvM` = metres to the right of the axis and along it. */
export const FLOOR_GLSL = (kinds: readonly string[]): string => (isOn('stationBenrath') ? /* glsl */ `
      if ( vKind >= ${kinds.indexOf('platform_slabs')} && vKind <= ${kinds.indexOf('guide_studs_dark')} ) {
        float px = max( fwidth( vUvM.x ), fwidth( vUvM.y ) );
        float fine = 1.0 - smoothstep( 0.012, 0.05, px ), each = 1.0 - smoothstep( 0.05, 0.16, px );
        if ( vKind == ${kinds.indexOf('platform_slabs')} ) {
          vec2 q = vUvM / vec2( 0.30, 0.20 );
          float row = floor( q.y );
          q.x += 0.5 * mod( row, 2.0 ) + ( sh( vec2( row, 1.0 ) ) - 0.5 ) * 0.14;
          vec2 id = vec2( floor( q.x ), row ), f = fract( q ), d = min( f, 1.0 - f ) * vec2( 0.30, 0.20 );
          float h = sh( id ), k = sh( id + 17.0 ), j = min( d.x, d.y ) - 0.004 * sn( vUvM * 70.0 ) * ( 0.5 + k );
          float tone = 0.74 + 0.5 * h;
          tone *= k > 0.955 ? 1.75 : k < 0.07 ? 0.72 : 1.0;
          c *= mix( 1.0, tone, 0.25 + 0.75 * each ) * ( k > 0.955 ? vec3( 1.07, 1.0, 0.9 ) : vec3( 1.0 ) );
          // slabs were taken up and laid again in fields: paler or darker, with other joints
          c *= 0.9 + 0.22 * sh( floor( vec2( vUvM.x / 1.8 + 0.3, vUvM.y / 4.6 ) ) );
          float gap = 1.0 - smoothstep( 0.0015, 0.0015 + max( px, 0.0035 ), j );
          gap *= mix( clamp( 0.007 / max( px, 0.001 ), 0.0, 1.0 ), 1.0, fine );
          float grown = smoothstep( 0.58, 0.8, sn( vUvM * 0.55 + 9.0 ) );
          c = mix( c, mix( vec3( 0.022, 0.021, 0.019 ), vec3( 0.045, 0.052, 0.022 ), grown ), 0.86 * gap );
          vec2 slope = d.x < d.y ? vec2( sign( f.x - 0.5 ), 0.0 ) : vec2( 0.0, sign( f.y - 0.5 ) );
          sBump.xy += fine * ( slope * 0.75 * ( 1.0 - smoothstep( 0.0, 0.011, j ) ) ) + each * ( vec2( h, k ) - 0.5 ) * 0.055;
          // trodden smooth where people walk
          c *= 0.93 + 0.12 * sn( vUvM * vec2( 1.3, 0.22 ) + 4.0 );
        } else if ( vKind == ${kinds.indexOf('platform_asphalt')} ) {
          // laid in lanes, mended in rectangles with a dark seam
          vec2 cell = vec2( 2.35, 8.5 ), q = vUvM / cell + vec2( 0.42, 0.0 );
          q.y += 0.6 * sh( vec2( floor( q.x ), 8.0 ) );
          vec2 id = floor( q ), f = fract( q ), d = min( f, 1.0 - f ) * cell;
          c *= 0.86 + 0.3 * sh( id + 3.0 );
          float seam = min( d.x, d.y ) + 0.012 * ( sn( vUvM * 9.0 ) - 0.5 );
          c *= 1.0 - 0.5 * ( 1.0 - smoothstep( 0.006, 0.012 + px, seam ) ) * clamp( 0.02 / px, 0.0, 1.0 );
          float crack = abs( sn( vUvM * vec2( 0.9, 0.5 ) + 3.0 * sn( vUvM * 0.7 ) ) - 0.5 ) / ( 0.6 + 0.0001 );
          c *= 1.0 - 0.45 * fine * ( 1.0 - smoothstep( 0.002, 0.007, crack ) );
          float grown = smoothstep( 0.05, 0.0, seam ) * smoothstep( 0.5, 0.75, sn( vUvM * 1.1 + 5.0 ) );
          c = mix( c, vec3( 0.07, 0.078, 0.03 ), 0.6 * grown );
        } else if ( vKind >= ${kinds.indexOf('tunnel_tiles')} && vKind <= ${kinds.indexOf('hall_tiles')} ) {
          // tunnel: 60 x 30 cm across the way, half a slab on from row to row; ramp 30 cm, hall 40 cm with straight joints
          bool inHall = vKind == ${kinds.indexOf('hall_tiles')}, below = vKind == ${kinds.indexOf('tunnel_tiles')};
          vec2 size = below ? vec2( 0.60, 0.30 ) : vec2( inHall ? 0.40 : 0.30 );
          vec2 q = vUvM / size;
          if ( below ) q.x += 0.5 * mod( floor( q.y ), 2.0 );
          vec2 id = floor( q ), f = fract( q ), d = min( f, 1.0 - f ) * size;
          if ( inHall ) c *= 0.9 + 0.3 * fine * ( sn( vUvM * 48.0 ) - 0.35 );
          float h = sh( id + 2.0 ), j = min( d.x, d.y );
          c *= mix( 1.0, 0.86 + 0.28 * h, 0.25 + 0.75 * each ) * ( sh( id + 40.0 ) > 0.97 ? 0.7 : 1.0 );
          float gap = ( 1.0 - smoothstep( 0.001, 0.001 + max( px, 0.003 ), j ) ) * clamp( 0.006 / max( px, 0.001 ), 0.0, 1.0 );
          c = mix( c, vec3( 0.075, 0.068, 0.056 ), 0.8 * gap );
          vec2 slope = d.x < d.y ? vec2( sign( f.x - 0.5 ), 0.0 ) : vec2( 0.0, sign( f.y - 0.5 ) );
          sBump.xy += fine * slope * 0.5 * ( 1.0 - smoothstep( 0.0, 0.006, j ) ) + each * ( vec2( h, sh( id + 9.0 ) ) - 0.5 ) * 0.03;
        } else if ( vKind == ${kinds.indexOf('platform_kerb')} ) {
          c *= 0.82 + 0.34 * sn( vUvM * vec2( 9.0, 1.6 ) );
        } else if ( vKind >= ${kinds.indexOf('guide_ribs')} ) {
          // slabs of 30 cm; eight ribs on each, or six rows of studs
          bool ribs = vKind == ${kinds.indexOf('guide_ribs')} || vKind == ${kinds.indexOf('guide_ribs_dark')};
          float step1 = ribs ? 0.0375 : 0.05, seen = 1.0 - smoothstep( 0.25 * step1, 0.6 * step1, px );
          vec2 id = floor( vUvM / 0.30 ), e = fract( vUvM / 0.30 ), q = fract( vUvM / step1 ) - 0.5;
          float r = ribs ? abs( q.x ) : length( q );
          float high = 1.0 - smoothstep( 0.24, 0.36, r );
          // worn pale on top, dirt between
          c *= ( 0.88 + 0.24 * sh( id + 11.0 ) ) * mix( 1.0, 0.72 + 0.5 * high, seen );
          vec2 slope = ribs ? vec2( sign( q.x ), 0.0 ) : q / max( r, 0.01 );
          sBump.xy += seen * slope * 0.8 * smoothstep( 0.2, 0.3, r ) * ( 1.0 - smoothstep( 0.32, 0.42, r ) );
          vec2 d = min( e, 1.0 - e ) * 0.30;
          c *= 1.0 - 0.55 * ( 1.0 - smoothstep( 0.0015, 0.0015 + max( px, 0.003 ), min( d.x, d.y ) ) ) * clamp( 0.006 / max( px, 0.001 ), 0.0, 1.0 );
        }
        // chewing gum and drops: small round spots, pale ones and dark ones
        vec2 g = vUvM / 0.37, gi = floor( g );
        float gh = sh( gi + 5.0 );
        if ( gh > 0.45 && fine > 0.0 ) {
          vec2 at = 0.2 + 0.6 * vec2( sh( gi + 31.0 ), sh( gi + 57.0 ) );
          float r = 0.02 + 0.045 * sh( gi + 73.0 ), l = length( ( fract( g ) - at ) * vec2( 1.0, 0.8 + 0.5 * gh ) );
          float spot = ( 1.0 - smoothstep( r * 0.75, r, l ) ) * fine;
          c = mix( c, gh > 0.86 ? vec3( 0.21, 0.2, 0.185 ) : c * 0.55, spot * 0.7 );
        }
        // stains that ran or were spilt
        float stain = smoothstep( 0.6, 0.86, sn( vUvM * 0.9 + 21.0 ) * 0.65 + sn( vUvM * 3.7 ) * 0.35 );
        c *= 1.0 - 0.3 * stain;
      }` : '');
