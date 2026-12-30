import * as THREE from 'three';
import { OutputShader } from 'three/examples/jsm/shaders/OutputShader.js';
import { afterEach, expect, it } from 'vitest';
import { setSwitch } from '../../src/core/switches';
import { DAY_GRADE, addDayGrade } from '../../src/world/day-grade';

const last = (text = OutputShader.fragmentShader): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms: {}, fragmentShader: text });
afterEach(() => setSwitch('dayGrade', false));

it('leaves the last pass as it is without the switch', () => {
  setSwitch('dayGrade', false);
  const m = last();
  expect(addDayGrade(m)).toBeNull();
  expect(m.fragmentShader).toBe(OutputShader.fragmentShader);
});

it('colours the day and leaves dusk and night alone, also after a glow before the tone mapping', () => {
  setSwitch('dayGrade', true);
  for (const m of [last(), last(OutputShader.fragmentShader.replace('// tone mapping', 'gl_FragColor.rgb += glow;'))]) {
    const at = addDayGrade(m)!;
    // after the tone mapping, before the colour space
    expect(m.fragmentShader.indexOf('dayGrade > 0.0')).toBeGreaterThan(m.fragmentShader.indexOf('ACESFilmicToneMapping'));
    expect(m.fragmentShader.indexOf('dayGrade > 0.0')).toBeLessThan(m.fragmentShader.indexOf('sRGBTransferOETF'));
    at(0, 0);
    expect(m.uniforms.dayGrade!.value).toBe(DAY_GRADE);
    for (const [dusk, night] of [[1, 0], [0, 1], [0.3, 0.7]] as const) {
      at(dusk, night);
      expect(m.uniforms.dayGrade!.value).toBeCloseTo(0, 6);
    }
  }
});
