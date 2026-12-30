// Floodlight on a landmark comes from its lamps (switch `floodlightFromBelow`): the region says where they stand
// (content/landmarks/floodlights.json), the landmark's own glass material works out per pixel what arrives. No light of the
// scene and no shader program of its own: a landmark without lamps has the same shader with a count of 0.
import * as THREE from 'three';
import data from '@region/content/landmarks/floodlights.json';
import { isOn } from '../core/switches';

interface Ring {
  ring: [number, number];
  radius: number;
  y: number;
  /** Degrees, 0 = east, 90 = south. */
  at: number[];
  power: number;
  /** Set into the ground, which they light as well. */
  paving?: boolean;
}
export interface Floodlights {
  lamps: Ring[];
  /** Upper edge and overhang of what sticks out of the wall. */
  ledges: [number, number][];
  top: number;
  spill: number;
  tint: [number, number, number];
}

/** Sizes of the shader's lists. */
export const MOST = { lamps: 16, ledges: 6 } as const;

const all = data as unknown as Record<string, Floodlights | string>;
export function floodlightsOf(name: string): Floodlights | null {
  const f = all[name];
  return f && typeof f !== 'string' && isOn('floodlightFromBelow') ? f : null;
}

/** x, y, z, power of every lamp. */
export function lampsOf(f: Floodlights, only: (r: Ring) => boolean = () => true): THREE.Vector4[] {
  return f.lamps.filter(only).flatMap((r) => r.at.map((d) => {
    const t = THREE.MathUtils.degToRad(d);
    return new THREE.Vector4(r.ring[0] + r.radius * Math.cos(t), r.y, r.ring[1] + r.radius * Math.sin(t), r.power);
  }));
}

/** Lamps in the paving of any landmark, for whoever draws the ground there. */
export function pavingLamps(): { x: number; y: number; z: number }[] {
  return Object.keys(all).flatMap((name) => {
    const f = floodlightsOf(name);
    return f ? lampsOf(f, (r) => r.paving === true).map(({ x, y, z }) => ({ x, y, z })) : [];
  });
}

export function floodUniforms(name: string): Record<string, THREE.IUniform> {
  const f = floodlightsOf(name);
  const lamps = f ? lampsOf(f) : [];
  return {
    uFlood: { value: Array.from({ length: MOST.lamps }, (_, i) => lamps[i] ?? new THREE.Vector4()) },
    uFloodLedge: { value: Array.from({ length: MOST.ledges }, (_, i) => new THREE.Vector2(...(f?.ledges[i] ?? [1e6, 0]))) },
    uFloodNow: { value: new THREE.Vector3(lamps.length, f?.top ?? 0, f?.spill ?? 0) },
    uFloodTint: { value: new THREE.Color(...(f?.tint ?? [1, 1, 1])) },
  };
}

/** `floodAt(place, normal)`, both in the world: share of the lamps' light that reaches this spot of the wall. */
export const FLOOD_PARS = `
uniform vec4 uFlood[${MOST.lamps}]; uniform vec2 uFloodLedge[${MOST.ledges}]; uniform vec3 uFloodNow, uFloodTint;
float floodAt(vec3 at, vec3 n) {
  float sum = uFloodNow.z;
  for (int i = 0; i < ${MOST.lamps}; i++) {
    if (float(i) >= uFloodNow.x) break;
    vec3 to = uFlood[i].xyz - at;
    float face = dot(to, n);
    if (face <= 0.) continue; // the lamp stands behind this wall
    float off = length(to), up = -to.y / off;
    // it is aimed up along the wall: little sideways, nothing below itself
    float beam = smoothstep(-.25, .1, up) * (.5 + .5 * up * up);
    float open = 1.;
    for (int k = 0; k < ${MOST.ledges}; k++) {
      float over = at.y - uFloodLedge[k].x, below = uFloodLedge[k].x - uFlood[i].y;
      // how far from the wall the ray passes the ledge: closer than its edge = shade
      if (over > 0. && below > 0.) open *= smoothstep(.75, 1.25, face * over / ((over + below) * uFloodLedge[k].y));
    }
    sum += uFlood[i].w * open * beam * face / (off * pow(max(off, .7), 1.5)); // distance to the power of 1.5, not 2: the narrow beam makes up for some of it
  }
  return sum;
}`;
