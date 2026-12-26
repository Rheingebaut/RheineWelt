// Real streets: raised pavements with kerbs and gutters, carriageways, paths with soft edges,
// road markings, tram and railway track beds (tools/bake/roads_geom.py, formats and
// how the game uses them in docs/contracts/world.md).
//
// All surface kinds of a 125 m chunk are ONE mesh with one shader: every vertex carries its kind,
// and the shader takes colour, texture layer and shine from the table LOOKS. The colour is tinted
// by the aerial photo the way surfaces.ts tints the ground, so street and ground match where they
// meet. Towards the end of the range the street turns into the plain photo; past it the chunk is
// not drawn, and the terrain triangles that were left out under it come back (`plug`).
//
// Light and shadows come from look.ts. Physics gets `collision.bin` through World.
import * as THREE from 'three';
import { lowerStreets, settleStreets, type BridgeEdit } from './bridges';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../core/base';
import { isOn } from '../core/switches';
import type { RailLine, WaterShape } from '../core/types';
import { LAYER_DETAIL } from './look';
import { pushTo } from './lines';
import { geometryOf, still } from './meshes';
import { cutGeometry, type Outline } from './openings';
import { breathe } from './tiles/pace';
import { dressTracks, GROOVED } from './tracks';
import { DELIGHT_FN, SURFACE_LOOK, detailTexture, loadStack, type GroundKit, type SurfaceClass } from './surfaces';

interface Look {
  /** Layer of the ground kit that gives the structure; null = plain colour. */
  tex: string | null;
  /** Real size of one texture tile. */
  metres: number;
  /** Mean colour in linear light. */
  colour: [number, number, number];
  /** How far the photo may move the brightness (`lo`..`hi` times `colour`) and how much of its tint shows. */
  lo: number;
  hi: number;
  hue: number;
  bump: number;
  shine: number;
  /** Where surfaces overlap by some centimetres, the higher order wins. */
  order: number;
  /** Blur of the photo that tints it (texture level): 3.4 = 2.6 m, 5 = 8 m. */
  blur: number;
  /** Distance of joints along the piece, metres. */
  joint?: number;
  metal?: number;
}

/** A carriageway or pavement: the photo shows cars, shadows and paint there, so it may tint only a little. */
const hard = (tex: string, metres: number, colour: [number, number, number], more: Partial<Look> = {}): Look => ({
  tex, metres, colour, lo: 0.88, hi: 1.22, hue: 0.12, bump: 0.8, shine: 0.3, order: 1, blur: 5, ...more,
});
/** The same surface as a ground class of surfaces.ts, colour and tint included. */
const like = (cls: SurfaceClass, more: Partial<Look> = {}): Look => {
  const s = SURFACE_LOOK[cls];
  return { tex: s.layer!, metres: 2, colour: s.colour, lo: s.lo, hi: s.hi, hue: s.hue, bump: s.bump, shine: s.shine, order: 1, blur: 3.4, ...more };
};

const SETT_GREY: [number, number, number] = [0.17, 0.165, 0.155];
const CONCRETE: [number, number, number] = [0.27, 0.26, 0.24];

/** Every kind in roads.glb. The order is the number stored in the vertices. */
const LOOKS: Record<string, Look> = {
  road_asphalt: hard('asphalt_patched', 2.2, [0.095, 0.095, 0.096]),
  road_asphalt_quiet: hard('asphalt', 2, [0.115, 0.113, 0.11]),
  road_paving: hard('blocks', 1.8, [0.24, 0.225, 0.205]),
  road_concrete: hard('asphalt_new', 2.1, CONCRETE),
  road_sett: hard('sett', 2, SETT_GREY, { bump: 1.1 }),
  road_gravel: like('gravel'),
  road_earth: like('soil'),
  gutter_sett: hard('sett', 1.3, [0.15, 0.147, 0.14], { order: 2, bump: 1.1 }),
  gutter_concrete: hard('asphalt_new', 2.1, [0.25, 0.243, 0.225], { order: 2, joint: 0.5 }),
  kerb: hard('asphalt_new', 2.1, [0.31, 0.305, 0.29], { order: 3, joint: 1 }),
  pave_blocks: hard('paved', 1.35, [0.225, 0.215, 0.2]),
  pave_slabs: hard('paved', 1.8, [0.265, 0.255, 0.235]),
  // the photo is grey beside a road: less of its tint than on an open lawn
  verge_grass: like('lawn', { hue: 0.3, hi: 1.4 }),
  bank_grass: like('lawn', { hue: 0.3, hi: 1.4 }),
  bank_paved: hard('paved', 1.35, [0.235, 0.225, 0.208]),
  drive_asphalt: hard('asphalt_new', 2.1, [0.105, 0.104, 0.102]),
  drive_concrete: hard('asphalt_new', 2.1, CONCRETE),
  drive_paving: hard('herringbone', 2, [0.22, 0.2, 0.18]),
  drive_sett: hard('sett', 2, SETT_GREY, { bump: 1.1 }),
  drive_gravel: like('gravel'),
  path_paving: hard('herringbone', 2, [0.22, 0.205, 0.185]),
  path_asphalt: hard('asphalt_new', 2.1, [0.105, 0.104, 0.1]),
  path_concrete: hard('asphalt_new', 2.1, CONCRETE),
  path_sett: hard('sett', 2, SETT_GREY, { bump: 1.1 }),
  path_gravel: like('gravel'),
  path_earth: like('soil'),
  tram_bed: hard('sett', 1.6, [0.15, 0.147, 0.14], { bump: 1.1 }),
  ballast: like('ballast', { metres: 1.6 }),
  rail: { tex: null, metres: 1, colour: [0.15, 0.128, 0.107], lo: 1, hi: 1, hue: 0, bump: 0, shine: 0.8, order: 3, blur: 5, metal: 0.6 },
  tram_rail: { tex: null, metres: 1, colour: [0.159, 0.144, 0.127], lo: 1, hi: 1, hue: 0, bump: 0, shine: 0.8, order: 3, blur: 5, metal: 0.5 },
  sleeper: { tex: null, metres: 1, colour: [0.266, 0.254, 0.227], lo: 1, hi: 1, hue: 0, bump: 0, shine: 0.3, order: 2, blur: 5 },
  // u = metres from the left edge of the lanes, a lane counted as 3.75 m; second mask value = number of lanes (tools/bake/motorway/)
  road_motorway: hard('asphalt', 2.4, [0.112, 0.112, 0.113], { hue: 0.05, lo: 0.94, hi: 1.08 }),
};
/** Tracks with their real shape (switch `trackBed`, src/world/tracks.ts): kinds of their own, behind the others. */
const TRACK_BED = isOn('trackBed');
if (TRACK_BED) {
  Object.assign(LOOKS, {
    track_groove: { tex: null, metres: 1, colour: [0.06, 0.058, 0.055], lo: 1, hi: 1, hue: 0, bump: 0, shine: 0.3, order: 4, blur: 5, metal: 0.5 },
    track_sett: hard('asphalt_new', 0.9, [0.168, 0.162, 0.152], { order: 3, bump: 0.5 }),
    track_asphalt: hard('asphalt_new', 2.1, [0.098, 0.097, 0.095], { order: 3 }),
  } satisfies Record<string, Look>);
}
const KINDS = Object.keys(LOOKS);
const BALLAST = KINDS.indexOf('ballast');

/** Layers of public/textures/streets/marks.webp (tools/assets/street_marks.py); the last one is no layer, but the line in yellow. */
const MARKS = ['line', 'area', 'bicycle', 'thirty', 'arrow_left', 'arrow_right', 'arrow_straight', 'arrow_straightright', 'line_yellow'];
const PAINT = 'vec3( 0.50, 0.495, 0.46 )';

const CHUNK = 125;
const PER = 4;
/** Deeper than the terrain ever pokes through the streets (10 cm, by the brook). */
const BED_DEPTH = 0.15;
/** The street starts to turn into the photo at this share of the range. */
const FADE_FROM = 0.62;

const f1 = (v: number[]): string => v.map((x) => x.toFixed(4)).join(', ');
const NOISE = /* glsl */ `
float sh( vec2 p ) { return fract( sin( dot( p, vec2( 12.98, 78.23 ) ) ) * 43758.5 ); }
float sn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( sh( i ), sh( i + vec2( 1, 0 ) ), f.x ), mix( sh( i + vec2( 0, 1 ) ), sh( i + vec2( 1, 1 ) ), f.x ), f.y ); }`;

type StreetPart = 'solid' | 'edge' | 'mark';
/** The parts in the order in which they are drawn, streets before the ground: that saves shading the ground that lies hidden below them. */
const ORDER = [['solid', -1], ['edge', 1], ['mark', 2]] as const;

/** What the name of a surface in the files means; kind < 0 = nothing known. */
function kindOf(name: string): { part: StreetPart; kind: number } {
  if (name.startsWith('mark_')) return { part: 'mark', kind: MARKS.indexOf(name.slice(5)) };
  return { part: name.endsWith('_edge') ? 'edge' : 'solid', kind: KINDS.indexOf(name.replace('_edge', '')) };
}

function partMesh(part: StreetPart, order: number, pieces: readonly Piece[], material: THREE.Material, name: string): THREE.Mesh {
  // kerbs throw their small shadow in the nearest shadow band only
  const mesh = still(new THREE.Mesh(mergePieces(pieces), material), name, part === 'solid' ? 'both' : 'receive');
  mesh.renderOrder = order;
  return mesh;
}

/** The tracks' own part of the shader: `c` is the colour so far; steel, relief and roughness are changed too. */
const kindIs = (name: string): string => `vKind == ${KINDS.indexOf(name)}`;
const TRACK_PARS = /* glsl */ `
      // how much of the pixel lies between a and b, soft where it covers more than that
      float tBand( float x, float a, float b, float w ) { return clamp( ( x - a ) / w + 0.5, 0.0, 1.0 ) * clamp( ( b - x ) / w + 0.5, 0.0, 1.0 ); }`;
const TRACK_LOOK = !TRACK_BED ? '' : /* glsl */ `
      float tSteel = 0.0;
      if ( ${kindIs('rail')} ) {
        tSteel = smoothstep( 0.55, 0.92, vMask.y );
        vec3 flank = mix( vec3( 0.07, 0.049, 0.036 ), vec3( 0.115, 0.075, 0.05 ), sn( vec2( vUvM.y * 1.7, vUvM.x * 60.0 ) ) );
        flank *= 0.8 + 0.4 * sn( vec2( vUvM.y * 11.0, vUvM.x * 90.0 ) );
        c = mix( flank, vec3( 0.52, 0.53, 0.55 ), tSteel );
      } else if ( ${kindIs('track_groove')} ) {
        float x = vUvM.x, w = max( fwidth( x ), 0.0015 );
        float ragged = ( sn( vec2( vUvM.y * 9.0, 3.0 ) ) - 0.5 ) * 0.009 + ( sn( vec2( vUvM.y * 41.0, 8.0 ) ) - 0.5 ) * 0.005;
        // sealing compound beside the rail, its outer edge a little uneven, gone beyond it
        float edge = x < 0.03 ? x - ( ${(GROOVED.from + 0.016).toFixed(3)} + ragged ) : ${(GROOVED.to - 0.016).toFixed(3)} + ragged - x;
        vec3 seal = vec3( 0.032, 0.031, 0.03 ) * ( 0.8 + 0.5 * sn( vXZ * 14.0 ) );
        c = mix( vec3( 0.085, 0.083, 0.08 ), seal, clamp( edge / w + 0.5, 0.0, 1.0 ) );
        float steel = tBand( x, 0.0, ${GROOVED.head.toFixed(3)}, w ) + tBand( x, ${GROOVED.groove.toFixed(3)}, ${GROOVED.lip.toFixed(3)}, w );
        float groove = tBand( x, ${GROOVED.head.toFixed(3)}, ${GROOVED.groove.toFixed(3)}, w );
        float run = tBand( x, 0.008, 0.05, max( w, 0.008 ) );
        c = mix( c, vec3( 0.095, 0.072, 0.056 ) * ( 0.8 + 0.4 * sn( vec2( vUvM.y * 6.0, x * 80.0 ) ) ), steel );
        c = mix( c, vec3( 0.52, 0.53, 0.55 ), run );
        // sand and rust at the bottom of the groove, its wall towards the head in the dark
        c = mix( c, mix( vec3( 0.008 ), vec3( 0.04, 0.03, 0.022 ), smoothstep( ${GROOVED.head.toFixed(3)}, ${GROOVED.groove.toFixed(3)}, x ) * sn( vec2( vUvM.y * 3.0, 1.0 ) ) ), groove );
        tSteel = run * ( 1.0 - groove );
        // rounded shoulders of head and lip
        sBump.x += ( smoothstep( 0.046, 0.056, x ) * ( 1.0 - step( 0.057, x ) ) - ( 1.0 - smoothstep( 0.0, 0.009, x ) ) * step( 0.0, x ) ) * 0.55 * clamp( 0.006 / w, 0.0, 1.0 );
      } else if ( ${kindIs('track_sett')} ) {
        // granite setts in rows across the track, every stone its own tone, joints of sand
        const vec2 STONE = vec2( 0.155, 0.125 );
        float row = floor( vUvM.y / STONE.y );
        vec2 q = vec2( vUvM.x / STONE.x + ( mod( row, 2.0 ) * 0.5 + ( sh( vec2( row, 2.0 ) ) - 0.5 ) * 0.22 ), vUvM.y / STONE.y );
        vec2 stone = vec2( floor( q.x ), row ), f = fract( q );
        vec2 d = ( 0.5 - abs( f - 0.5 ) ) * STONE;
        float wear = ( sn( vXZ * 19.0 ) - 0.5 ) * 0.008, w = max( max( fwidth( vUvM.x ), fwidth( vUvM.y ) ), 0.002 );
        float near = clamp( 0.05 / w - 0.6, 0.0, 1.0 );
        float in1 = min( d.x, d.y ) + wear + ( sh( stone + 5.0 ) - 0.5 ) * 0.004;
        float joint = 1.0 - smoothstep( 0.005, 0.0085 + w, in1 );
        c *= mix( 1.0, 0.82 + 0.36 * sh( stone ), 0.35 + 0.65 * near );
        c = mix( c, c * vec3( 1.05, 0.98, 0.93 ), step( 0.8, sh( stone + 9.0 ) ) * near );
        c = mix( c * mix( 0.86, 1.0, near ), vec3( 0.066, 0.061, 0.052 ), joint * near );
        vec2 lean = smoothstep( vec2( 0.03 ), vec2( 0.004 ), d ) * sign( f - 0.5 );
        sBump.xy = sBump.xy * 0.6 + ( lean * 0.5 + ( vec2( sh( stone + 1.0 ), sh( stone + 2.0 ) ) - 0.5 ) * 0.12 ) * near;
        sBump.z = mix( 0.55, 0.95, joint );
      }
      if ( ${kindIs('track_sett')} || ${kindIs('track_asphalt')} ) {
        // a row of long stones closes the strip; brake dust and rust beside the rails, a trace of oil in the middle
        float w = max( fwidth( vUvM.y ), 0.002 ), x = abs( vUvM.x );
        float close = 1.0 - smoothstep( 0.985, 1.0, vMask.y );
        if ( close > 0.0 && vMask.y < 0.985 ) {
          float j = 0.5 - abs( fract( vUvM.y * 3.6 ) - 0.5 );
          c = vec3( 0.2, 0.195, 0.182 ) * ( 0.8 + 0.4 * sh( vec2( floor( vUvM.y * 3.6 ), 4.0 ) ) ) * ( 0.9 + 0.2 * sn( vXZ * 23.0 ) );
          float gap = max( 1.0 - smoothstep( 0.012, 0.03 + w * 3.6, j ), smoothstep( 0.86, 0.95, vMask.y ) );
          c = mix( c, vec3( 0.05, 0.045, 0.036 ), gap * clamp( 0.03 / w, 0.0, 1.0 ) );
          sBump = vec3( 0.0, 0.0, 0.7 );
        }
        float beside = exp( - pow( ( x - 0.75 ) / 0.2, 2.0 ) ) * ( 0.5 + 0.7 * sn( vec2( vUvM.y * 0.7, x * 3.0 ) ) );
        c = mix( c, c * vec3( 0.84, 0.75, 0.67 ), clamp( beside, 0.0, 1.0 ) * 0.5 );
        c *= 1.0 - 0.14 * exp( - x * x / 0.06 ) * sn( vec2( vUvM.y * 0.45, 6.0 ) );
      }
      if ( ${kindIs('sleeper')} ) {
        float id = floor( vUvM.y ), x = abs( abs( vUvM.x ) - 0.7525 );
        c *= ( 0.74 + 0.34 * sh( vec2( id, 1.0 ) ) ) * ( 0.84 + 0.32 * sn( vUvM * vec2( 9.0, 34.0 ) + id ) );
        c *= 0.92 + 0.16 * sn( vXZ * 60.0 );
        float stain = exp( - x * x / 0.035 ) * ( 0.55 + 0.6 * sn( vec2( vUvM.x * 14.0, id * 3.1 ) ) );
        c = mix( c, vec3( 0.115, 0.07, 0.043 ), clamp( stain, 0.0, 0.85 ) );
        c = mix( c, vec3( 0.07, 0.045, 0.032 ), step( 0.5, vMask.y ) );
      }
      if ( vKind == ${BALLAST} ) {
        // the same stones once more, turned and in another size, taking over in patches: no tile is seen twice
        vec2 tq = mat2( 0.788, 0.616, -0.616, 0.788 ) * vXZ * 0.47 + 0.37;
        vec3 tl = vec3( tq, S_LAYER[ vKind ] );
        float turn = smoothstep( 0.42, 0.58, sn( vXZ * 0.37 + 11.0 ) * 0.7 + sn( vXZ * 1.9 ) * 0.3 );
        float t0 = sLum( texture( uKitC, vec3( vUvM * S_SCALE[ vKind ], tl.z ) ).rgb ), t1 = sLum( texture( uKitC, tl ).rgb );
        float mean = sLum( uKitMean[ int( tl.z + 0.5 ) ] );
        c *= mix( 1.0, ( 0.15 * mean + 0.85 * t1 ) / max( 0.15 * mean + 0.85 * t0, 0.004 ), turn );
        vec3 n1 = texture( uKitN, tl ).rgb;
        sBump = mix( sBump, vec3( ( mat2( 0.788, -0.616, 0.616, 0.788 ) * ( n1.xy * 2.0 - 1.0 ) ) * vec2( 1.0, -1.0 ) * tint.w, n1.z ), turn );
        c = mix( c, vec3( sLum( c ) ), 0.35 );
        // the hollows between the stones stay dark
        c *= mix( 0.62, 1.12, smoothstep( 0.35, 1.0, mix( t0, t1, turn ) / mean ) );
      }`;

const TRACK_STEEL = `if ( ${kindIs('rail')} || ${kindIs('track_groove')} ) { sMetal = 0.85 * tSteel * ( 1.0 - far ); sRough = mix( 0.88, 0.3, tSteel * ( 1.0 - far ) ); }`;
const TRACK_SHINE = `if ( ${kindIs('rail')} || ${kindIs('track_groove')} ) sShine = mix( 0.3, 1.0, tSteel * ( 1.0 - far ) );`;

/** One material per part and tile (the photo differs); the shader program is shared per part. */
function makeMaterial(part: StreetPart, photo: THREE.Texture, rect: THREE.Vector3, kit: GroundKit, marks: THREE.DataArrayTexture, range: { value: number }): THREE.MeshStandardMaterial {
  const see = part !== 'solid';
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, transparent: see, depthWrite: !see });
  m.name = `street-${part}`;
  m.userData.perTile = true; // goes with its tile (tiles/stream.ts)
  m.polygonOffset = true;
  m.polygonOffsetFactor = m.polygonOffsetUnits = part === 'mark' ? -4 : -1;
  const L = KINDS.map((k) => LOOKS[k]!);
  const layer = L.map((l) => {
    if (!l.tex) return -1;
    const i = kit.layers.indexOf(l.tex);
    if (i < 0) throw new Error(`streets: ground texture "${l.tex}" is missing`);
    return i;
  });
  const n = L.length;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uPhoto: { value: photo }, uRect: { value: rect }, uKitC: { value: kit.colour }, uKitN: { value: kit.normal },
      uKitMean: { value: kit.means }, uMarks: { value: marks }, uRange: range, uDetail: { value: detailTexture() },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aUv; attribute vec4 aStreet;
        varying vec2 vUvM; varying vec2 vXZ; varying vec3 vMask; flat varying int vKind;
        const float S_PULL[ ${n} ] = float[ ${n} ]( ${f1(L.map((l) => l.order - 1))} );`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vUvM = aUv; vXZ = position.xz; vMask = aStreet.yzw / 255.0; vKind = int( aStreet.x + 0.5 );`)
      // kerb over gutter over road: the winner is drawn a hair nearer to the eye, on the same pixel
      .replace('#include <project_vertex>', part === 'solid' ? `#include <project_vertex>
        mvPosition.xyz *= 1.0 - 0.0008 * S_PULL[ vKind ];
        gl_Position = projectionMatrix * mvPosition;` : '#include <project_vertex>');
    const pars = `
      varying vec2 vUvM; varying vec2 vXZ; varying vec3 vMask; flat varying int vKind;
      uniform sampler2D uPhoto; uniform vec3 uRect; uniform sampler2D uDetail; uniform float uRange;
      uniform highp sampler2DArray uKitC; uniform highp sampler2DArray uKitN; uniform highp sampler2DArray uMarks;
      uniform vec3 uKitMean[ ${kit.means.length} ];
      const float S_LAYER[ ${n} ] = float[ ${n} ]( ${f1(layer)} );
      const float S_SCALE[ ${n} ] = float[ ${n} ]( ${f1(L.map((l) => 1 / l.metres))} );
      const vec3 S_COLOUR[ ${n} ] = vec3[ ${n} ]( ${L.map((l) => `vec3( ${f1(l.colour)} )`).join(', ')} );
      const vec4 S_TINT[ ${n} ] = vec4[ ${n} ]( ${L.map((l) => `vec4( ${f1([l.lo, l.hi, l.hue, l.bump])} )`).join(', ')} );
      const vec4 S_MORE[ ${n} ] = vec4[ ${n} ]( ${L.map((l) => `vec4( ${f1([l.shine, l.joint ?? 0, l.metal ?? 0, l.blur])} )`).join(', ')} );
      float sLum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
      ${NOISE}
      ${DELIGHT_FN}${TRACK_BED ? TRACK_PARS : ''}`;
    const surface = /* glsl */ `
      float far = smoothstep( uRange * ${FADE_FROM.toFixed(2)}, uRange, length( vViewPosition ) );
      vec2 sUv = vec2( ( vXZ.x - uRect.x ) * uRect.z, 1.0 - ( vXZ.y - uRect.y ) * uRect.z );
      vec3 sPhoto = photoDelight( texture2D( uPhoto, sUv ).rgb, 3.4, 0.74 );
      vec4 tint = S_TINT[ vKind ]; vec4 more = S_MORE[ vKind ];
      // hard surfaces: a wide blur, so that parked cars and old paint of the photo do not show
      vec3 low = photoDelight( textureLod( uPhoto, sUv, more.w ).rgb, 3.4, 0.74 );
      vec3 nominal = S_COLOUR[ vKind ];
      float lp = max( sLum( low ), 0.002 ), ln = sLum( nominal );
      vec3 c = nominal * clamp( lp / ln, tint.x, tint.y );
      c = mix( c, low * ( sLum( c ) / lp ), tint.z );
      vec3 sBump = vec3( 0.0 );
      if ( S_LAYER[ vKind ] > -0.5 ) {
        vec3 uvw = vec3( vUvM * S_SCALE[ vKind ], S_LAYER[ vKind ] );
        vec3 t = texture( uKitC, uvw ).rgb / uKitMean[ int( S_LAYER[ vKind ] + 0.5 ) ];
        c *= mix( vec3( 1.0 ), mix( vec3( sLum( t ) ), t, 0.4 ), 0.85 );
        vec3 nn = texture( uKitN, uvw ).rgb;
        sBump = vec3( ( nn.xy * 2.0 - 1.0 ) * vec2( 1.0, -1.0 ) * tint.w, nn.z );
      }
      // slow changes of tone against tiling, dirt towards the gutter
      c *= 0.86 + 0.28 * ( sn( vXZ * 0.33 ) * 0.6 + sn( vXZ * 1.7 ) * 0.4 );
      float dirt = vMask.x * ( 0.55 + 0.9 * sn( vXZ * 5.0 ) * sn( vXZ * 1.3 + 7.0 ) );
      c = mix( c, vec3( 0.055, 0.048, 0.036 ), clamp( dirt, 0.0, 1.0 ) * 0.62 );
      if ( vKind == ${BALLAST} ) { // dust of brakes and rails near the track, washed grey stone beside it
        float rust = vMask.z * ( 0.55 + 0.6 * sn( vXZ * 1.1 + 3.0 ) );
        c = mix( vec3( sLum( c ) ) * vec3( 1.1, 1.09, 1.06 ), c * vec3( 1.22, 0.86, 0.62 ), clamp( rust, 0.0, 1.0 ) );
      }
      ${TRACK_LOOK}
      if ( more.y > 0.0 ) { // joints between kerb stones or gutter slabs, every stone a little different
        float w = fwidth( vUvM.y ), j = more.y * ( 0.5 - abs( fract( vUvM.y / more.y ) - 0.5 ) );
        c *= mix( 1.0, 0.45, ( 1.0 - smoothstep( 0.004, 0.004 + max( w, 0.004 ), j ) ) * clamp( 0.02 / max( w, 0.001 ), 0.0, 1.0 ) );
        c *= 0.88 + 0.24 * sh( vec2( floor( vUvM.y / more.y ), 3.0 ) );
      }
      if ( vKind == ${KINDS.indexOf('tram_rail')} && vUvM.x > 0.085 && vUvM.x < 0.115 ) c *= 0.06; // the groove
      if ( vKind == ${KINDS.indexOf('road_motorway')} ) {
        float lanes = floor( vMask.y * 255.0 + 0.5 ), lx = vUvM.x / 3.75, lane = floor( lx );
        float soft = clamp( 0.5 / max( fwidth( vUvM.x ), 0.001 ), 0.0, 1.0 );
        if ( lx > 0.0 && lx < lanes ) {
          // two wheel tracks per lane, darkest where the lorries drive; the middle between them stays pale
          float m = ( lx - lane ) * 3.75, a = ( m - 0.98 ) / 0.36, b = ( m - 2.77 ) / 0.36;
          float worn = exp( - a * a ) + exp( - b * b );
          float load = lane > lanes - 1.5 ? 1.0 : 0.6;
          c *= 1.05 - soft * worn * load * ( 0.17 + 0.1 * sn( vec2( lane * 9.0, vUvM.y * 0.05 ) ) );
          // paved in sections, mended in places, with a dark seam round each
          c *= 0.95 + 0.1 * sh( vec2( floor( vUvM.y / 310.0 + sh( vec2( lane, 5.0 ) ) ), 11.0 ) );
          float cell = floor( vUvM.y / 17.0 ), q = sh( vec2( cell, lane * 3.0 + 1.0 ) );
          if ( q > 0.955 ) {
            float along = vUvM.y - cell * 17.0, e = min( min( along - 1.0, 3.0 + 200.0 * ( q - 0.955 ) - along ), min( m - 0.12, 3.63 - m ) );
            if ( e > 0.0 ) c *= mix( 1.0, e < 0.05 ? 0.45 : 0.8, clamp( 0.06 / max( fwidth( vUvM.y ), 0.001 ), 0.25, 1.0 ) );
          }
        } else {
          c *= lx < 0.0 ? 1.1 : 1.16; // hard shoulder and edge strip: hardly driven, paler and dustier
        }
        // the seam between two lanes' paving
        float seam = abs( lx - floor( lx + 0.5 ) ) * 3.75;
        c *= 1.0 - 0.22 * ( 1.0 - smoothstep( 0.01, 0.035, seam ) ) * clamp( 0.03 / max( fwidth( vUvM.x ), 0.001 ), 0.0, 1.0 );
      }
      diffuseColor.rgb = mix( c, sPhoto, far );
      float sRough = mix( S_LAYER[ vKind ] < -0.5 ? ( more.z > 0.0 ? 0.52 : 0.95 ) : clamp( 0.72 + 0.28 * sBump.z, 0.6, 1.0 ), 0.9, far );
      float sMetal = more.z * ( 1.0 - far );
      ${TRACK_BED ? TRACK_STEEL : ''}
      float sShine = mix( more.x, 0.25, far );
      ${TRACK_BED ? TRACK_SHINE : ''}
      sBump.xy *= 1.0 - far;
      ${part === 'edge' ? 'diffuseColor.a *= smoothstep( 0.15, 0.85, vMask.y + ( sn( vXZ * 9.0 ) * 0.6 + sn( vXZ * 2.3 ) * 0.4 - 0.5 ) * 0.7 ) * ( 1.0 - far );' : ''}`;
    const paint = /* glsl */ `
      float far = smoothstep( uRange * ${FADE_FROM.toFixed(2)}, uRange, length( vViewPosition ) );
      int mark = vKind == ${MARKS.indexOf('line_yellow')} ? 0 : vKind;
      vec2 muv = mark == 0 ? vUvM * vec2( 1.0, 0.25 ) : mark == 1 ? vUvM * 0.5 : vUvM;
      float laid = texture( uMarks, vec3( muv, float( mark ) ) ).r;
      diffuseColor.rgb = ( mark == vKind ? ${PAINT} : vec3( 0.62, 0.36, 0.02 ) ) * ( 0.9 + 0.2 * sn( vXZ * 3.0 ) );
      diffuseColor.a *= laid * vMask.y * ( 1.0 - far );
      float sRough = 0.8, sMetal = 0.0, sShine = 0.35;`;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${pars}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${part === 'mark' ? paint : surface}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', part === 'mark' ? '' : /* glsl */ `#include <normal_fragment_maps>
        { // relief along the texture's own directions, which follow the street
          vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition );
          vec2 ux = dFdx( vUvM ), uy = dFdy( vUvM );
          vec3 a = cross( py, normal ), b = cross( normal, px );
          vec3 tu = a * ux.x + b * uy.x, tv = a * ux.y + b * uy.y;
          float len = max( dot( tu, tu ), dot( tv, tv ) );
          if ( len > 0.0 ) normal = normalize( normal + ( tu * sBump.x + tv * sBump.y ) * inversesqrt( len ) );
        }`)
      // dry stone and asphalt: no wet shine at flat angles
      .replace('vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;',
        'vec3 totalSpecular = ( reflectedLight.directSpecular + reflectedLight.indirectSpecular ) * sShine;');
  };
  m.customProgramCacheKey = () => `street-${part}`;
  return m;
}

/** How rusty the ballast is at each corner: full within a metre of the middle of a track, none beyond 2.2 m. */
export function rustOf(P: Pick<THREE.BufferAttribute, 'count' | 'getX' | 'getZ'>, rails: readonly Pick<RailLine, 'line'>[]): Uint8Array {
  const CELL = 8;
  const cells = new Map<number, [number, number, number, number][]>();
  const key = (i: number, j: number): number => (i + 20000) * 40000 + j + 20000;
  for (const { line } of rails) {
    for (let k = 0; k + 3 < line.length; k += 2) {
      const [ax, az, bx, bz] = [line[k]!, line[k + 1]!, line[k + 2]!, line[k + 3]!];
      const cell = (v: number): number => Math.floor(v / CELL);
      for (let i = cell(Math.min(ax, bx) - 2.2); i <= cell(Math.max(ax, bx) + 2.2); i++) {
        for (let j = cell(Math.min(az, bz) - 2.2); j <= cell(Math.max(az, bz) + 2.2); j++) pushTo(cells, key(i, j), [ax, az, bx, bz]);
      }
    }
  }
  return Uint8Array.from({ length: P.count }, (_, v) => {
    const [x, z] = [P.getX(v), P.getZ(v)];
    const near = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
    let d = Infinity;
    for (const [ax, az, bx, bz] of near) {
      const [dx, dz] = [bx - ax, bz - az];
      const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(ax + dx * f - x, az + dz * f - z));
    }
    return Math.round(255 * Math.min(1, Math.max(0, (2.2 - d) / 1.2)));
  });
}

/** Range of structures: they keep their surfaces at every distance. */
const ALWAYS = { value: 1e6 };

/** True when the triangle [ax, az, bx, bz, cx, cz] reaches into one of the polygons (sampled at 28 points). */
export function touches(t: readonly number[], polygons: readonly (readonly (readonly [number, number])[])[]): boolean {
  const [ax, az, bx, bz, cx, cz] = t as [number, number, number, number, number, number];
  for (const p of polygons) {
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const q of p) {
      x0 = Math.min(x0, q[0]);
      x1 = Math.max(x1, q[0]);
      z0 = Math.min(z0, q[1]);
      z1 = Math.max(z1, q[1]);
    }
    if (Math.max(ax, bx, cx) < x0 || Math.min(ax, bx, cx) > x1 || Math.max(az, bz, cz) < z0 || Math.min(az, bz, cz) > z1) continue;
    for (let a = 0; a <= 6; a++) {
      for (let c = 0; c <= 6 - a; c++) {
        const [u, v, w] = [a / 6, c / 6, 1 - (a + c) / 6];
        const [x, z] = [ax * u + bx * v + cx * w, az * u + bz * v + cz * w];
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const [m, n] = [p[i]!, p[j]!];
          if (m[1] > z !== n[1] > z && x < ((n[0] - m[0]) * (z - m[1])) / (n[1] - m[1]) + m[0]) inside = !inside;
        }
        if (inside) return true;
      }
    }
  }
  return false;
}

/** What a chunk is put together from: triangles of one kind in a source geometry. */
interface Piece {
  geometry: THREE.BufferGeometry;
  kind: number;
  /** First corners of the triangles, as places in the index. */
  tris: number[];
  /** 0 … 255 for every corner of the source. */
  rust?: Uint8Array | null;
}

/** One geometry out of all pieces; vertices used by several triangles of a piece are kept once. */
export function mergePieces(pieces: readonly Piece[]): THREE.BufferGeometry {
  let corners = 0;
  for (const p of pieces) corners += p.tris.length * 3;
  const pos = new Float32Array(corners * 3);
  const nrm = new Int8Array(corners * 4);
  const uv = new Float32Array(corners * 2);
  const more = new Uint8Array(corners * 4);
  const idx = new Uint32Array(corners);
  let n = 0;
  let o = 0;
  for (const { geometry: g, kind, tris, rust } of pieces) {
    const [P, N, U, M, I] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv'), g.getAttribute('uv1'), g.index!] as const;
    const at = new Map<number, number>();
    for (const t of tris) {
      for (let c = 0; c < 3; c++) {
        const v = I.getX(t + c);
        let k = at.get(v);
        if (k === undefined) {
          k = n++;
          at.set(v, k);
          pos.set([P.getX(v), P.getY(v), P.getZ(v)], k * 3);
          nrm.set([Math.round(N.getX(v) * 127), Math.round(N.getY(v) * 127), Math.round(N.getZ(v) * 127), 0], k * 4);
          uv.set([U.getX(v), U.getY(v)], k * 2);
          more.set([kind, Math.round(M.getX(v) * 255), Math.round(M.getY(v) * 255), rust ? rust[v]! : 0], k * 4);
        }
        idx[o++] = k;
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, n * 3), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm.slice(0, n * 4), 4, true));
  out.setAttribute('aUv', new THREE.BufferAttribute(uv.slice(0, n * 2), 2));
  out.setAttribute('aStreet', new THREE.BufferAttribute(more.slice(0, n * 4), 4));
  out.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : new Uint16Array(idx), 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

interface Chunk {
  box: THREE.Box3;
  group: THREE.Group;
  /** Terrain corners that are drawn only while the chunk is not. */
  under: Uint32Array;
  shown: boolean;
}

interface Tile {
  id: string;
  chunks: Chunk[];
  /** The left-out terrain below streets that are not drawn; shares its vertices with the ground. */
  plug: THREE.Mesh | null;
  plugIndex: THREE.BufferAttribute | null;
}

export interface StreetTileInput {
  id: string;
  x0: number;
  z0: number;
  size: number;
  photo: THREE.Texture;
  /** The tile's ground mesh with the full index of `buildGroundGeometry`; its index is cut down here. */
  ground: THREE.Mesh;
  hide: Uint8Array;
  /** Left out of the streets: stairs go down there. */
  openings?: readonly Outline[];
  /** Tracks: the ballast is brown with rust near them. */
  rails?: readonly RailLine[];
}

/** Chunk of a triangle; whole 2 m terrain cells, so that street and terrain below it always go together. */
function chunkOf(P: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, a: number, b: number, c: number, { x0, z0, size }: { x0: number; z0: number; size: number }): number {
  const cells = size / 2;
  const at = (v: number): number => Math.min(PER - 1, Math.floor((Math.min(cells - 1, Math.max(0, Math.floor(v / 2))) * PER) / cells));
  return at((P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3 - z0) * PER + at((P.getX(a) + P.getX(b) + P.getX(c)) / 3 - x0);
}

/**
 * A strip of gravel along the shore of ponds and streams, fading out on both sides: it hides the
 * steps of half a metre with which `surface.png` ends the water. Same shape as the streets' own
 * soft path edges (`path_gravel_edge`).
 */
export function shoreGeometry(water: readonly WaterShape[], heightAt: (x: number, z: number) => number | null, tile: { x0: number; z0: number; size: number }): THREE.BufferGeometry | null {
  const ACROSS = [[-0.75, 0], [-0.3, 1], [0.35, 1], [1.0, 0]] as const; // metres from the shore (minus = water side), opacity
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const mask: number[] = [];
  const idx: number[] = [];
  const onBorder = (v: number, from: number): boolean => Math.abs(v - from) < 0.15 || Math.abs(v - from - tile.size) < 0.15;
  for (const w of water) {
    if (w.tunnel || w.modelled || w.kind === 'pool') continue;
    for (const [r, ring] of (w.rings ?? []).entries()) {
      const n = ring.length / 2;
      let area = 0;
      for (let i = 0; i < n; i++) area += ring[i * 2]! * ring[((i + 1) % n) * 2 + 1]! - ring[((i + 1) % n) * 2]! * ring[i * 2 + 1]!;
      const out = Math.sign(area) * (r === 0 ? 1 : -1); // which side of the line is land
      // evenly spaced points; a side along the tile border is a cut, not a shore
      const pts: { x: number; z: number; s: number; cut: boolean }[] = [];
      let s = 0;
      for (let i = 0; i < n; i++) {
        const [ax, az, bx, bz] = [ring[i * 2]!, ring[i * 2 + 1]!, ring[((i + 1) % n) * 2]!, ring[((i + 1) % n) * 2 + 1]!];
        const len = Math.hypot(bx - ax, bz - az);
        const cut = (onBorder(ax, tile.x0) && onBorder(bx, tile.x0)) || (onBorder(az, tile.z0) && onBorder(bz, tile.z0));
        const steps = Math.max(1, Math.round(len / 1.2));
        for (let k = 0; k < steps; k++) pts.push({ x: ax + ((bx - ax) * k) / steps, z: az + ((bz - az) * k) / steps, s: s + (len * k) / steps, cut });
        s += len;
      }
      const first = pos.length / 3;
      pts.forEach((p, i) => {
        const [a, b] = [pts[(i + pts.length - 1) % pts.length]!, pts[(i + 1) % pts.length]!];
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [nx, nz] = [((b.z - a.z) / l) * out, (-(b.x - a.x) / l) * out];
        for (const [d, opacity] of ACROSS) {
          const [x, z] = [p.x + nx * d, p.z + nz * d];
          const y = heightAt(x, z) ?? heightAt(p.x, p.z) ?? 0;
          pos.push(x, y + 0.015, z);
          nrm.push(0, 1, 0);
          uv.push(d, p.s);
          mask.push(Math.min(1, Math.max(0, 0.9 - (d + 0.3) * 1.4)), opacity); // wet and dark at the water
        }
        if (p.cut) return;
        const [here, next] = [first + i * 4, first + ((i + 1) % pts.length) * 4];
        for (let k = 0; k < 3; k++) {
          const q = [here + k, next + k, here + k + 1, here + k + 1, next + k, next + k + 1];
          idx.push(...(out > 0 ? q : [q[0]!, q[2]!, q[1]!, q[3]!, q[5]!, q[4]!]));
        }
      });
    }
  }
  if (!idx.length) return null;
  return geometryOf({ position: [pos, 3], normal: [nrm, 3], uv: [uv, 2], uv1: [mask, 2] }, idx);
}

export class Streets {
  readonly group = new THREE.Group();
  /** Where a tile's meshes go while it is being loaded piece by piece; null = straight into `group`. */
  into: THREE.Group | null = null;
  triangles = 0;
  private range = { value: 200 };
  private tiles: Tile[] = [];
  private covered: Pick<StreetTileInput, 'id' | 'x0' | 'z0' | 'size' | 'hide'>[] = [];
  private loader = new GLTFLoader();

  private constructor(private base: string, private kit: GroundKit, private marks: THREE.DataArrayTexture) {
    this.group.name = 'streets';
  }

  static async create(base: string, kit: GroundKit): Promise<Streets> {
    return new Streets(base, kit, await loadStack(dataUrl('/textures/streets/marks.webp'), 256, 512, MARKS.length - 1, false));
  }

  /**
   * Street surfaces that belong to a structure (deck of a bridge, floor of an underpass): the same
   * materials as the streets, but never hidden with distance and not tied to the ground's chunks.
   */
  structure(t: Pick<StreetTileInput, 'id' | 'x0' | 'z0' | 'size' | 'photo'>, items: readonly { geometry: THREE.BufferGeometry; kind: string }[]): THREE.Mesh[] {
    if (TRACK_BED) items = dressTracks(items);
    const parts: Record<StreetPart, Piece[]> = { solid: [], edge: [], mark: [] };
    for (const { geometry, kind: name } of items) {
      const { part, kind } = kindOf(name);
      if (kind < 0) {
        console.warn(`streets: no material for "${name}" of a structure, left out`);
        continue;
      }
      const tris: number[] = [];
      for (let k = 0; k < geometry.index!.count; k += 3) tris.push(k);
      parts[part].push({ geometry, kind, tris });
      this.triangles += tris.length;
    }
    const rect = new THREE.Vector3(t.x0, t.z0, 1 / t.size);
    return ORDER.flatMap(([part, order]) =>
      parts[part].length ? [partMesh(part, order, parts[part], makeMaterial(part, t.photo, rect, this.kit, this.marks, ALWAYS), `structure ${part} ${t.id}`)] : []);
  }

  /** `edit`: what bridges change in this tile's streets (dropped triangles, corners lowered with the ground). */
  async loadTile(t: StreetTileInput, extra: { geometry: THREE.BufferGeometry; kind: string }[] = [], edit: BridgeEdit | null = null): Promise<void> {
    const leaveOut = edit?.hideRoads ?? [];
    const dir = `${this.base}/${t.id}`;
    const [roads, marks] = await Promise.all([this.loader.loadAsync(`${dir}/roads.glb`), this.loader.loadAsync(`${dir}/markings.glb`)]);
    const parts: Record<StreetPart, Piece[][]> = { solid: [], edge: [], mark: [] };
    for (const k of Object.keys(parts) as StreetPart[]) for (let i = 0; i < PER * PER; i++) parts[k].push([]);
    const sort = (geometry: THREE.BufferGeometry, name: string): void => {
      const { part, kind } = kindOf(name);
      if (kind < 0) {
        console.warn(`streets: no material for "${name}", left out`);
        return;
      }
      const P = geometry.getAttribute('position');
      const I = geometry.index!;
      const lists = new Map<number, number[]>();
      for (let k = 0; k < I.count; k += 3) {
        const [a, b, c] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
        if (leaveOut.length && touches([P.getX(a), P.getZ(a), P.getX(b), P.getZ(b), P.getX(c), P.getZ(c)], leaveOut)) continue;
        const ch = chunkOf(P, a, b, c, t);
        pushTo(lists, ch, k);
      }
      const rust = kind === BALLAST && t.rails?.length ? rustOf(P, t.rails) : null;
      for (const [ch, tris] of lists) parts[part][ch]!.push({ geometry, kind, tris, rust });
      this.triangles += I.count / 3;
    };
    const laid: { geometry: THREE.BufferGeometry; kind: string }[] = [];
    for (const gltf of [roads, marks]) {
      for (const o of gltf.scene.children as THREE.Mesh[]) {
        await breathe();
        if (edit) settleStreets(o.geometry, edit.settle);
        if (edit?.lower) lowerStreets(o.geometry, edit.lower);
        if (t.openings?.length) cutGeometry(o.geometry, t.openings);
        if (TRACK_BED) laid.push({ geometry: o.geometry, kind: String(o.userData.kind) });
        else sort(o.geometry, String(o.userData.kind));
      }
    }
    if (laid.length) {
      const border = (v: number, from: number): boolean => Math.abs(v - from) < 0.05 || Math.abs(v - from - t.size) < 0.05;
      for (const s of dressTracks(laid, t.rails, (x, z) => border(x, t.x0) || border(z, t.z0))) {
        await breathe();
        sort(s.geometry, s.kind);
      }
    }
    for (const e of extra) sort(e.geometry, e.kind);
    await breathe();

    const rect = new THREE.Vector3(t.x0, t.z0, 1 / t.size);
    const make = (part: StreetPart): THREE.Material => makeMaterial(part, t.photo, rect, this.kit, this.marks, this.range);
    const mats: Record<StreetPart, THREE.Material> = { solid: make('solid'), edge: make('edge'), mark: make('mark') };
    const under = this.splitGround(t);
    const tile: Tile = { id: t.id, chunks: [], plug: null, plugIndex: null };
    for (let i = 0; i < PER * PER; i++) {
      const group = new THREE.Group();
      const x = t.x0 + (i % PER) * CHUNK;
      const z = t.z0 + Math.floor(i / PER) * CHUNK;
      const box = new THREE.Box3(new THREE.Vector3(x, Infinity, z), new THREE.Vector3(x + CHUNK, -Infinity, z + CHUNK));
      for (const [part, order] of ORDER) {
        const pieces = parts[part][i]!;
        if (!pieces.length) continue;
        await breathe();
        const mesh = partMesh(part, order, pieces, mats[part], `street ${part} ${t.id}/${i}`);
        mesh.layers.set(LAYER_DETAIL);
        box.union(mesh.geometry.boundingBox!);
        group.add(mesh);
      }
      group.visible = false;
      (this.into ?? this.group).add(group);
      tile.chunks.push({ box, group, under: under[i]!, shown: false });
    }
    const all = under.reduce((s, u) => s + u.length, 0);
    if (all) {
      const { attributes, boundingBox, boundingSphere } = t.ground.geometry;
      const add = (name: string, index: THREE.BufferAttribute, down: number): THREE.Mesh => {
        const g = new THREE.BufferGeometry(); // same corners as the ground, other triangles
        for (const [k, a] of Object.entries(attributes)) g.setAttribute(k, a);
        g.setIndex(index);
        Object.assign(g, { boundingBox, boundingSphere });
        const mesh = still(new THREE.Mesh(g, t.ground.material), name, 'receive');
        mesh.position.y = -down;
        mesh.updateMatrix();
        (this.into ?? this.group).add(mesh);
        return mesh;
      };
      tile.plugIndex = new THREE.BufferAttribute(new Uint32Array(all), 1).setUsage(THREE.DynamicDrawUsage);
      tile.plug = add('ground below far streets', tile.plugIndex, 0);
      this.fill(tile);
      // hairline cracks between the street's triangles would show the sky: the left-out ground lies
      // a little deeper below them, hidden from everywhere else
      add('ground below streets', new THREE.BufferAttribute(Uint32Array.from(under.flatMap((u) => Array.from(u))), 1), BED_DEPTH);
    }
    this.covered.push({ id: t.id, x0: t.x0, z0: t.z0, size: t.size, hide: t.hide });
    this.tiles.push(tile);
  }

  /** Lets go of a tile's books; whoever set `into` frees its meshes. */
  forget(id: string): void {
    this.tiles = this.tiles.filter((t) => t.id !== id);
    this.covered = this.covered.filter((t) => t.id !== id);
  }

  /** Takes the marked triangles out of the ground's index and returns them per chunk. */
  private splitGround(t: StreetTileInput): Uint32Array[] {
    const index = t.ground.geometry.index!.array;
    const P = t.ground.geometry.getAttribute('position');
    const keep = new Uint32Array(index.length);
    const under: number[][] = Array.from({ length: PER * PER }, () => []);
    let n = 0;
    for (let k = 0; k * 3 < index.length; k++) {
      const [a, b, c] = [index[k * 3]!, index[k * 3 + 1]!, index[k * 3 + 2]!];
      if ((t.hide[k >> 3]! >> (k & 7)) & 1) {
        const ch = chunkOf(P, a, b, c, t);
        under[ch]!.push(a, b, c);
      } else {
        keep.set([a, b, c], n);
        n += 3;
      }
    }
    t.ground.geometry.setIndex(new THREE.BufferAttribute(keep.slice(0, n), 1));
    return under.map((u) => Uint32Array.from(u));
  }

  private fill(tile: Tile): void {
    if (!tile.plug || !tile.plugIndex) return;
    const to = tile.plugIndex.array as Uint32Array;
    let n = 0;
    for (const c of tile.chunks) {
      if (c.shown) continue;
      to.set(c.under, n);
      n += c.under.length;
    }
    tile.plug.geometry.setDrawRange(0, n);
    tile.plug.visible = n > 0;
    tile.plugIndex.clearUpdateRanges();
    tile.plugIndex.addUpdateRange(0, n);
    tile.plugIndex.needsUpdate = true;
  }

  /** True where a street or path covers the whole terrain triangle at a point. */
  covers(x: number, z: number): boolean {
    for (const t of this.covered) {
      const [gx, gz] = [(x - t.x0) / 2, (z - t.z0) / 2];
      const n = t.size / 2;
      if (!(gx >= 0 && gz >= 0 && gx < n && gz < n)) continue;
      const [i, j] = [Math.floor(gx), Math.floor(gz)];
      const k = (j * n + i) * 2 + (gx - i + (gz - j) > 1 ? 1 : 0);
      return ((t.hide[k >> 3]! >> (k & 7)) & 1) === 1;
    }
    return false;
  }

  /** Streets within `range` metres of the eye are drawn; the photo ground beyond. */
  update(eye: THREE.Vector3, range: number): void {
    this.range.value = range;
    for (const tile of this.tiles) {
      let changed = false;
      for (const c of tile.chunks) {
        const shown = c.box.distanceToPoint(eye) < range;
        if (shown === c.shown) continue;
        c.shown = c.group.visible = shown;
        changed = true;
      }
      if (changed) this.fill(tile);
    }
  }
}
