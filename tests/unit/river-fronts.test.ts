import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { layer } from '../../src/world/riverside/look';
import type { Houses } from '../../src/world/houses';
import { dressRow, rows } from '../../src/world/riverside/fronts';
import { SECTIONS, SIGNS, type Wall } from '../../src/world/riverside/fronts/plan';

/** Windows, a door and a gutter on each wall, as the detailed houses hold them. */
function houses(walls: readonly Wall[], parts = ['win2t', 'door4', 'gutter']): Houses {
  const box = new THREE.Box3(new THREE.Vector3(-1e5, 0, -1e5), new THREE.Vector3(1e5, 100, 1e5));
  const children = parts.map((name) => {
    const at: [Wall, number, number, number, number][] = [];
    for (const w of walls) {
      const [y, h] = [Math.max(...w.data.ground), w.data.top];
      if (name === 'gutter') at.push([w, w.long / 2, h, w.long, 0.01]);
      else if (name === 'door4') w.long > 6 && at.push([w, w.long - 1.2, y + 0.3, 1.4, 2.8]);
      else for (let q = y + 1.1; q + 2.4 < h; q += 3.4) for (let s = 1.1; s < w.long - (q < y + 2 ? 2.8 : 0.8); s += 2.2) at.push([w, s, q, 1.1, 2]);
    }
    const g = new THREE.BufferGeometry();
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), at.length);
    m.name = name;
    const size = new Float32Array(at.length * 4);
    at.forEach(([w, s, q, wide, high], i) => {
      const [x, , z] = w.at(s, q, 0.01);
      m.setMatrixAt(i, new THREE.Matrix4().makeRotationY(Math.atan2(w.n[0], w.n[1])).setPosition(x, q, z));
      size.set([wide, high, 0, 0], i * 4);
    });
    g.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 4));
    return m;
  });
  return { chunks: [{ box, near: { children } }] } as unknown as Houses;
}

describe('the house fronts at the river', () => {
  const all = rows();

  it('are sound walls that look at the river, each once', () => {
    const seen = new Set<string>();
    for (const w of Object.values(SECTIONS).flat()) {
      const id = `${w.house} ${w.a}`;
      expect(seen.has(id), id).toBe(false);
      seen.add(id);
      expect(Math.hypot(w.b[0]! - w.a[0]!, w.b[1]! - w.a[1]!)).toBeGreaterThan(w.style === 'chapel' ? 0.55 : 2);
      expect(w.top - Math.max(...w.ground)).toBeGreaterThan(4.5);
      // never down into the road tunnel: the street falls by a storey at most along a house
      const same = Object.values(SECTIONS).flat().filter((o) => o.house === w.house).flatMap((o) => o.ground);
      expect(Math.min(...w.ground), id).toBeGreaterThan(Math.max(...same) - 3.6);
      if (w.sign !== undefined) expect(SIGNS[w.sign]).toBeDefined();
    }
    expect(all.flatMap((r) => r.walls)).toHaveLength(seen.size);
  });

  it('get their dressing in sound numbers, before the wall and not in the street, and little enough of it', () => {
    let sum = 0;
    for (const r of all) {
      const halos: number[] = [];
      const m = dressRow(r, houses(r.walls), (v) => v, halos);
      const p = m.geometry().getAttribute('position');
      sum += p.count / 3;
      expect(p.count / 3, r.id).toBeLessThan(40000);
      for (const v of halos) expect(Number.isFinite(v)).toBe(true);
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        if (!Number.isFinite(x + y + z)) throw new Error(`${r.id}: bad number`);
        // on one of the walls: from half a metre inside to a metre and a half before it, and nothing wide lower than a head
        const near = r.walls.some((w) => {
          const { s, d } = w.find(x, z);
          return s > -0.6 && s < w.long + 0.6 && d > -0.5 && d < (y < Math.max(...w.data.ground) + 2 ? 1.05 : 1.7);
        });
        if (!near) throw new Error(`${r.id}: ${x} ${y} ${z} hangs in the air`);
      }
    }
    expect(sum).toBeLessThan(400000);
  });

  it('leave the glass of every window free', () => {
    for (const r of all) for (const w of r.walls) {
      if (w.data.portal !== undefined || w.data.sign !== undefined || ['chapel', 'theatre'].includes(w.data.style)) continue;
      const m = dressRow({ ...r, walls: [w] }, houses([w], ['win2t']), (v) => v, []);
      const p = m.geometry().getAttribute('position');
      const y0 = Math.max(...w.data.ground) + 1.1;
      for (let i = 0; i < p.count; i += 3) {
        const c = [0, 1, 2].map((k) => w.find(p.getX(i + k), p.getZ(i + k)));
        const s = c.reduce((q, o) => q + o.s / 3, 0);
        const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
        for (let q = y0; q + 2.4 < w.data.top; q += 3.4) for (let t = 1.1; t < w.long - (q < y0 + 1 ? 2.8 : 0.8); t += 2.2)
          // the flower rail stands before the lowest 45 centimetres
          if (Math.abs(s - t) < 0.5 && y > q + 0.5 && y < q + 1.95) throw new Error(`${w.data.house}: something lies before a window at ${s.toFixed(1)} ${y.toFixed(1)}`);
      }
    }
  });

  it('hang no board behind a balcony', () => {
    for (const r of all) for (const w of r.walls) {
      if (w.data.sign === undefined) continue;
      const base = houses([w], ['win2t']);
      // balconies as an older world has them: three metres wide, at the height of the board
      const y = Math.max(...w.data.ground) + 3.2;
      const g = new THREE.BufferGeometry();
      const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), 1);
      m.name = 'balcony_panel';
      const [x, , z] = w.at(1.6, y, 0);
      m.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.atan2(w.n[0], w.n[1])).setPosition(x, y, z));
      g.setAttribute('iSize', new THREE.InstancedBufferAttribute(new Float32Array([2.93, 1.02, 0, 0]), 4));
      (base.chunks[0]!.near.children as unknown[]).push(m);
      const letters = dressRow({ ...r, walls: [w] }, base, (v) => v, []).geometry();
      const [p, l] = [letters.getAttribute('position'), letters.getAttribute('aAt')];
      let n = 0;
      for (let i = 0; i < p.count; i++) if (Math.round(l.getZ(i)) === layer('fronts')) {
        n++;
        expect(w.find(p.getX(i), p.getZ(i)).s, w.data.house).toBeGreaterThan(1.6 + 2.93 / 2);
      }
      expect(n, w.data.house).toBe(6);
    }
  });
});
