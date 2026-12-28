// Rain on vehicles: drops on paint and glass, water that runs down the flanks (switch `rainDrops`). The materials of the
// vehicles (src/vehicles/paint.ts) say where in their shader it belongs, the weather (shading.ts) puts it there, since only
// that knows how wet it is and what stands under a roof.
import { ON_SKIN } from '../../vendor/ruhrside/rain/beads';

/** Places in a vehicle's shader; it brings `vCar` and `vCarN`, place and normal in its own frame, metres. */
export const WET_PAINT = '// drops on paint';
export const WET_GLASS = '// drops on glass';
export const WET_GLASS_LIGHT = '// light in the drops on glass';

/** Of the picture's colours: how a slope of the skin (in the vehicle's frame) turns a normal of the view. */
const TILTED = /* glsl */ `
vec3 wxTilted( vec3 n, vec3 slope, vec3 gx, vec3 gy, vec3 hx, vec3 hy ) {
  vec3 r1 = cross( hy, n ), r2 = cross( n, hx );
  float det = dot( hx, r1 );
  return normalize( abs( det ) * n + sign( det ) * ( dot( slope, gx ) * r1 + dot( slope, gy ) * r2 ) );
}`;

const PAINT = /* glsl */ `
  {
    vec3 gx = dFdx( vCar ), gy = dFdy( vCar ), hx = dFdx( - vViewPosition ), hy = dFdy( - vViewPosition );
    float across = sqrt( max( length( gx ) * length( gy ), 1e-9 ) );
    if ( wxWet > 0.01 && gl_FrontFacing && across < 0.02 ) {
      vec3 sn = normalize( vCarN ), an = abs( sn ), t = vec3( 0.0 );
      bool flank = an.x > an.z;
      vec2 m = flank ? vCar.zy : vec2( vCar.x + 7.0, vCar.y ), mx = flank ? gx.zy : gx.xy, my = flank ? gy.zy : gy.xy;
      float wall = 1.0 - smoothstep( 0.45, 0.75, an.y ), px = max( length( gx ), length( gy ) ), tilt = 0.0, film = 0.0, lane = 0.0, cover = 0.0, lost = 0.0;
      // where it stands in drops, and where it has run together into a skin
      vec4 broad = textureGrad( wxNoise, ( flank ? vCar.zy : vCar.xz ) * 0.9, ( flank ? gx.zy : gx.xz ) * 0.9, ( flank ? gy.zy : gy.xz ) * 0.9 );
      float share = wxWet * smoothstep( -0.5, 0.0, sn.y ) * mix( 1.0, 0.85, wall ) * ( 1.0 - 0.6 * smoothstep( 0.55, 0.75, broad.r ) );
      if ( wall > 0.05 && wxAir.x > 0.02 ) soakRuns( m, max( length( vec2( mx.x, my.x ) ), 1e-5 ), 0.62 * min( 1.0, wxAir.x * 1.6 ) * wxWet * smoothstep( 0.3, 0.45, vCar.y ), tilt, film, lane );
      film *= wall; lane *= wall;
      for ( int i = 0; i < 5; i ++ ) {
        float s = i == 0 ? 0.0049 : i == 1 ? 0.0077 : i == 2 ? 0.0108 : i == 3 ? 0.0145 : 0.037, w = 1.0 - smoothstep( 0.12 * s, 0.4 * s, across ), have = share * ( i == 4 ? 0.36 : i == 3 ? 0.7 : 1.0 );
        lost += ( 1.0 - w ) * have * ( i == 4 ? 0.1 : 0.19 ) * ( 1.0 - lane );
        if ( w <= 0.0 ) continue;
        vec4 b = soakBead( vCar + float( i ) * 3.1, sn, s, have, across, 1.0 - 0.72 * lane );
        b.w *= w;
        if ( b.w > cover * 0.6 ) { t = mix( t, b.xyz, b.w ); cover = max( cover, b.w ); }
      }
      cover *= 1.0 - film;
      lost = min( lost, 0.85 ) * ( 1.0 - film ) * ( 1.0 - smoothstep( 0.006, 0.02, across ) );
      // a drop is a lens: it gathers the light of the sky at the edge away from it and is dark towards it
      vec3 toSky = vec3( 0.0, 1.0, 0.0 ) - sn * sn.y;
      float lens = - dot( t, toSky / max( length( toSky ), 0.25 ) ) * length( t );
      diffuseColor.rgb *= ( 1.0 + cover * ( 0.8 * lens - 0.15 ) ) * ( 1.0 + film * ( 0.45 * abs( tilt ) - 0.32 ) ) * ( 1.0 - 0.1 * lost );
      #ifdef USE_FOG
      totalEmissiveRadiance += fogColor * ( cover * 0.1 * smoothstep( 0.45, 0.85, - lens ) * ( 0.4 + 0.6 * wall ) );
      #endif
      vec3 slope = t * mix( 0.95, 0.75, wall ) * cover + ( flank ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 ) ) * tilt * film * 0.7;
      #ifdef USE_CLEARCOAT
      clearcoatNormal = wxTilted( clearcoatNormal, slope, gx, gy, hx, hy );
      #else
      normal = wxTilted( normal, slope, gx, gy, hx, hy );
      #endif
    }
  }`;

/** From within, only on what stands upright beside one: the windscreen has drops of its own (lens.ts). */
const GLASS = /* glsl */ `
  float wxDrop = 0.0, wxLensing = 0.0;
  {
    vec3 gx = dFdx( vCar ), gy = dFdy( vCar ), hx = dFdx( - vViewPosition ), hy = dFdy( - vViewPosition ), sn = normalize( vCarN );
    float across = sqrt( max( length( gx ) * length( gy ), 1e-9 ) );
    bool flank = abs( sn.x ) > abs( sn.z );
    if ( wxWet > 0.01 && across < 0.012 && ( gl_FrontFacing || abs( sn.x ) > 0.6 ) ) {
      vec3 t = vec3( 0.0 );
      vec2 m = flank ? vCar.zy : vec2( vCar.x + 7.0, vCar.y ), mx = flank ? gx.zy : gx.xy, my = flank ? gy.zy : gy.xy;
      float tilt = 0.0, film = 0.0, lane = 0.0, lost = 0.0;
      if ( wxAir.x > 0.02 ) soakRuns( m, max( length( vec2( mx.x, my.x ) ), 1e-5 ), 0.6 * min( 1.0, wxAir.x * 1.6 ) * wxWet, tilt, film, lane );
      for ( int i = 0; i < 3; i ++ ) {
        float s = i == 0 ? 0.0066 : i == 1 ? 0.0135 : 0.029, w = 1.0 - smoothstep( 0.12 * s, 0.4 * s, across ), have = wxWet * ( i == 2 ? 0.34 : i == 1 ? 0.62 : 0.8 );
        lost += ( 1.0 - w ) * have * 0.3 * ( 1.0 - lane );
        if ( w <= 0.0 ) continue;
        vec4 b = soakBead( vCar + float( i ) * 5.3, sn, s, have, across, 1.0 - 0.75 * lane );
        b.w *= w;
        if ( b.w > wxDrop * 0.6 ) { t = mix( t, b.xyz, b.w ); wxDrop = max( wxDrop, b.w ); }
      }
      wxDrop *= 1.0 - film;
      wxLensing = mix( - dot( t, vec3( 0.0, 1.0, 0.0 ) - sn * sn.y ) * length( t ), 0.5 * tilt * tilt, film );
      normal = wxTilted( normal, t * 0.85 * wxDrop + ( flank ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 ) ) * tilt * film * 0.7, gx, gy, hx, hy );
      wxDrop = max( max( wxDrop, film ), 0.45 * lost * ( 1.0 - smoothstep( 0.005, 0.012, across ) ) );
    }
  }`;

const GLASS_LIGHT = /* glsl */ `
  #ifdef USE_FOG
  if ( wxDrop > 0.0 ) {
    float o = wxDrop * 0.55, a = diffuseColor.a + o * ( 1.0 - diffuseColor.a );
    vec3 water = fogColor * ( 0.05 + 0.95 * smoothstep( 0.15, 0.95, wxLensing ) );
    outgoingLight = ( outgoingLight * diffuseColor.a + water * o ) / max( a + 0.3 * o, 0.01 );
    diffuseColor.a = a;
  }
  #endif`;

/** Puts the drops into a vehicle's shader; one without such places stays as it is. */
export function dropsShader(fragment: string): string {
  if (!fragment.includes(WET_PAINT) && !fragment.includes(WET_GLASS)) return fragment;
  return fragment
    .replace('void main() {', () => `${ON_SKIN}${TILTED}\nvoid main() {`)
    .replace(WET_PAINT, () => PAINT)
    .replace(WET_GLASS, () => GLASS)
    .replace(WET_GLASS_LIGHT, () => GLASS_LIGHT);
}
