// Fuller colours and contrast by day (switch `dayGrade`): a few lines in the last pass that look.ts draws anyway, after the tone mapping.
// They fade out with the daylight; dusk and night stay as they are. Only one number changes while playing.
import type * as THREE from 'three';
import { isOn } from '../core/switches';

/** Share of the full effect at noon. */
export const DAY_GRADE = 0.5;

const GRADE = /* glsl */ `
if ( dayGrade > 0.0 ) {
  vec3 c = clamp( gl_FragColor.rgb, 0.0, 1.0 );
  float l = max( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 );
  // darker below the middle, brighter above it (grass, walls, road); the darks stay and highlights keep their drawing
  const float MIDDLE = 0.045;
  float to = 1.55 * MIDDLE * pow( l / MIDDLE, l < MIDDLE ? 1.5 : 1.1 );
  to = mix( to, min( to, 1.0 - ( 1.0 - l ) * 0.8 ), smoothstep( 0.06, 0.32, l ) );
  float most = max( c.r, max( c.g, c.b ) ), full = ( most - min( c.r, min( c.g, c.b ) ) ) / max( most, 1e-4 );
  // pale colours get fuller, full ones hardly (brick, doors); a blue sky and grass least of all, grass a touch olive, so that nothing turns neon
  float green = smoothstep( 0.02, 0.2, ( c.g - max( c.r, c.b ) ) / max( most, 1e-4 ) );
  float sky = smoothstep( 0.1, 0.5, ( c.b - c.r ) / max( most, 1e-4 ) );
  vec3 noon = max( mix( vec3( to ), c * to / l, 1.0 + mix( 0.8, 0.28, max( green, sky ) ) * ( 1.0 - full * full ) ), 0.0 ) * mix( vec3( 1.0 ), vec3( 1.07, 0.98, 0.9 ), green );
  // warm where the sun lies, cool in the shade; corners a little darker
  noon *= mix( vec3( 0.93, 0.99, 1.1 ), vec3( 1.06, 1.01, 0.92 ), smoothstep( 0.03, 0.42, l ) );
  noon *= 1.0 - 0.35 * smoothstep( 0.15, 0.55, dot( vUv - 0.5, vUv - 0.5 ) );
  gl_FragColor.rgb = clamp( mix( c, noon, dayGrade ), 0.0, 1.0 );
}
// color space`;

/** Adds the lines to the last pass and gives what tells them the hour; null and the pass untouched where the switch is off. */
export function addDayGrade(m: THREE.ShaderMaterial): ((dusk: number, night: number) => void) | null {
  if (!isOn('dayGrade')) return null;
  const share = { value: 0 };
  m.fragmentShader = m.fragmentShader.replace('void main() {', 'uniform float dayGrade;\nvoid main() {').replace('// color space', GRADE);
  if (!m.fragmentShader.includes('dayGrade > 0.0')) console.warn('look: the last pass has changed, no fuller colours by day');
  m.uniforms.dayGrade = share;
  return (dusk, night) => void (share.value = DAY_GRADE * Math.max(0, 1 - dusk - night));
}
