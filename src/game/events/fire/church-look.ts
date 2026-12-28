// How the church looks: one material for stone, glass, copper and timber, one for the roof that burns away.
// Both read the same shared values: the heat and the damage of the ten roof sectors. No texture; the stone is drawn by its courses.
import * as THREE from 'three';
import { BAY_AT, SECTORS } from './place';

export interface FireValues {
  /** 0 … 1 how hard each sector burns, [west, east] by bays. */
  heat: { value: Float32Array };
  /** 0 = whole, 1 = the skin is gone. */
  gone: { value: Float32Array };
  /** 0 … 1 how wet each sector is: it shines. */
  wet: { value: Float32Array };
  time: { value: number };
  /** Night exposure makes things brighter; what glows is weaker by this. */
  shown: { value: number };
  /** Lamps behind the windows and at the clock, 0 … 1. */
  dark: { value: number };
}
export const fireValues = (): FireValues => ({
  heat: { value: new Float32Array(SECTORS) }, gone: { value: new Float32Array(SECTORS) }, wet: { value: new Float32Array(SECTORS) }, time: { value: 0 }, shown: { value: 1 }, dark: { value: 0 },
});

/** GLSL: value of the ten sectors at a place of the church, soft from one to the next. */
export const SECTOR_AT = /* glsl */ `
float sectorAt( float list[${SECTORS}], vec3 p ) {
  float at = 0.0, all = 0.0, east = smoothstep( -1.6, 1.6, p.x );
  float from[5]; from[0] = ${BAY_AT[0]}; from[1] = ${BAY_AT[1]}; from[2] = ${BAY_AT[2]}.0; from[3] = ${BAY_AT[3]}; from[4] = ${BAY_AT[4]};
  float to[5]; to[0] = ${BAY_AT[1]}; to[1] = ${BAY_AT[2]}.0; to[2] = ${BAY_AT[3]}; to[3] = ${BAY_AT[4]}; to[4] = ${BAY_AT[5]}.0;
  for ( int i = 0; i < 5; i ++ ) {
    float w = smoothstep( from[i] - 1.5, from[i] + 1.5, p.z ) * ( 1.0 - smoothstep( to[i] - 1.5, to[i] + 1.5, p.z ) ) + 0.0001;
    at += w * mix( list[i * 2], list[i * 2 + 1], east ); all += w;
  }
  return at / all;
}`;

const NOISE = /* glsl */ `
float cfH( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float cfN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( cfH( i ), cfH( i + vec2( 1, 0 ) ), f.x ), mix( cfH( i + vec2( 0, 1 ) ), cfH( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float cfF( vec2 p ) { return cfN( p ) * 0.55 + cfN( p * 2.1 + 7.3 ) * 0.3 + cfN( p * 4.7 + 1.9 ) * 0.15; }`;

const PARS = /* glsl */ `
varying vec3 vPart; varying vec2 vWall; varying vec3 vHere;
uniform float cfHeat[${SECTORS}]; uniform float cfGone[${SECTORS}]; uniform float cfWet[${SECTORS}]; uniform float cfTime; uniform float cfShown; uniform float cfDark;
${NOISE}
${SECTOR_AT}
// stones in courses: x tone of the stone, y joint
vec2 cfStone( vec2 q, vec2 size, float soft ) {
  float row = floor( q.y / size.y );
  vec2 s = vec2( q.x / size.x + 0.5 * mod( row, 2.0 ) + 0.13 * cfH( vec2( row, 3.0 ) ), q.y / size.y );
  vec2 f = fract( s ), e = min( f, 1.0 - f ) * size;
  float far = clamp( 1.0 - soft * 9.0, 0.0, 1.0 );
  return vec2( mix( 0.5, cfH( floor( s ) ), far ), ( 1.0 - smoothstep( 0.006, 0.022 + soft, min( e.x, e.y ) ) ) * far );
}
// > 0 inside a pointed arch of half width 1 and height h (in half widths)
float cfArch( vec2 q, float h ) {
  float spring = h - 1.55;
  if ( q.y < spring ) return min( 1.0 - abs( q.x ), q.y );
  return 1.95 - length( vec2( abs( q.x ) + 0.95, q.y - spring ) );
}`;

const VERTEX = 'attribute vec3 aPart; varying vec3 vPart; varying vec2 vWall; varying vec3 vHere;\n#include <common>';
const VERTEX_AT = '#include <begin_vertex>\nvPart = aPart; vWall = uv; vHere = position;';

const WALL_COLOUR = /* glsl */ `
#include <color_fragment>
float cfRough = 0.94; vec3 cfGlow = vec3( 0.0 );
{
  int kind = int( vPart.x + 0.5 );
  vec2 q = vWall; float soft = fwidth( q.x ) + fwidth( q.y );
  float dirt = cfF( vHere.xz * 0.23 + vHere.y * vec2( 0.11, 0.31 ) );
  float burn = sectorAt( cfHeat, vHere ), gone = sectorAt( cfGone, vHere );
  float flick = 0.8 + 0.2 * sin( cfTime * 7.0 + vHere.z ) * sin( cfTime * 11.3 + vHere.x );
  vec3 tuff = vec3( 0.40, 0.345, 0.265 ), red = vec3( 0.30, 0.135, 0.09 );
  vec3 c = tuff;
  if ( kind == 0 ) {
    vec2 s = cfStone( q, vec2( 0.62, 0.31 ), soft );
    c = tuff * ( 0.74 + 0.42 * s.x ) * ( 0.72 + 0.5 * dirt );
    c = mix( c, c * vec3( 1.06, 0.9, 0.72 ), step( 0.8, s.x ) );
    c = mix( c, tuff * 0.5, s.y * 0.7 );
    c *= 1.0 - 0.6 * gone * smoothstep( 9.0, 17.8, vHere.y ) * step( vHere.y, 18.5 ) * cfF( vec2( q.x * 0.8, q.y * 0.2 ) ) * step( -23.6, vHere.z );
  } else if ( kind == 1 ) {
    vec2 s = cfStone( q, vec2( 0.8, 0.4 ), soft );
    c = mix( red * ( 0.75 + 0.45 * s.x ) * ( 0.7 + 0.5 * dirt ), red * 0.5, s.y * 0.6 );
  } else if ( kind == 2 || kind == 11 ) {
    float w = vPart.y * 0.5, h = vPart.z / w;
    vec2 p = vec2( q.x, q.y / w );
    float edge = cfArch( p, h ) * w;
    float frame = 0.2 + 0.03 * w;
    if ( edge < 0.0 ) discard;
    if ( edge < frame ) { c = red * ( 0.85 + 0.3 * cfH( floor( vec2( p.x * 0.0 + step( 0.0, q.x ), q.y / 0.38 ) ) ) ) * ( 0.55 + 0.45 * smoothstep( frame, 0.0, edge ) ); }
    else if ( kind == 11 ) {
      float slat = fract( q.y / 0.62 );
      c = mix( vec3( 0.10, 0.095, 0.085 ), vec3( 0.012 ), smoothstep( 0.45, 0.62, slat ) ) * ( 0.7 + 0.5 * slat );
      if ( w > 0.9 && abs( q.x ) * w < 0.13 ) c = red * 0.9;
    } else {
      // two or three lights below, a rose in the head
      float n = w > 1.8 ? 4.0 : w > 1.2 ? 3.0 : 2.0;
      float top = ( h - 2.05 ) * w;
      float bar = abs( fract( ( q.x * 0.5 + 0.5 ) * n + 0.5 ) - 0.5 ) * 2.0 * w / n;
      float rose = abs( length( vec2( q.x * w, q.y - top - 0.72 * w ) ) - 0.42 * w );
      float stone = q.y < top ? bar : min( rose, abs( q.y - top ) );
      float lead = min( abs( fract( q.x * w / 0.34 ) - 0.5 ) * 0.34, abs( fract( q.y / 0.52 ) - 0.5 ) * 0.52 );
      float pane = cfH( floor( vec2( q.x * w / 0.34, q.y / 0.52 ) ) );
      cfRough = 0.22;
      c = mix( vec3( 0.022, 0.026, 0.034 ), vec3( 0.05, 0.03, 0.03 ), pane ) ;
      vec3 tint = pane < 0.3 ? vec3( 1.0, 0.34, 0.07 ) : pane < 0.55 ? vec3( 1.0, 0.16, 0.05 ) : pane < 0.8 ? vec3( 1.0, 0.55, 0.16 ) : vec3( 0.35, 0.2, 0.4 );
      cfGlow = tint * burn * ( 0.25 + 1.15 * cfN( vec2( q.x * 1.4 + vHere.z, q.y * 0.35 - cfTime * 1.3 ) ) ) * ( 0.35 + 0.65 * smoothstep( 0.0, h * w, q.y ) ) * smoothstep( 0.012, 0.03, lead ) * step( -23.6, vHere.z );
      if ( stone < 0.085 + 0.02 * w ) { c = red * 1.15; cfGlow = vec3( 0.0 ); cfRough = 0.94; }
    }
  } else if ( kind == 3 ) {
    vec2 s = cfStone( q, vec2( 0.3, 0.2 ), soft );
    c = vec3( 0.055, 0.06, 0.07 ) * ( 0.7 + 0.6 * s.x ) * ( 1.0 - 0.5 * s.y ); cfRough = 0.62;
  } else if ( kind == 4 ) {
    float seam = 1.0 - smoothstep( 0.02, 0.05 + soft, abs( fract( q.x / 0.62 ) - 0.5 ) * 0.62 );
    c = mix( vec3( 0.13, 0.27, 0.215 ), vec3( 0.19, 0.36, 0.29 ), cfF( vec2( q.x * 0.9, q.y * 0.14 ) ) ) * ( 0.8 + 0.3 * dirt ) * ( 1.0 - 0.3 * seam ); cfRough = 0.7;
  } else if ( kind == 5 ) {
    vec2 g = vec2( fract( q.x / 0.62 ) - 0.5, ( fract( q.y ) - 0.5 ) * 1.1 );
    if ( length( vec2( g.x * 0.62, g.y ) ) < 0.2 && soft < 0.3 ) discard;
    c = red * ( 0.8 + 0.35 * dirt );
  } else if ( kind == 6 ) c = vec3( 0.07, 0.04, 0.025 ) * ( 0.7 + 0.5 * step( 0.12, fract( q.x * 6.0 ) ) );
  else if ( kind == 8 ) {
    c = vec3( 0.03, 0.022, 0.018 );
    float ember = smoothstep( 0.45, 0.8, cfF( vHere.zy * 1.7 + vHere.x + vec2( 0.0, cfTime * 0.35 ) ) );
    cfGlow = mix( vec3( 1.0, 0.13, 0.015 ), vec3( 1.0, 0.5, 0.12 ), ember ) * ( 0.15 + 1.3 * ember ) * burn * flick;
  } else if ( kind == 9 ) {
    float ember = smoothstep( 0.5, 0.85, cfF( vHere.xz * 0.9 + cfTime * 0.05 ) );
    c = vec3( 0.045, 0.04, 0.036 );
    cfGlow = ( vec3( 1.0, 0.22, 0.03 ) * 0.3 + vec3( 1.0, 0.4, 0.08 ) * 1.4 * ember ) * burn;
  } else if ( kind == 10 ) {
    vec2 p = vec2( q.x, q.y / ( vPart.z * 0.5 ) - 1.0 ); float r = length( p );
    if ( r > 1.0 ) discard;
    float gold = step( 0.9, r ) + step( 0.7, r ) * step( r, 0.86 ) * step( abs( fract( atan( p.y, p.x ) * 1.90986 + 0.5 ) - 0.5 ), 0.09 );
    // a quarter to eleven
    vec2 a = vec2( -0.97, 0.05 ), b = vec2( -0.38, 0.92 );
    gold += step( abs( dot( p, vec2( a.y, -a.x ) ) ), 0.035 ) * step( 0.0, dot( p, a ) ) * step( r, 0.72 ) + step( abs( dot( p, vec2( b.y, -b.x ) ) ), 0.05 ) * step( 0.0, dot( p, b ) ) * step( r, 0.48 );
    c = mix( vec3( 0.015, 0.022, 0.04 ), vec3( 0.5, 0.33, 0.09 ), min( gold, 1.0 ) ); cfRough = 0.5;
  }
  // the water of the jets comes down below the eaves
  if ( kind < 2 ) {
    float run = min( 1.0, sectorAt( cfWet, vHere ) * 2.5 ) * smoothstep( 0.4, 0.62, cfF( vec2( q.x * 1.6, q.y * 0.12 + cfTime * 0.2 ) ) + 0.012 * vHere.y ) * step( -23.6, vHere.z ) * step( vHere.y, 18.6 );
    c *= 1.0 - 0.5 * run; cfRough = mix( cfRough, 0.16, run );
  }
  diffuseColor.rgb = c;
}`;

const ROOF_COLOUR = /* glsl */ `
#include <color_fragment>
float cfRough = 0.6; vec3 cfGlow = vec3( 0.0 );
{
  vec2 q = vWall; float soft = fwidth( q.x ) + fwidth( q.y );
  float burn = sectorAt( cfHeat, vHere ), gone = sectorAt( cfGone, vHere );
  // it opens along the ridge first and eats its way down to the eaves
  float up = clamp( ( vHere.y - 17.8 ) / 12.2, 0.0, 1.0 );
  float hold = cfF( vHere.xz * 0.34 + vHere.y * 0.21 ) * 0.62 + ( 1.0 - up ) * 0.42 + 0.03;
  float edge = hold - gone * 1.08;
  if ( edge < 0.0 && gone > 0.004 ) discard;
  vec2 s = cfStone( q, vec2( 0.3, 0.22 ), soft );
  vec3 c = vec3( 0.017, 0.019, 0.023 ) * ( 0.68 + 0.6 * s.x ) * ( 1.0 - 0.45 * s.y ) * ( 0.8 + 0.4 * cfF( vHere.zy * 0.2 ) );
  float scorch = smoothstep( 0.3, 0.0, edge ) * step( 0.004, gone );
  c = mix( c, vec3( 0.012 ), scorch * 0.9 );
  float rim = smoothstep( 0.07, 0.0, edge ) * step( 0.004, gone );
  float crack = smoothstep( 0.52, 0.78, cfF( vHere.xz * 0.9 + vHere.y * 0.7 + 3.0 ) + burn * 0.12 );
  cfGlow = ( vec3( 1.0, 0.27, 0.035 ) * 2.0 * rim * rim + vec3( 1.0, 0.16, 0.012 ) * 0.75 * crack * scorch ) * burn * ( 0.75 + 0.25 * sin( cfTime * 5.0 + vHere.z * 2.0 ) );
  // wet slates are darker and mirror what burns; the water runs down in streaks
  float wet = min( 1.0, sectorAt( cfWet, vHere ) * 2.5 ) * smoothstep( 0.25, 0.6, cfF( vec2( q.x * 0.9, q.y * 0.18 - cfTime * 0.25 ) ) + 0.15 );
  c *= 1.0 - 0.35 * wet; cfRough = mix( cfRough, 0.13, wet );
  cfGlow += vec3( 1.0, 0.42, 0.13 ) * 0.10 * wet * ( 1.0 - scorch ) * ( 0.5 + 0.5 * s.x ) * up;
  if ( ! gl_FrontFacing ) { c = vec3( 0.03, 0.022, 0.018 ); cfGlow += vec3( 1.0, 0.22, 0.03 ) * burn * ( 0.2 + 0.6 * cfF( vHere.zy * 0.7 - vec2( 0.0, cfTime ) ) ); }
  diffuseColor.rgb = c;
}`;

function material(values: FireValues, colour: string, side: THREE.Side, name: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side });
  m.name = name;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cfHeat: values.heat, cfGone: values.gone, cfWet: values.wet, cfTime: values.time, cfShown: values.shown, cfDark: values.dark });
    s.vertexShader = s.vertexShader.replace('#include <common>', VERTEX).replace('#include <begin_vertex>', VERTEX_AT);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', colour)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cfRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cfGlow * cfShown;');
  };
  m.customProgramCacheKey = () => name;
  return m;
}

export const wallMaterial = (v: FireValues): THREE.MeshStandardMaterial => material(v, WALL_COLOUR, THREE.FrontSide, 'church walls');
export const roofMaterial = (v: FireValues): THREE.MeshStandardMaterial => material(v, ROOF_COLOUR, THREE.DoubleSide, 'church roof');
