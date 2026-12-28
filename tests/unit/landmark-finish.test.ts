import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setSwitch } from '../../src/core/switches';
import { finishOf, keepDry, recolour } from '../../src/world/landmark-finish';

/** One corner with a byte colour, as the model files store it. */
function corner(rgb: number[], up = 0): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array([...rgb, 90]), 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, up, 1 - up]), 3));
  return g;
}
const rules = finishOf('schloss')!.colours;

describe('landmark finish', () => {
  it('recolours every shade of the plaster and keeps the metres below the eaves', () => {
    for (const rgb of [[194, 99, 92], [107, 54, 51]]) {
      const g = corner(rgb);
      expect(recolour(g, 'corps', 'render', rules)).toBe(1);
      const c = g.getAttribute('color');
      expect(c.getY(0) / c.getX(0)).toBeCloseTo(0.5 / 0.8, 1);
      expect((c.array as Uint8Array)[3]).toBe(90);
    }
  });
  it('leaves the walls of the towers, the ashlar and other parts alone', () => {
    expect(recolour(corner([190, 97, 19]), 'towers', 'render', rules)).toBe(0);
    expect(recolour(corner([152, 144, 125]), 'terrace', 'stone', rules)).toBe(0);
    expect(recolour(corner([36, 35, 34]), 'corps', 'stone', rules)).toBe(0);
  });
  it('darkens a sculpture evenly, also where its highlight was cut off at full white', () => {
    const lit = corner([255, 253, 235]);
    const plain = corner([214, 210, 196]);
    expect(recolour(lit, 'terrace', 'stone', rules) + recolour(plain, 'terrace', 'stone', rules)).toBe(2);
    expect(lit.getAttribute('color').getX(0)).toBeLessThan(0.8);
  });
  it('makes risers lighter than treads', () => {
    const riser = corner([36, 35, 34], 0);
    const tread = corner([59, 57, 54], 1);
    recolour(riser, 'terrace', 'stone', rules);
    recolour(tread, 'terrace', 'stone', rules);
    expect(riser.getAttribute('color').getX(0)).toBeGreaterThan(tread.getAttribute('color').getX(0));
  });
  it('has nothing to correct at other landmarks', () => expect(finishOf('rathaus')).toBeNull());
  it('gives towers, chapel and orangery one calm yellow with palaceTones', () => {
    const yellow = (name: string, part: string, material: string, rgb: number[]): THREE.HSL => {
      setSwitch('palaceTones', true);
      const g = corner(rgb);
      expect(recolour(g, part, material, finishOf(name)!.colours)).toBe(1);
      setSwitch('palaceTones', false);
      const c = g.getAttribute('color');
      return new THREE.Color(c.getX(0), c.getY(0), c.getZ(0)).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    };
    const all = [yellow('schloss', 'towers', 'render', [190, 97, 19]), yellow('schloss', 'towers', 'stone', [138, 70, 14]), yellow('schloss', 'chapel', 'render', [206, 165, 65]), yellow('orangerie', 'orangerie', 'render', [181, 103, 15])];
    for (const { h, s } of all) {
      expect(h * 360).toBeGreaterThan(38);
      expect(h * 360).toBeLessThan(46);
      expect(s).toBeLessThan(0.5);
    }
  });
  it('with palaceTones lifts the steps out of the wall dirt by whole pictures and takes the rain streaks away', () => {
    setSwitch('palaceTones', true);
    const f = finishOf('schloss')!;
    setSwitch('palaceTones', false);
    const riser = corner([36, 35, 34], 0);
    riser.setAttribute('uv', new THREE.BufferAttribute(new Int16Array([0, -3 * 256]), 2));
    recolour(riser, 'terrace', 'stone', f.colours);
    const up = riser.getAttribute('uv').getY(0) / 256;
    expect(up).toBeGreaterThan(1.5);
    expect((up + 3) % 1.5).toBe(0); // the concrete picture is 1.5 m high
    const slate = corner([35, 37, 41]);
    recolour(slate, 'corps', 'slate', f.colours);
    expect(slate.getAttribute('color').getZ(0)).toBeLessThanOrEqual(slate.getAttribute('color').getX(0));
    const wall = corner([194, 99, 92]);
    if (f.dry!.includes('render')) keepDry(wall);
    expect((wall.getAttribute('color').array as Uint8Array)[3]).toBe(255);
  });
});
