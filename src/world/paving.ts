// Paving worked out by maths (switch `realPavements`): what streets.ts puts into its shader for slabs, setts and granite kerbs,
// and what it needs to know about a pavement when a tile loads: where few people tread and where cars cross.
import * as THREE from 'three';
import type { KerbLine } from '../core/types';
import type { Steps } from './tiles/pace';
import type { Look } from './streets';

const SETTS: Partial<Look> = { tex: 'asphalt_new', metres: 2.1, colour: [0.165, 0.158, 0.145], bump: 0.4 };
/** The texture gives only the grain of the stone. */
export const WORKED: Record<string, Partial<Look>> = {
  kerb: { colour: [0.3, 0.29, 0.268], bump: 0.35, shine: 0.4 },
  gutter_sett: { tex: 'asphalt_new', metres: 2.1, colour: [0.15, 0.145, 0.134], bump: 0.4 },
  pave_blocks: { tex: 'asphalt_new', metres: 2.1, colour: [0.232, 0.222, 0.202], bump: 0.4 },
  pave_slabs: { tex: 'asphalt_new', metres: 2.1, colour: [0.25, 0.24, 0.22], bump: 0.4 },
  pave_stand: { tex: 'asphalt_new', metres: 2.1, colour: [0.25, 0.24, 0.22], bump: 0.4 },
  pave_drive: { ...SETTS },
  pave_check: { bump: 0.4 },
  road_sett: { ...SETTS },
  tram_bed: { ...SETTS },
  drive_sett: { ...SETTS },
  path_sett: { ...SETTS },
  bank_paved: { tex: 'asphalt_new', metres: 2.1, bump: 0.4 },
  drive_paving: { tex: 'asphalt_new', metres: 2.1, bump: 0.4 },
  path_paving: { tex: 'asphalt_new', metres: 2.1, bump: 0.4 },
};

/** Length along the street and depth across it of one stone, width of the joint (metres), share of its length by which every other row is moved; 2 = in arcs, 3 = herringbone (length twice the depth). */
export const STONES: Record<string, readonly [number, number, number, number]> = {
  gutter_sett: [0.19, 0.17, 0.014, 0.5],
  pave_blocks: [0.3, 0.3, 0.005, 0.5],
  pave_slabs: [0.5, 0.5, 0.005, 0.5],
  pave_stand: [0.5, 0.5, 0.005, 0.5],
  // bigger setts in rows across the way of the cars (driveways.ts gives them their direction)
  pave_drive: [0.16, 0.16, 0.011, 0.5],
  // five by five of them make a field
  pave_check: [0.1, 0.1, 0.006, 0],
  road_sett: [0.1, 0.1, 0.009, 2],
  tram_bed: [0.1, 0.1, 0.009, 2],
  drive_sett: [0.1, 0.1, 0.009, 2],
  path_sett: [0.1, 0.1, 0.009, 2],
  bank_paved: [0.3, 0.3, 0.005, 0.5],
  drive_paving: [0.2, 0.1, 0.004, 0.5],
  yard_paving: [0.2, 0.1, 0.005, 0.5],
  drive_clinker: [0.2, 0.1, 0.005, 3],
  drive_dark: [0.2, 0.2, 0.005, 0.5],
  path_paving: [0.2, 0.1, 0.004, 0.5],
};

const LINES = /* glsl */ `
      // share of a pixel (w cells wide) that lies on lines of width l (in cells) round the whole numbers
      float sLines( float x, float l, float w ) {
        float a = x + 0.5 * l - 0.5 * w, b = a + w;
        return clamp( ( floor( b ) * l + min( fract( b ), l ) - floor( a ) * l - min( fract( a ), l ) ) / w, 0.0, 1.0 );
      }`;

/**
 * What decades leave on paving, by the place in the world alone, so that yard, drive and pavement carry the same marks across
 * their seams and nothing repeats. `wall`: 0..1 at house walls and hedges.
 */
const WEAR = /* glsl */ `
      float wh( vec2 p ) { p = fract( mod( p, 4096.0 ) * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
      float wn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( wh( i ), wh( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wh( i + vec2( 0.0, 1.0 ) ), wh( i + 1.0 ), f.x ), f.y ); }
      // x: grime and marks of rain (a factor; stains have a cause and are placed: dressing/place-wear.ts), y: sand and dust in the hollows, z: damp, where moss grows
      vec3 wearAt( vec2 p, float wall ) {
        float edge = wn( p * 9.0 ), fine = wn( p * 3.7 + 3.0 );
        float grime = smoothstep( 0.42, 0.85, wn( p * 1.1 + 19.0 ) * 0.6 + fine * 0.4 );
        float k = ( 1.05 - 0.17 * grime ) * ( 1.0 - wall * ( 0.08 + 0.3 * wn( p * 2.3 + 11.0 ) ) ) * ( 0.9 + 0.2 * wn( p * 0.11 ) );
        return vec3( k, 0.38 * smoothstep( 0.55, 0.88, wn( p * 0.8 + 88.0 ) * 0.75 + edge * 0.25 ), clamp( wall * 1.1 + smoothstep( 0.52, 0.85, wn( p * 0.42 + 31.0 ) ) * 0.75, 0.0, 1.0 ) );
      }`;

/** `stones`: STONES per kind, zeros where a kind is not laid in stones. */
export const PAVING_PARS = (stones: readonly (readonly number[])[]): string => /* glsl */ `
${WEAR}
      const vec4 S_STONE[ ${stones.length} ] = vec4[ ${stones.length} ]( ${stones.map((s) => `vec4( ${s.map((x) => x.toFixed(4)).join(', ')} )`).join(', ')} );
${LINES}`;

/**
 * Joints are averaged over what a pixel covers, so they thin out into the plain tone with distance instead of flickering; tone,
 * tilt, cracks and moss come from the place of a stone and fade the same way. `kerb`, `slabs`: numbers of these kinds; `check`: fields of grey and pale stones; `rows`: those laid along the kerb (laying.ts),
 * which carry what works on a street leave behind: trenches, slabs put in later, mended corners; `lanes`: asphalt of town streets.
 */
export const PAVING = (kerb: number, guide: number, check: number, slabs: readonly number[], rows: readonly number[], lanes: readonly number[]): string => /* glsl */ `
      vec4 stone = S_STONE[ vKind ];
      if ( stone.x > 0.0 ) {
        vec2 size = stone.xy, q = vUvM.yx / size, w = max( fwidth( q ), vec2( 0.0005 ) );
        if ( stone.w > 1.0 && stone.w < 2.5 ) { // small setts in arcs, the same all over the town: no seam between lanes, tiles and ways
          float u = vXZ.x / 1.32, side = 2.0 * fract( u ) - 1.0;
          w = max( vec2( length( vec2( dFdx( vXZ.x ), dFdy( vXZ.x ) ) ), length( vec2( dFdx( vXZ.y ), dFdy( vXZ.y ) ) ) ) / size, vec2( 0.0005 ) );
          q = vec2( fract( u ) * 13.0 + floor( u ) * 40.0, ( vXZ.y - 0.36 * sqrt( 1.0 - 0.72 * side * side ) ) / size.y );
          q.x += ( sh( vec2( floor( q.y ), floor( u ) ) ) - 0.5 ) * 0.9;
        }
        bool bone = stone.w > 2.5, stands = false;
        if ( stone.w < 1.0 ) q.x += stone.w * mod( floor( q.y ), 2.0 );
        vec2 cell = floor( q ), f = q - cell, l = stone.z / size;
        if ( bone ) { // herringbone: of four squares beside each other two belong to a stone that lies, two to stones that stand
          vec2 h = vUvM.yx / size.y, hi = floor( h ), hf = h - hi;
          float k = mod( hi.x - hi.y, 4.0 );
          if ( k < 1.5 ) { hi.x -= k; hf = vec2( ( hf.x + k ) * 0.5, hf.y ); }
          else { hi.y -= 3.0 - k; hf = vec2( ( hf.y + 3.0 - k ) * 0.5, hf.x ); hi += 0.5; stands = true; }
          w = vec2( max( fwidth( vUvM.x ), fwidth( vUvM.y ) ) ) / size;
          w = max( w, vec2( 0.0005 ) );
          cell = hi; f = hf;
        }
        float a = sh( cell ), b = sh( cell + 17.3 ), d = sh( cell.yx + 5.1 );
        // how much there is to see of single stones, and of their edges
        float one = 1.0 - smoothstep( 0.25, 0.9, max( w.x, w.y ) );
        float near = 1.0 - smoothstep( 0.02, 0.09, max( w.x, w.y ) );
        float jx = sLines( q.x, l.x, w.x ), jy = sLines( q.y, l.y, w.y ), joint = jx + jy - jx * jy;
        if ( bone ) {
          vec2 e = min( f, 1.0 - f ) * size;
          float pw = w.y * size.y;
          joint = mix( clamp( ( 0.5 * stone.z + 0.5 * pw - min( e.x, e.y ) ) / pw, 0.0, 1.0 ) * min( 1.0, stone.z / pw ), 0.075, smoothstep( 0.02, 0.05, pw ) );
        }
        float wide = smoothstep( 0.15, 0.4, size.x ), close = 1.0 - smoothstep( 0.012, 0.06, max( w.x, w.y ) * size.y );
        vec3 wear = wearAt( vXZ, vMask.z );
        if ( vKind == ${check} ) { // grey and pale fields of half a metre, out of the same stones: concrete with more or less basalt in it, evened out by years of feet
          vec2 field = q / 5.0, fw = fwidth( field );
          float odd = mod( floor( field.x ) + floor( field.y ), 2.0 );
          float faded = 0.75 + 0.5 * wn( vXZ * 0.9 + 21.0 ) + 0.35 * ( a - 0.5 ) * one;
          c *= mix( 1.0 + mix( -0.27, 0.25, odd ) * faded, 1.0, smoothstep( 0.4, 1.0, max( fw.x, fw.y ) ) );
          c *= mix( vec3( 0.985, 1.0, 1.02 ), vec3( 1.03, 1.0, 0.95 ), odd );
        }
        // stones of several deliveries
        c *= 1.0 + ( ( a - 0.5 ) * mix( 0.26, 0.2, wide ) + ( b > 0.93 ? 0.1 : 0.0 ) - ( d > 0.94 ? 0.12 : 0.0 ) ) * one;
        c *= mix( vec3( 1.0 ), vec3( 1.04, 1.0, 0.94 ), ( d - 0.5 ) * 1.6 * one );
        // the face of a stone: worn clouds a hand across, pores and grit close by
        vec2 own = vXZ + 7.0 * vec2( a, d );
        float cloud = wn( own * 7.0 ) * 0.6 + wn( own * 19.0 ) * 0.4;
        c *= 1.0 + ( cloud - 0.5 ) * 0.24 * one;
        c *= 1.0 + close * ( ( wh( floor( vXZ * 260.0 ) ) - 0.5 ) * 0.16 - 0.3 * step( 0.82, wn( own * 95.0 ) ) );
        float tar = 0.0, rim = 0.0;
        if ( ${rows.map((k) => `vKind == ${k}`).join(' || ')} ) {
          float u = vUvM.x, v = vUvM.y, pw = max( fwidth( u ), fwidth( v ) );
          vec2 mid = vec2( ( cell.x + 0.5 - stone.w * mod( cell.y, 2.0 ) ) * size.x, ( cell.y + 0.5 ) * size.y ); // of the slab: along, across
          // laid and washed in stretches of different age; trodden pale in the middle, dirty at the kerb
          c *= 0.88 + 0.22 * wh( vec2( floor( v / 21.0 ), 5.0 ) );
          c *= 1.0 + 0.07 * smoothstep( 0.4, 0.9, u ) * ( 1.0 - smoothstep( 1.6, 2.3, u ) );
          c *= 1.0 - 0.5 * ( 1.0 - smoothstep( 0.0, 0.6, u + 0.3 * wn( vXZ * 1.9 ) ) ) * wn( vXZ * 0.7 + 3.0 );
          // trenches to the houses, across the pavement: closed with other slabs or simply with asphalt
          float n = floor( v / 13.0 ), kind = wh( vec2( n, 7.0 ) ), from = n * 13.0 + 2.0 + 7.0 * wh( vec2( n, 8.0 ) ), broad = 0.55 + 0.6 * wh( vec2( n, 9.0 ) );
          if ( kind > 0.9 ) {
            float e = min( v - from, from + broad - v ) + 0.02 * ( wn( vec2( u, v ) * 3.0 ) - 0.5 );
            tar = smoothstep( - pw, pw, e ); rim = tar * ( 1.0 - smoothstep( 0.02, 0.03 + pw, e ) );
          } else if ( kind > 0.45 ) c *= mix( 1.0, kind > 0.65 ? 1.12 : 0.86, step( from, mid.x ) * step( mid.x, from + broad ) );
          // a cable trench along the kerb: two rows of slabs from another year
          float cable = wh( vec2( floor( mid.x / 33.0 ), 21.0 ) );
          if ( cable > 0.55 ) c *= mix( vec3( 1.0 ), cable > 0.78 ? vec3( 1.13, 1.12, 1.09 ) : vec3( 0.86, 0.87, 0.89 ), step( 0.5, mid.y ) * step( mid.y, 1.3 ) );
          // a few slabs put in later, and a corner mended with asphalt round a post that is gone
          vec2 g = floor( mid / vec2( 2.6, 1.6 ) );
          if ( wh( g + 41.0 ) > 0.9 ) c *= 1.0 + 0.17 * step( 0.35, wh( cell + 3.0 ) );
          vec2 post = vec2( ( floor( v / 23.0 ) + 0.2 + 0.6 * wh( vec2( floor( v / 23.0 ), 31.0 ) ) ) * 23.0, 0.45 );
          if ( wh( vec2( floor( v / 23.0 ), 33.0 ) ) > 0.45 ) {
            vec2 off = abs( vec2( v, u ) - post ) - vec2( 0.3, 0.27 );
            float e = - max( off.x, off.y ) + 0.05 * ( wn( vXZ * 6.0 ) - 0.5 ), t = smoothstep( - pw, pw, e );
            tar = max( tar, t ); rim = max( rim, t * ( 1.0 - smoothstep( 0.02, 0.03 + pw, e ) ) );
          }
        }
        vec2 m = min( f, 1.0 - f ) * size; // metres to the edge of the stone
        c *= 1.0 - 0.2 * near * ( 1.0 - smoothstep( 0.0, 0.03, min( m.x, m.y ) + 0.012 * ( cloud - 0.5 ) ) );
        // slabs lie flat and level; only small setts differ a little in height and lean. Corners are knocked off
        float small = step( max( size.x, size.y ), 0.15 );
        c *= 1.0 - 0.3 * small * near * step( 0.62, a ) * ( 1.0 - smoothstep( 0.004, 0.016, d > 0.5 ? f.x * size.x : f.y * size.y ) );
        c *= 1.0 - 0.45 * near * ( 1.0 - smoothstep( 0.0, 0.006, m.x + m.y - 0.05 * step( 0.88, d ) * wh( cell + 2.0 + step( 0.5, f ) ) ) );
        // here and there one is broken
        vec2 tilt = ( vec2( a, d ) - 0.5 ) * 0.06 * small * one;
        if ( a > 0.965 && size.x > 0.25 ) {
          float line = f.y - 0.5 - ( d - 0.5 ) * ( f.x - 0.5 ) * 1.8 - ( sn( vUvM * 21.0 ) - 0.5 ) * 0.16;
          c *= 1.0 - 0.55 * near * ( 1.0 - smoothstep( 0.006, 0.006 + w.y * 1.5, abs( line ) ) );
        }
        // the joint: a groove full of sand and dirt; moss where few feet go: at walls and lawns, and in patches
        float quiet = wear.z;
        vec3 fill = mix( vec3( 0.062, 0.055, 0.044 ), vec3( 0.04, 0.055, 0.02 ), quiet * smoothstep( 0.3, 0.7, wn( vXZ * 3.1 ) ) );
        c = mix( c, fill, joint * mix( 0.8, 0.97, quiet ) );
        float creep = quiet * quiet * near * ( 1.0 - smoothstep( 0.0, 0.035, min( m.x, m.y ) ) ) * smoothstep( 0.45, 0.8, wn( vXZ * 23.0 ) );
        c = mix( c, vec3( 0.045, 0.062, 0.022 ), creep * 0.7 );
        c = mix( c * wear.x, vec3( 0.2, 0.175, 0.135 ), wear.y );
        float br = max( stone.z * 1.6, 0.007 );
        vec2 bevel = vec2( f.x < 0.5 ? -1.0 : 1.0, f.y < 0.5 ? -1.0 : 1.0 ) * ( 1.0 - smoothstep( vec2( 0.0 ), vec2( br ), m ) );
        vec2 lean = tilt + bevel * 0.75 * near + ( vec2( wn( own * 34.0 ), wn( own * 34.0 + 9.0 ) ) - 0.5 ) * 0.2 * close;
        sBump.xy += stands ? lean : lean.yx; // vUvM.x runs across, vUvM.y along
        sBump.z -= 0.25 * joint;
        if ( tar > 0.0 ) { // a layer of asphalt with a black seam, a little sunken
          vec3 black = vec3( 0.082, 0.081, 0.08 ) * ( 0.8 + 0.4 * wn( vXZ * 1.7 ) ) * ( 1.0 + close * ( wh( floor( vXZ * 170.0 ) ) - 0.5 ) * 0.7 ) * wear.x;
          c = mix( c, mix( black, vec3( 0.022 ), 0.8 * rim ), tar );
          sBump *= 1.0 - 0.7 * tar;
        }
        if ( ${slabs.map((k) => `vKind == ${k}`).join(' || ')} ) { // trodden chewing gum
          vec2 g = vXZ * 3.1, gi = floor( g ), gp = vec2( wh( gi ), wh( gi + 3.7 ) );
          float often = smoothstep( 0.35, 0.8, wn( vXZ * 0.21 + 5.0 ) ); // more in some places than in others
          float gum = ( 1.0 - smoothstep( 0.03, 0.055, length( g - gi - 0.2 - 0.6 * gp ) * ( 0.8 + 0.4 * wh( gi + 1.3 ) ) ) ) * step( 0.9 - 0.5 * often, wh( gi + 9.1 ) );
          c *= 1.0 - 0.36 * ( 1.0 - tar ) * gum * ( 1.0 - smoothstep( 0.02, 0.1, max( w.x, w.y ) ) );
        }
      }
      if ( ${lanes.map((k) => `vKind == ${k}`).join(' || ')} ) { // the same grime and sand, thicker towards the gutter
        vec3 wear = wearAt( vXZ + 300.0, 0.0 );
        c = mix( c * mix( 1.0, wear.x, 0.65 + 0.35 * vMask.x ), vec3( 0.15, 0.135, 0.11 ), wear.y * ( 0.25 + 0.75 * vMask.x ) );
      }
      if ( vKind == ${guide} ) { // white slabs of 30 cm with ribs a hand's width apart
        float fw = max( fwidth( vUvM.x ), fwidth( vUvM.y ) );
        float rib = smoothstep( 0.2, 0.45, abs( fract( vUvM.x / 0.05 ) - 0.5 ) * 2.0 );
        c *= mix( 0.9, 0.72 + 0.32 * rib, 1.0 - smoothstep( 0.008, 0.03, fw ) );
        vec2 e = 0.3 * ( 0.5 - abs( fract( vUvM / 0.3 ) - 0.5 ) );
        c *= mix( 1.0, 0.5, ( 1.0 - smoothstep( 0.003, 0.003 + max( fw, 0.003 ), min( e.x, e.y ) ) ) * clamp( 0.015 / max( fw, 0.001 ), 0.0, 1.0 ) );
        c *= 0.92 + 0.12 * sh( floor( vUvM / 0.3 ) );
        vec3 wear = wearAt( vXZ, 0.0 );
        c = mix( c * mix( 1.0, wear.x, 0.8 ), vec3( 0.12, 0.11, 0.09 ), wear.y * 0.5 );
      }
      if ( vKind == ${kerb} ) { // granite: grey stones with a grain of black and white
        float fw = fwidth( vUvM.y ), id = floor( vUvM.y ), e = min( fract( vUvM.y ), 1.0 - fract( vUvM.y ) );
        float pw = fwidth( vUvM.x );
        vec2 g = vUvM * vec2( 160.0, 150.0 );
        float grain = 1.0 - smoothstep( 0.002, 0.012, max( pw, fw ) ), s1 = sh( floor( g ) ), s2 = sh( floor( g * 0.43 + 7.0 ) );
        c *= 1.0 + grain * ( ( s1 - 0.5 ) * 0.34 - step( 0.86, s2 ) * 0.3 + step( 0.93, s1 ) * 0.25 );
        float show = 1.0 - smoothstep( 0.3, 1.2, fw );
        // a quiet difference from stone to stone: a strong one looks like a line that jumps
        c *= 1.0 + show * ( sh( vec2( id, 3.0 ) ) - 0.5 ) * 0.12;
        c *= mix( vec3( 1.0 ), mix( vec3( 0.98, 1.0, 1.02 ), vec3( 1.025, 1.0, 0.96 ), sh( vec2( id, 9.0 ) ) ), show );
        float joint = 1.0 - smoothstep( 0.006, 0.006 + max( fw, 0.004 ), e );
        c = mix( c, vec3( 0.05, 0.045, 0.036 ), 0.8 * joint * clamp( 0.03 / max( fw, 0.001 ), 0.0, 1.0 ) );
        // the joint to the paving behind, and black from tyres on the face
        c = mix( c, vec3( 0.055, 0.052, 0.036 ), 0.8 * smoothstep( 0.342 - pw, 0.342 + pw, vUvM.x ) );
        c *= 1.0 - 0.3 * smoothstep( 0.45, 0.75, sn( vec2( vUvM.y * 1.3, 4.0 ) ) ) * ( 1.0 - smoothstep( 0.1, 0.16, vUvM.x ) );
      }`;

/** Kinds laid slab by slab. */
export const SLABS = /^(pave_|bank_paved|drive_paving|path_paving)/;

type Positions = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
/** Places told apart by a number: names of letters for each of them were most of the work. */
const spot = (i: number, j: number): number => i * 0x4000000 + j;
const spotOf = (P: Positions, v: number): number => spot(Math.round(P.getX(v) * 50), Math.round(P.getZ(v) * 50));

/** Where few people tread: at the free edge of the paving (walls, gardens, lawns), not at the kerb. */
export class Quiet {
  private edge = new Set<number>();
  private road = new Set<number>();

  private constructor() {}

  static *of(slabs: readonly THREE.BufferGeometry[], kerbs: readonly KerbLine[]): Steps<Quiet> {
    const q = new Quiet();
    for (const { line } of kerbs) {
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [ax, az, bx, bz] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!];
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25) || 1;
        for (let s = 0; s <= n; s++) q.road.add(spot(Math.round((ax + ((bx - ax) * s) / n) * 2), Math.round((az + ((bz - az) * s) / n) * 2)));
      }
      yield;
    }
    // sides that belong to one triangle only are the border; corners are numbered, a side is the two numbers
    const [numbers, spots] = [new Map<number, number>(), [] as number[]];
    const numberOf = (at: number): number => {
      let n = numbers.get(at);
      if (n === undefined) numbers.set(at, (n = spots.push(at) - 1));
      return n;
    };
    const sides = new Set<number>();
    const side = (a: number, b: number): void => {
      const name = Math.min(a, b) * 0x4000000 + Math.max(a, b);
      if (!sides.delete(name)) sides.add(name);
    };
    for (const g of slabs) {
      const [P, I] = [g.getAttribute('position'), g.index!];
      for (let k = 0; k < I.count; k += 3) {
        if (k % 3000 === 2997) yield;
        const [a, b, c] = [numberOf(spotOf(P, I.getX(k))), numberOf(spotOf(P, I.getX(k + 1))), numberOf(spotOf(P, I.getX(k + 2)))];
        side(a, b);
        side(b, c);
        side(c, a);
      }
    }
    yield;
    for (const s of sides) q.edge.add(spots[Math.floor(s / 0x4000000)]!).add(spots[s % 0x4000000]!);
    return q;
  }

  private byRoad(x: number, z: number): boolean {
    const [i, j] = [Math.round(x * 2), Math.round(z * 2)];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.road.has(spot(i + a, j + b))) return true;
    return false;
  }

  /** 0 … 255 for every corner. */
  at(g: THREE.BufferGeometry): Uint8Array {
    const P = g.getAttribute('position');
    return Uint8Array.from({ length: P.count }, (_, v) => (this.edge.has(spotOf(P, v)) && !this.byRoad(P.getX(v), P.getZ(v)) ? 255 : 0));
  }
}

/** For the ground's shader: yards and squares, all in one kind of paving, concrete stones of 20 x 10 cm along and across the houses. `way`: 256 = a quarter turn; px = metres per pixel. */
export const LAID_STONES = /* glsl */ `${LINES}
${WEAR}
      void laidStones( vec2 xz, float way, float px, float grain, float wall, inout vec3 colour, inout vec3 relief ) {
        float t = way * ${(Math.PI / 512).toFixed(8)};
        mat2 turn = mat2( cos( t ), - sin( t ), sin( t ), cos( t ) );
        vec2 size = vec2( 0.2, 0.1 ), at = turn * xz, q = at / size, w = max( vec2( px ) / size, vec2( 0.0005 ) );
        q.x += 0.5 * mod( floor( q.y ), 2.0 );
        vec2 cell = floor( q ), f = q - cell, m = min( f, 1.0 - f ) * size;
        float one = 1.0 - smoothstep( 0.25, 0.9, w.y ), near = 1.0 - smoothstep( 0.02, 0.12, w.y );
        float jx = sLines( q.x, 0.005 / size.x, w.x ), jy = sLines( q.y, 0.005 / size.y, w.y ), joint = jx + jy - jx * jy;
        float a = wh( cell ), b = wh( cell.yx + 71.0 );
        vec3 wear = wearAt( xz, wall );
        colour = vec3( 0.205, 0.199, 0.187 ) * ( 0.92 + 0.16 * grain ) * ( 1.0 + ( ( a - 0.5 ) * 0.26 + ( a > 0.93 ? 0.1 : 0.0 ) - ( b > 0.94 ? 0.12 : 0.0 ) ) * one );
        colour *= mix( vec3( 1.0 ), vec3( 1.04, 1.0, 0.94 ), ( b - 0.5 ) * 1.6 * one );
        colour *= 1.0 + ( wn( xz * 9.0 + 7.0 * vec2( a, b ) ) - 0.5 ) * 0.22 * one;
        colour *= 1.0 - 0.18 * near * ( 1.0 - smoothstep( 0.0, 0.016, min( m.x, m.y ) ) );
        colour *= 1.0 - 0.28 * near * step( 0.65, a ) * ( 1.0 - smoothstep( 0.003, 0.011, b > 0.5 ? m.x : m.y ) );
        vec3 fill = mix( vec3( 0.062, 0.055, 0.044 ), vec3( 0.04, 0.055, 0.02 ), wear.z * smoothstep( 0.3, 0.7, wn( xz * 3.1 ) ) );
        colour = mix( colour, fill, joint * mix( 0.8, 0.97, wear.z ) );
        float creep = wear.z * wear.z * near * ( 1.0 - smoothstep( 0.0, 0.03, min( m.x, m.y ) ) ) * smoothstep( 0.45, 0.8, wn( xz * 23.0 ) );
        colour = mix( colour, vec3( 0.045, 0.062, 0.022 ), creep * 0.7 );
        colour = mix( colour * wear.x, vec3( 0.2, 0.175, 0.135 ), wear.y );
        vec2 bevel = vec2( f.x < 0.5 ? - 1.0 : 1.0, f.y < 0.5 ? - 1.0 : 1.0 ) * ( 1.0 - smoothstep( vec2( 0.0 ), vec2( 0.008 ), m ) );
        vec2 s = ( vec2( a, b ) - 0.5 ) * mix( 0.07, 0.18, step( 0.93, b ) ) * one + bevel * 0.6 * near;
        relief = vec3( s * turn, 0.88 );
      }`;
