// Paving worked out by maths (switch `realPavements`): what streets.ts puts into its shader for slabs, setts and granite kerbs,
// and what it needs to know about a pavement when a tile loads: where few people tread and where cars cross.
import * as THREE from 'three';
import type { KerbLine } from '../core/types';
import { drivesOf } from './kerbstones';
import { pushTo } from './lines';
import type { Look } from './streets';

const SETTS: Partial<Look> = { tex: 'asphalt_new', metres: 2.1, colour: [0.165, 0.158, 0.145], bump: 0.4 };
/** The texture gives only the grain of the stone. */
export const WORKED: Record<string, Partial<Look>> = {
  kerb: { colour: [0.3, 0.29, 0.268], bump: 0.35, shine: 0.4 },
  gutter_sett: { tex: 'asphalt_new', metres: 2.1, colour: [0.15, 0.145, 0.134], bump: 0.4 },
  pave_blocks: { tex: 'asphalt_new', metres: 2.1, colour: [0.232, 0.222, 0.202], bump: 0.4 },
  pave_slabs: { tex: 'asphalt_new', metres: 2.1, colour: [0.25, 0.24, 0.22], bump: 0.4 },
  pave_drive: { ...SETTS },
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
  pave_drive: [0.1, 0.1, 0.009, 2],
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

/** `stones`: STONES per kind, zeros where a kind is not laid in stones. */
export const PAVING_PARS = (stones: readonly (readonly number[])[]): string => /* glsl */ `
      const vec4 S_STONE[ ${stones.length} ] = vec4[ ${stones.length} ]( ${stones.map((s) => `vec4( ${s.map((x) => x.toFixed(4)).join(', ')} )`).join(', ')} );
${LINES}`;

/**
 * Joints are averaged over what a pixel covers, so they thin out into the plain tone with distance instead of flickering; tone,
 * tilt, cracks and moss come from the place of a stone and fade the same way. `kerb`, `slabs`: numbers of these kinds.
 */
export const PAVING = (kerb: number, slabs: number): string => /* glsl */ `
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
        c *= 1.0 + ( ( a - 0.5 ) * 0.13 + ( b > 0.95 ? 0.06 : 0.0 ) - ( d > 0.96 ? 0.07 : 0.0 ) ) * one;
        c *= mix( vec3( 1.0 ), vec3( 1.03, 1.0, 0.95 ), ( d - 0.5 ) * 1.6 * one );
        vec2 m = min( f, 1.0 - f ) * size; // metres to the edge of the stone
        c *= 1.0 - 0.1 * near * ( 1.0 - smoothstep( 0.0, 0.03, min( m.x, m.y ) ) );
        // here and there one has sunk at a side or is broken
        vec2 tilt = ( vec2( a, d ) - 0.5 ) * mix( 0.035, 0.13, step( 0.94, b ) ) * one;
        if ( a > 0.975 && size.x > 0.25 ) {
          float line = f.y - 0.5 - ( d - 0.5 ) * ( f.x - 0.5 ) * 1.8 - ( sn( vUvM * 21.0 ) - 0.5 ) * 0.16;
          c *= 1.0 - 0.55 * near * ( 1.0 - smoothstep( 0.006, 0.006 + w.y * 1.5, abs( line ) ) );
        }
        // the joint: a groove full of sand and dirt; moss where few feet go: at walls and lawns, and in patches
        float quiet = clamp( vMask.z * 1.1 + smoothstep( 0.62, 0.95, sn( vXZ * 0.45 + 31.0 ) ) * 0.7, 0.0, 1.0 );
        vec3 fill = mix( vec3( 0.062, 0.055, 0.044 ), vec3( 0.04, 0.055, 0.02 ), quiet * smoothstep( 0.3, 0.7, sn( vXZ * 3.1 ) ) );
        c = mix( c, fill, joint * mix( 0.62, 0.95, quiet ) );
        float creep = quiet * quiet * near * ( 1.0 - smoothstep( 0.0, 0.035, min( m.x, m.y ) ) ) * smoothstep( 0.45, 0.8, sn( vXZ * 23.0 ) );
        c = mix( c, vec3( 0.045, 0.062, 0.022 ), creep * 0.7 );
        c *= 1.0 - 0.16 * vMask.z * sn( vXZ * 2.3 + 11.0 );
        float br = max( stone.z * 1.6, 0.007 );
        vec2 bevel = vec2( f.x < 0.5 ? -1.0 : 1.0, f.y < 0.5 ? -1.0 : 1.0 ) * ( 1.0 - smoothstep( vec2( 0.0 ), vec2( br ), m ) );
        vec2 lean = tilt + bevel * 0.5 * near;
        sBump.xy += stands ? lean : lean.yx; // vUvM.x runs across, vUvM.y along
        sBump.z -= 0.25 * joint;
        if ( vKind == ${slabs} ) { // trodden chewing gum
          vec2 g = vXZ * 2.6, gi = floor( g ), gp = vec2( sh( gi ), sh( gi + 3.7 ) );
          float gum = ( 1.0 - smoothstep( 0.035, 0.05, length( g - gi - 0.2 - 0.6 * gp ) ) ) * step( 0.55, sh( gi + 9.1 ) );
          c *= 1.0 - 0.3 * gum * ( 1.0 - smoothstep( 0.02, 0.1, max( w.x, w.y ) ) );
        }
      }
      if ( vKind == ${kerb} ) { // granite: grey stones with a grain of black and white
        float fw = fwidth( vUvM.y ), id = floor( vUvM.y ), e = min( fract( vUvM.y ), 1.0 - fract( vUvM.y ) );
        float pw = fwidth( vUvM.x );
        vec2 g = vUvM * vec2( 160.0, 150.0 );
        float grain = 1.0 - smoothstep( 0.002, 0.012, max( pw, fw ) ), s1 = sh( floor( g ) ), s2 = sh( floor( g * 0.43 + 7.0 ) );
        c *= 1.0 + grain * ( ( s1 - 0.5 ) * 0.34 - step( 0.86, s2 ) * 0.3 + step( 0.93, s1 ) * 0.25 );
        float show = 1.0 - smoothstep( 0.3, 1.2, fw );
        c *= 1.0 + show * ( sh( vec2( id, 3.0 ) ) - 0.5 ) * 0.34;
        c *= mix( vec3( 1.0 ), mix( vec3( 0.95, 0.99, 1.05 ), vec3( 1.07, 0.99, 0.88 ), sh( vec2( id, 9.0 ) ) ), show );
        float joint = 1.0 - smoothstep( 0.006, 0.006 + max( fw, 0.004 ), e );
        c = mix( c, vec3( 0.05, 0.045, 0.036 ), 0.8 * joint * clamp( 0.03 / max( fw, 0.001 ), 0.0, 1.0 ) );
        // the joint to the paving behind, and black from tyres on the face
        c = mix( c, vec3( 0.055, 0.052, 0.036 ), 0.8 * smoothstep( 0.342 - pw, 0.342 + pw, vUvM.x ) );
        c *= 1.0 - 0.3 * smoothstep( 0.45, 0.75, sn( vec2( vUvM.y * 1.3, 4.0 ) ) ) * ( 1.0 - smoothstep( 0.1, 0.16, vUvM.x ) );
      }`;

/** Kinds laid slab by slab. */
export const SLABS = /^(pave_|bank_paved|drive_paving|path_paving)/;

type Positions = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
const nameOf = (P: Positions, v: number): string => `${Math.round(P.getX(v) * 50)}_${Math.round(P.getZ(v) * 50)}`;

/** Where few people tread: at the free edge of the paving (walls, gardens, lawns), not at the kerb. */
export class Quiet {
  private edge = new Set<string>();
  private road = new Set<string>();

  constructor(slabs: readonly THREE.BufferGeometry[], kerbs: readonly KerbLine[]) {
    for (const { line } of kerbs) {
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [ax, az, bx, bz] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!];
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25) || 1;
        for (let s = 0; s <= n; s++) this.road.add(`${Math.round((ax + ((bx - ax) * s) / n) * 2)}_${Math.round((az + ((bz - az) * s) / n) * 2)}`);
      }
    }
    // sides that belong to one triangle only are the border
    const sides = new Map<string, [string, string]>();
    for (const g of slabs) {
      const [P, I] = [g.getAttribute('position'), g.index!];
      for (let k = 0; k < I.count; k += 3) {
        const names = [0, 1, 2].map((c) => nameOf(P, I.getX(k + c)));
        for (let c = 0; c < 3; c++) {
          const [a, b] = [names[c]!, names[(c + 1) % 3]!];
          const name = a < b ? `${a} ${b}` : `${b} ${a}`;
          if (!sides.delete(name)) sides.set(name, [a, b]);
        }
      }
    }
    for (const [a, b] of sides.values()) this.edge.add(a).add(b);
  }

  private byRoad(x: number, z: number): boolean {
    const [i, j] = [Math.round(x * 2), Math.round(z * 2)];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.road.has(`${i + a}_${j + b}`)) return true;
    return false;
  }

  /** 0 … 255 for every corner. */
  of(g: THREE.BufferGeometry): Uint8Array {
    const P = g.getAttribute('position');
    return Uint8Array.from({ length: P.count }, (_, v) => (this.edge.has(nameOf(P, v)) && !this.byRoad(P.getX(v), P.getZ(v)) ? 255 : 0));
  }
}

/** The metre of pavement behind a lowered kerb where cars cross it: paved with small setts. */
export class Drives {
  private cells = new Map<string, { x: number; z: number }[]>();

  constructor(kerbs: readonly KerbLine[]) {
    for (const p of drivesOf(kerbs)) pushTo(this.cells, `${Math.floor(p.x / 2)}_${Math.floor(p.z / 2)}`, p);
  }

  /** Does the triangle at place `k` of the index lie there? */
  has(P: Positions, I: THREE.BufferAttribute, k: number): boolean {
    const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
    const [x, z] = [(P.getX(a) + P.getX(b) + P.getX(c)) / 3, (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3];
    const [i, j] = [Math.floor(x / 2), Math.floor(z / 2)];
    for (let m = -1; m <= 1; m++) {
      for (let n = -1; n <= 1; n++) for (const p of this.cells.get(`${i + m}_${j + n}`) ?? []) if (Math.hypot(p.x - x, p.z - z) < 1.15) return true;
    }
    return false;
  }
}

/** For the ground's shader: yards and squares, all in one kind of paving, concrete stones of 20 x 10 cm along and across the houses. `way`: 256 = a quarter turn; px = metres per pixel. */
export const LAID_STONES = /* glsl */ `${LINES}
      float lsh( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
      void laidStones( vec2 xz, float way, float px, float grain, inout vec3 colour, inout vec3 relief ) {
        float t = way * ${(Math.PI / 512).toFixed(8)};
        mat2 turn = mat2( cos( t ), - sin( t ), sin( t ), cos( t ) );
        vec2 size = vec2( 0.2, 0.1 ), at = turn * xz, q = at / size, w = max( vec2( px ) / size, vec2( 0.0005 ) );
        q.x += 0.5 * mod( floor( q.y ), 2.0 );
        vec2 cell = floor( q ), f = q - cell, m = min( f, 1.0 - f ) * size;
        float one = 1.0 - smoothstep( 0.25, 0.9, w.y ), near = 1.0 - smoothstep( 0.02, 0.12, w.y );
        float jx = sLines( q.x, 0.005 / size.x, w.x ), jy = sLines( q.y, 0.005 / size.y, w.y ), joint = jx + jy - jx * jy;
        float a = lsh( mod( cell, 4096.0 ) ), b = lsh( mod( cell.yx + 71.0, 4096.0 ) );
        colour = vec3( 0.205, 0.199, 0.187 ) * ( 0.95 + 0.1 * grain ) * ( 1.0 + ( a - 0.5 ) * 0.15 * one );
        colour = mix( colour, vec3( 0.062, 0.058, 0.046 ), joint * 0.62 );
        vec2 bevel = vec2( f.x < 0.5 ? - 1.0 : 1.0, f.y < 0.5 ? - 1.0 : 1.0 ) * ( 1.0 - smoothstep( vec2( 0.0 ), vec2( 0.008 ), m ) );
        vec2 s = ( vec2( a, b ) - 0.5 ) * 0.07 * one + bevel * 0.4 * near;
        relief = vec3( s * turn, 0.88 );
      }`;
