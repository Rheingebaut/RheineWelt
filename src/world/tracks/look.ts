// The tracks' part of the street shader (src/world/streets.ts): steel, sleepers, stones, the groove one looks down into.
// The streets' own programs get longer; no program of its own.
import { GROOVED } from './grooved';

/** Kinds of surface that only the tracks have; `hard` = the streets' way to describe a paved one. */
export const TRACK_KINDS = {
  track_groove: { tex: null, metres: 1, colour: [0.07, 0.066, 0.06] as [number, number, number], lo: 1, hi: 1, hue: 0, bump: 0, shine: 0.3, order: 4, blur: 5, metal: 0.5 },
  track_box: { tex: null, metres: 1, colour: [0.15, 0.165, 0.15] as [number, number, number], lo: 1, hi: 1, hue: 0, bump: 0, shine: 0.3, order: 3, blur: 5 },
  track_sett: { tex: 'asphalt_new', metres: 0.9, colour: [0.168, 0.162, 0.152] as [number, number, number], lo: 0.94, hi: 1.08, hue: 0.05, bump: 0.5, shine: 0.3, order: 3, blur: 5 },
  track_sill: { tex: 'asphalt_new', metres: 2.1, colour: [0.27, 0.262, 0.245] as [number, number, number], lo: 0.94, hi: 1.08, hue: 0.05, bump: 0.6, shine: 0.3, order: 3, blur: 5, joint: 1 },
};

/** Metres from the running surface down to the bottom of the groove. */
const DEEP = 0.042;
const f = (v: number): string => v.toFixed(4);

export interface TrackGlsl {
  pars: string;
  /** After the colour `c`, the relief `sBump` and the mask are known. */
  surface: string;
  /** After roughness, metal and shine are set. */
  steel: string;
}
export function trackGlsl(indexOf: (kind: string) => number): TrackGlsl {
  const is = (kind: string): string => `vKind == ${indexOf(kind)}`;
  const steel = `${is('rail')} || ${is('track_groove')}`;
  const [head, groove, lip] = [f(GROOVED.head), f(GROOVED.groove), f(GROOVED.lip)];
  return {
    pars: /* glsl */ `
      // how much of the pixel lies between a and b, soft where it covers more than that
      float tBand( float x, float a, float b, float w ) { return clamp( ( x - a ) / w + 0.5, 0.0, 1.0 ) * clamp( ( b - x ) / w + 0.5, 0.0, 1.0 ); }
      const vec3 T_STEEL = vec3( 0.40, 0.405, 0.41 );
      vec3 tRust( vec2 p ) { return mix( vec3( 0.075, 0.048, 0.033 ), vec3( 0.135, 0.083, 0.052 ), sn( p * vec2( 60.0, 1.7 ) ) ) * ( 0.8 + 0.4 * sn( p * vec2( 90.0, 11.0 ) ) ); }`,
    surface: /* glsl */ `
      float tSteel = 0.0;
      if ( ${is('rail')} ) {
        tSteel = smoothstep( 0.42, 0.8, vMask.y );
        c = mix( tRust( vUvM ), T_STEEL, tSteel );
        // the wheels leave a narrow bright line in a wider worn one
        c *= 1.0 - 0.25 * tSteel * smoothstep( 0.008, 0.024, abs( vUvM.x + 0.004 ) );
        c *= 0.94 + 0.12 * sn( vec2( vUvM.x * 300.0, vUvM.y * 0.6 ) );
      } else if ( ${is('track_groove')} ) {
        float x = vUvM.x, w = max( fwidth( x ), 0.0012 ), soil = step( 0.5, vMask.x );
        // the joint beside the rail: poured and dark in paving, bare earth in the grass
        float ragged = ( sn( vec2( vUvM.y * 9.0, 3.0 ) ) - 0.5 ) * 0.012 + ( sn( vec2( vUvM.y * 41.0, 8.0 ) ) - 0.5 ) * 0.006;
        vec3 joint = mix( vec3( 0.036, 0.035, 0.034 ), vec3( 0.075, 0.056, 0.036 ), soil ) * ( 0.75 + 0.6 * sn( vXZ * 21.0 ) );
        c = joint;
        // looking down into the groove: the ray is followed to the wall it meets, or to the sand at the bottom
        float gx = x, deep = 0.0;
        if ( x > ${head} && x < ${groove} ) {
          vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition ), up = normalize( cross( px, py ) );
          vec3 ra = cross( py, up ), rb = cross( up, px );
          vec3 over = ( ra * dFdx( vUvM.x ) + rb * dFdy( vUvM.x ) ) / dot( px, ra );
          vec3 eye = normalize( vViewPosition );
          float lean = dot( eye, over ) / max( abs( dot( eye, up ) ), 0.08 );
          float wall = lean > 0.0 ? ( x - ${head} ) / lean : ( x - ${groove} ) / min( lean, -0.001 );
          deep = clamp( wall / ${f(DEEP)}, 0.0, 1.0 );
        }
        float steel = tBand( x, 0.0, ${head}, w ) + tBand( x, ${groove}, ${lip}, w );
        float run = tBand( x, 0.012, 0.047, max( w, 0.006 ) );
        float open = tBand( x, ${head}, ${groove}, w );
        c = mix( c, mix( tRust( vUvM ), vec3( 0.135, 0.128, 0.12 ), 0.6 ), clamp( steel, 0.0, 1.0 ) );
        c = mix( c, T_STEEL * ( 0.8 + 0.2 * tBand( x, 0.02, 0.036, max( w, 0.006 ) ) ), run );
        vec3 inside = mix( vec3( 0.075, 0.056, 0.044 ), vec3( 0.012, 0.010, 0.008 ), sqrt( deep ) );
        inside = mix( inside, vec3( 0.026, 0.021, 0.016 ) * ( 0.6 + 0.8 * sn( vec2( vUvM.y * 3.0, 1.0 ) ) ), step( 0.999, deep ) );
        c = mix( c, inside, open );
        tSteel = run * ( 1.0 - open );
      }
      if ( ${is('track_sett')} ) {
        // granite setts in rows across the track, every stone its own tone, joints of sand
        const vec2 STONE = vec2( 0.155, 0.125 );
        float row = floor( vUvM.y / STONE.y );
        vec2 q = vec2( vUvM.x / STONE.x + ( mod( row, 2.0 ) * 0.5 + ( sh( vec2( row, 2.0 ) ) - 0.5 ) * 0.22 ), vUvM.y / STONE.y );
        vec2 stone = vec2( floor( q.x ), row ), f = fract( q ), d = ( 0.5 - abs( f - 0.5 ) ) * STONE;
        float wear = ( sn( vXZ * 19.0 ) - 0.5 ) * 0.008, w = max( max( fwidth( vUvM.x ), fwidth( vUvM.y ) ), 0.002 );
        float near = clamp( 0.05 / w - 0.6, 0.0, 1.0 );
        float joint = 1.0 - smoothstep( 0.005, 0.0085 + w, min( d.x, d.y ) + wear + ( sh( stone + 5.0 ) - 0.5 ) * 0.004 );
        c *= mix( 1.0, 0.82 + 0.36 * sh( stone ), 0.35 + 0.65 * near );
        c = mix( c, c * vec3( 1.05, 0.98, 0.93 ), step( 0.8, sh( stone + 9.0 ) ) * near );
        c = mix( c * mix( 0.86, 1.0, near ), vec3( 0.066, 0.061, 0.052 ), joint * near );
        vec2 lean = smoothstep( vec2( 0.03 ), vec2( 0.004 ), d ) * sign( f - 0.5 );
        sBump.xy = sBump.xy * 0.6 + ( lean * 0.5 + ( vec2( sh( stone + 1.0 ), sh( stone + 2.0 ) ) - 0.5 ) * 0.12 ) * near;
        sBump.z = mix( 0.55, 0.95, joint );
      }
      if ( ${is('track_box')} ) c *= ( 0.85 + 0.3 * sn( vXZ * 7.0 ) ) * mix( 1.0, 0.7, smoothstep( 0.45, 0.8, sn( vXZ * 23.0 + 5.0 ) ) );
      if ( ${is('sleeper')} ) {
        float id = floor( vUvM.y ), x = abs( abs( vUvM.x ) - 0.7525 ), wood = step( 0.5, vMask.x );
        vec3 stone = vec3( 0.33, 0.318, 0.29 ) * ( 0.82 + 0.3 * sh( vec2( id, 1.0 ) ) ) * ( 0.88 + 0.24 * sn( vXZ * 9.0 ) );
        stone *= 0.9 + 0.2 * sn( vXZ * 60.0 );
        // grain and cracks along the beam, grey where it is old
        float grain = sn( vec2( vUvM.x * 2.2 + id * 7.0, fract( vUvM.y ) * 46.0 ) );
        vec3 beam = mix( vec3( 0.062, 0.045, 0.033 ), vec3( 0.14, 0.118, 0.095 ), sh( vec2( id, 4.0 ) ) * 0.6 + 0.4 * grain ) * ( 0.6 + 0.6 * grain );
        beam *= 1.0 - 0.6 * smoothstep( 0.8, 0.9, sn( vec2( vUvM.x * 3.1 + id, fract( vUvM.y ) * 24.0 + 3.0 ) ) );
        c = mix( stone, beam, wood );
        float stain = exp( - x * x / 0.04 ) * ( 0.65 + 0.7 * sn( vec2( vUvM.x * 14.0, id * 3.1 ) ) );
        c = mix( c, vec3( 0.12, 0.071, 0.043 ), clamp( stain, 0.0, 0.8 ) * ( 1.0 - 0.5 * wood ) );
        c = mix( c, vec3( 0.062, 0.041, 0.03 ) * ( 0.7 + 0.7 * sn( vXZ * 40.0 ) ), step( 0.5, vMask.y ) );
      }
      if ( ${is('ballast')} ) {
        if ( vMask.x > 0.5 ) { // a single stone
          c = vec3( 0.14, 0.133, 0.122 ) * ( 0.55 + 1.3 * vMask.y );
          c = mix( c, c * vec3( 1.2, 0.86, 0.64 ), vMask.z * 0.7 );
          sBump = vec3( 0.0, 0.0, 0.8 );
        } else {
          // the same stones once more, turned and in another size, taking over in patches: no tile is seen twice
          vec2 tq = mat2( 0.788, 0.616, -0.616, 0.788 ) * vXZ * 0.47 + 0.37;
          vec3 tl = vec3( tq, S_LAYER[ vKind ] );
          float turn = smoothstep( 0.42, 0.58, sn( vXZ * 0.37 + 11.0 ) * 0.7 + sn( vXZ * 1.9 ) * 0.3 );
          float t0 = sLum( texture( uKitC, vec3( vUvM * S_SCALE[ vKind ], tl.z ) ).rgb ), t1 = sLum( texture( uKitC, tl ).rgb );
          float mean = sLum( uKitMean[ int( tl.z + 0.5 ) ] );
          c *= mix( 1.0, ( 0.15 * mean + 0.85 * t1 ) / max( 0.15 * mean + 0.85 * t0, 0.004 ), turn );
          vec3 n1 = texture( uKitN, tl ).rgb;
          sBump = mix( sBump, vec3( ( mat2( 0.788, -0.616, 0.616, 0.788 ) * ( n1.xy * 2.0 - 1.0 ) ) * vec2( 1.0, -1.0 ) * tint.w, n1.z ), turn );
          // the hollows between the stones stay dark, single ones are pale
          c *= mix( 1.0, mix( 0.55, 1.1, smoothstep( 0.3, 1.1, mix( t0, t1, turn ) / mean ) ), 0.35 + 0.65 * vMask.z );
        }
      }`,
    steel: /* glsl */ `if ( ${steel} ) { float worn = tSteel * ( 1.0 - far ); sMetal = 0.8 * worn; sRough = mix( 0.88, 0.36, worn ); sShine = mix( 0.3, 0.85, worn ); }`,
  };
}
