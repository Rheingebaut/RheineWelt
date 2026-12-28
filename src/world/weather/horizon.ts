// Where sky and land meet. Both take their colour there from this one formula: the sky over the last degrees above the horizon,
// the land in the haze that closes over it. So there is no edge between them, whatever the weather and the hour.
import { closedOf } from '../../vendor/ruhrside/sky/light';
import { between } from '../../vendor/ruhrside/sums';

/** How red it is low over the horizon while the sun rises or sets, 0 … 1, by the height of the sun in degrees and by how covered the sky is. */
export const redOf = (el: number, covered: number): number => between(-9, -4, el) * (1 - between(5, 11, el)) * (1 - closedOf(covered));

/**
 * GLSL. `toSun` is the cosine between a direction and the sun's on the map, not below 0; `haze` the colour of the haze;
 * `tint` its tint towards the sun. Uniforms: `edgeUniforms` of look.ts.
 */
export const HORIZON = /* glsl */ `
uniform vec3 uEdgeAway, uEdgeSun; uniform float uEdgeRed, uEdgeShare;
vec3 lowRed( float share, float toSun ) { return mix( vec3( 1.0 ), vec3( 1.1, 0.66, 1.05 ), share * ( 0.25 + 0.75 * toSun * toSun ) ); }
vec3 horizonHaze( vec3 haze, vec3 tint, float toSun ) {
  float k = toSun * toSun * toSun;
  return haze * mix( vec3( 1.0 ), mix( vec3( 1.0 ), tint, k ) * mix( uEdgeAway, uEdgeSun, k ), uEdgeShare );
}`;
