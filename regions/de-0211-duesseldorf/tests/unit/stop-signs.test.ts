// The signs of the stops: their list, the layout of a sheet, who gets one, and the shapes, by numbers.
import { describe, expect, it } from 'vitest';
import list from '@region/content/traffic/stop-signs.json';
import { broken, deal, SHEET, sheetOf, stopSign } from '../../../../src/world/stops/plan';
import { boxShape, flagShape } from '../../../../src/world/stops/look';
import { stopShelters } from '../../../../src/world/dressing/place-kit';

const ids = Object.keys(list.stops);

describe('signs of the stops', () => {
  it('know name and lines of 2005', () => {
    expect(ids.length).toBeGreaterThan(1500);
    const all = ids.map(stopSign);
    expect(all.filter((s) => !s.name)).toEqual([]);
    expect(all.flatMap((s) => s.lines).filter((l) => !/^[78]\d\d$/.test(l.ref))).toEqual([]);
    expect(all.filter((s) => s.lines.length).length / all.length).toBeGreaterThan(0.8);
    // the two poles of a stop name different ends of the line
    expect(new Set(all.filter((s) => s.name === 'Benrather Marktplatz').flatMap((s) => s.lines.filter((l) => l.ref === '730').map((l) => l.to))).size).toBe(2);
    expect(stopSign(`${ids[0]}@12_34`)).toEqual(stopSign(ids[0]!));
    expect(stopSign('nowhere').kind).toBe('flag');
  });

  it('keep every word on the sheet, line below line', () => {
    const faults: string[] = [];
    for (const id of ids) {
      const s = stopSign(id);
      const sheet = sheetOf(s);
      for (const t of sheet.texts) {
        const left = t.align === 'left' ? t.x : t.align === 'right' ? t.x - t.room : t.x - t.room / 2;
        if (![t.x, t.y, t.size, t.room].every(Number.isFinite) || left < 0 || left + t.room > SHEET.w || t.y - t.size / 2 < sheet.h.y + sheet.h.r || t.y + t.size / 2 > SHEET.h) faults.push(`${s.name}: ${t.text}`);
      }
      const refs = sheet.texts.filter((t) => s.lines.some((l) => l.ref === t.text));
      if (refs.length < s.lines.length) faults.push(`${s.name}: ${refs.length} of ${s.lines.length} lines`);
      if (refs.some((a) => refs.some((b) => a !== b && a.x === b.x && Math.abs(a.y - b.y) < a.size * 0.9))) faults.push(`${s.name}: lines lie on each other`);
    }
    expect(faults).toEqual([]);
    expect(broken('Heinrich-Heine-Allee', 15)).toEqual(['Heinrich-', 'Heine-Allee']);
  });

  it('give the nearest stops a sheet and let them keep it', () => {
    const near = [{ id: 'a', d: 5 }, { id: 'b', d: 9 }, { id: 'c', d: 2 }];
    expect(deal(near, new Map(), 2)).toEqual({ drop: [], next: 'c' });
    expect(deal(near, new Map([['c', 1], ['a', 2]]), 2)).toEqual({ drop: [], next: null });
    expect(deal(near, new Map([['c', 1], ['b', 2]]), 2)).toEqual({ drop: ['b'], next: 'a' });
  });

  it('have sound shapes, sheets readable from both sides', () => {
    for (const [make, sheets] of [[flagShape, 2], [boxShape, 4]] as const) for (const near of [true, false]) {
      const g = make(near);
      const [p, n, uv, sheet] = ['position', 'normal', 'uv', 'aSheet'].map((k) => g.getAttribute(k)!);
      expect(Array.from(p!.array).every(Number.isFinite)).toBe(true);
      let faces = 0;
      for (let i = 0; i < p!.count; i += 3) {
        const v = [0, 1, 2].map((k) => [p!.getX(i + k), p!.getY(i + k), p!.getZ(i + k)] as const);
        const [a, b] = [1, 2].map((k) => v[k]!.map((q, j) => q - v[0]![j]!));
        const cross = [a![1]! * b![2]! - a![2]! * b![1]!, a![2]! * b![0]! - a![0]! * b![2]!, a![0]! * b![1]! - a![1]! * b![0]!];
        const out = [n!.getX(i), n!.getY(i), n!.getZ(i)];
        expect(cross[0]! * out[0]! + cross[1]! * out[1]! + cross[2]! * out[2]!).toBeGreaterThan(0);
        if (!sheet!.getX(i)) continue;
        faces++;
        for (let k = 0; k < 3; k++) {
          // u grows to the right of whoever looks at it, v downwards
          const across = v[k]![0] * out[2]! - v[k]![2] * out[0]!;
          if (Math.abs(across) > 0.1) expect(Math.sign(across)).toBe(uv!.getX(i + k) > 0.5 ? 1 : -1);
          expect(uv!.getY(i + k)).toBe(v[k]![1] > 3 ? 0 : 1);
        }
      }
      expect(faces).toBe(sheets * 2);
    }
  });

  it('a stop that has a shelter by its tag gets one, unless one is on the map', () => {
    const stop = { id: 'n1', kind: 'bus_stop', x: 0, z: 0, shelter: 'yes' };
    expect(stopShelters([stop]).map((p) => p.id)).toEqual(['n1#shelter']);
    expect(stopShelters([stop, { id: 'n2', kind: 'shelter', x: 10, z: 0 }])).toEqual([]);
  });
});
