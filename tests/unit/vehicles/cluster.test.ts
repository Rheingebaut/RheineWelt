import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ClusterPanel, wells } from '../../../src/player/inside/cluster';
import { CLUSTERS } from '../../../src/vehicles/instruments';
import { angleOf } from '../../../src/vehicles/instruments/draw';
import { live } from '../../../src/vehicles/instruments/live';

const GEAR = { gear: 3, rev: 0.5 };
const gauge = (kmh: number) => ({ kmh, reversing: false, handbrake: true, scaleKmh: 200 });
const axles = (p: ClusterPanel): THREE.Object3D[] => p.group.children.filter((o) => !(o as THREE.Mesh).isMesh);

describe.each(Object.entries(CLUSTERS))('the cabin\'s instruments of %s', (id, c) => {
  it('keep within the panel, with the faces turned to the driver', () => {
    const p = new ClusterPanel(c);
    for (const m of p.group.children) {
      const box = new THREE.Box3().setFromObject(m);
      expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(c.size[0] / 2 + 0.002);
      expect(Math.max(-box.min.y, box.max.y)).toBeLessThan(c.size[1] / 2 + 0.002);
    }
    const face = p.group.children[0] as THREE.Mesh;
    const n = face.geometry.getAttribute('normal');
    for (let i = 0; i < n.count; i++) expect(n.getZ(i)).toBeCloseTo(1, 5);
    // every sunk face is there at its own depth
    const at = face.geometry.getAttribute('position');
    const low = Math.min(...Array.from({ length: at.count }, (_, i) => at.getZ(i)));
    if (wells(c).length) expect(low).toBeLessThan(0);
  });

  it('turn every needle to the value the display on the screen shows', () => {
    const p = new ClusterPanel(c);
    for (let i = 0; i < 90; i++) live.step(id, c, gauge(100), GEAR, 1 / 30);
    p.update(1 / 30);
    expect(axles(p)).toHaveLength(c.dials.length + c.dials.filter((d) => d.minute).length);
    const speed = c.dials.find((d) => d.shows === 'speed');
    if (!speed) return; // two racing cars have none
    const o = axles(p).find((a) => Math.abs(a.position.x - speed.x) < 1e-9 && Math.abs(a.position.y - speed.y) < 1e-9 && Math.abs(a.rotation.z - (angleOf(speed, 100) * Math.PI) / 180) < 0.02);
    expect(o).toBeDefined();
  });

  it('have no surface in front of a needle\'s axle or a running figure', () => {
    const p = new ClusterPanel(c);
    p.group.updateMatrixWorld(true);
    const face = p.group.children[0] as THREE.Mesh;
    const things = [...axles(p), ...p.group.children.filter((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.type === 'PlaneGeometry')];
    for (const o of things) {
      const hit = new THREE.Raycaster(new THREE.Vector3(o.position.x, o.position.y, 1), new THREE.Vector3(0, 0, -1)).intersectObject(face)[0];
      if (hit) expect(hit.point.z).toBeLessThan(o.position.z);
    }
  });

  it('have only sound numbers in every shape', () => {
    for (const o of new ClusterPanel(c).group.children) {
      const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      for (const [name, at] of Object.entries(g?.attributes ?? {})) expect([...(at as THREE.BufferAttribute).array].every(Number.isFinite), name).toBe(true);
    }
  });

  it('light the brake\'s lamp and no lamp of the start any more', () => {
    const p = new ClusterPanel(c);
    for (let i = 0; i < 90; i++) live.step(id, c, gauge(0), GEAR, 1 / 30);
    p.update(1 / 30);
    const signs = c.lamps.filter((l) => live.lit.has(l.sign)).length;
    const shown = p.group.children.filter((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.type === 'PlaneGeometry' && o.visible).length;
    expect(shown).toBe(signs + c.fields.length);
    expect(live.lit.has('oil')).toBe(false);
  });
});
