// The long-term campers at the lake: pitches, who is out when, and the bodies, all by numbers.
import { describe, expect, it } from 'vitest';
import sites from '@region/content/camp/sites.json';
import { isTrodden, setTrodden } from '../../src/world/vegetation/trodden';
import { straightViews, wrongMoments } from '../../src/game/events/shared/crowd/moves';
import { CROWD, MOVES, WEAR } from '../../src/world/campers/people';
import { ways } from '../../src/world/campers';
import { buildBoard, buildFar, buildFlag, buildGarden, buildGardenFar, buildHome, buildKiosk, buildLamp, buildWash } from '../../src/world/campers/kit';
import { siteName } from '../../src/world/campers/picture';
import { bareOf, campers, DEEP, GARDENS, HOMES, isOpen, MOST, outside, placed, SITES, solidsOf, WIDE, type Now, type Pitch } from '../../src/world/campers/rules';
import { layTurf, reachOf } from '../../src/world/campers/turf';
import { Shape } from '../../src/world/riverside/shape';

const summer: Now = { month: 7, hour: 19, rain: false };
const pitches = SITES.flatMap((s) => s.pitches);
/** Is a point on the pitch, `off` metres inside its edge? */
const on = (p: Pitch, x: number, z: number, off = 0): boolean => {
  const [dx, dz, s, c] = [x - p.x, z - p.z, Math.sin(p.heading), Math.cos(p.heading)];
  const [u, w] = [c * dx - s * dz, s * dx + c * dz];
  return Math.abs(u) < WIDE / 2 - off && w > off && w < DEEP - off;
};

describe('the pitches', () => {
  it('are many on both sites, each with an id of its own', () => {
    for (const s of SITES) expect(s.pitches.length).toBeGreaterThan(120);
    expect(new Set(pitches.map((p) => p.id)).size).toBe(pitches.length);
  });
  it('do not lie on one another', () => {
    for (const p of pitches) for (const q of pitches) {
      if (p === q || Math.hypot(p.x - q.x, p.z - q.z) > 30) continue;
      for (const [u, w] of [[0, DEEP / 2], [-4, 1], [4, 1], [-4, DEEP - 1], [4, DEEP - 1]] as const) {
        const at = placed(p, u, w);
        expect(on(q, at.x, at.z, 0.7), `${p.id} on ${q.id}`).toBe(false);
      }
    }
  });
  it('leave the pitches of the player free', () => {
    for (const s of sites) for (const p of pitches) for (const b of solidsOf(p, 42)) {
      expect(Math.hypot(b.x - s.x, b.z - s.z) - Math.hypot(b.hx, b.hz), `${p.id} at ${s.id}`).toBeGreaterThan(7);
    }
  });
  it('leave the lanes free for a car', () => {
    for (const s of SITES) for (const line of s.ways) for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
      for (let k = 0; k <= n; k++) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        for (const p of s.pitches) expect(on(p, x, z, -1.2), `${p.id} at ${x}, ${z}`).toBe(false);
      }
    }
  });
  it('keep the grass off the paving, and only there', () => {
    const p = pitches[0]!;
    setTrodden('test', bareOf(p));
    const at = placed(p, 0.3, 8.3);
    expect(isTrodden(at.x, at.z)).toBe(true);
    expect(isTrodden(at.x + 40, at.z)).toBe(false);
    setTrodden('test', []);
    expect(isTrodden(at.x, at.z)).toBe(false);
  });
  it('have a lawn of their own over the old picture of the ground, off the lanes and off the neighbours', () => {
    for (const s of SITES) {
      let extra = 0;
      for (const p of s.pitches) {
        const r = reachOf(s, p);
        extra += r.back;
        const m = new Shape();
        layTurf(m, p, r, (u, w) => 0.02 * u - 0.01 * w);
        const g = m.geometry();
        const [at, up] = [g.getAttribute('position'), g.getAttribute('normal')];
        expect(at.count / 3).toBeLessThan(190);
        let area = 0;
        for (let i = 0; i < at.count; i += 3) {
          expect(up.getY(i)).toBeGreaterThan(0.99);
          area += Math.abs((at.getX(i + 1) - at.getX(i)) * (at.getZ(i + 2) - at.getZ(i)) - (at.getX(i + 2) - at.getX(i)) * (at.getZ(i + 1) - at.getZ(i))) / 2;
        }
        // the whole pitch without a hole, and what it reaches past it
        expect(area).toBeCloseTo((WIDE + r.left + r.right) * (DEEP + r.back), 1);
        for (const u of [-4, 0, 4]) {
          const q = placed(p, u, DEEP + r.back - 0.05);
          for (const o of s.pitches) if (o !== p) expect(on(o, q.x, q.z, 0.75), `${p.id} on ${o.id}`).toBe(false);
        }
      }
      expect(extra / s.pitches.length).toBeGreaterThan(0.2);
    }
  });
  it('have lanes to walk without double points', () => {
    for (const s of SITES) for (const w of ways(s)) for (let i = 1; i < w.line.length; i++) expect(Math.hypot(w.line[i]![0] - w.line[i - 1]![0], w.line[i]![1] - w.line[i - 1]![1])).toBeGreaterThan(0.4);
  });
});

describe('the campers', () => {
  const count = (now: Now): number => campers(SITES[0]!.pitches, now, () => 42).people.length;
  it('come with the season, the hour and the weather', () => {
    expect(count(summer)).toBeGreaterThan(60);
    expect(count(summer)).toBeLessThanOrEqual(MOST);
    expect(count({ ...summer, hour: 3 })).toBe(0);
    expect(count({ ...summer, rain: true })).toBeLessThan(count(summer) / 3);
    expect(count({ ...summer, month: 12, hour: 14 })).toBeLessThan(8);
    expect(pitches.filter((p) => isOpen(p, 12)).length).toBeLessThan(pitches.length * 0.15);
  });
  it('are a number at every hour of the year', () => {
    for (let month = 1; month <= 12; month++) for (let hour = 0; hour <= 24; hour += 0.5) {
      const share = outside({ month, hour, rain: false });
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
    }
  });
  it('light grills in the evening only, and only wear and do what there is', () => {
    const { people, smoke } = campers(pitches, summer, () => 42);
    expect(smoke.length).toBeGreaterThan(3);
    expect(campers(pitches, { ...summer, hour: 15 }, () => 42).smoke).toHaveLength(0);
    for (const p of people) {
      expect([p.x, p.y, p.z, p.heading, p.size].every(Number.isFinite)).toBe(true);
      expect(CROWD.costumes).toHaveProperty(p.costume);
      expect(p.move === 'sit' || p.move in MOVES, p.move).toBe(true);
    }
  });
  it('never stretch an arm out straight', () => {
    for (const [name, m] of Object.entries(MOVES)) {
      expect(wrongMoments(m), name).toEqual([]);
      expect(straightViews(m), name).toEqual([]);
    }
  });
  it('carry things that can be sewn', () => {
    for (const [name, make] of Object.entries(WEAR)) expect(make(), name).toBeTruthy();
  });
});

describe('the bodies', () => {
  const triangles = (name: string, build: (m: Shape) => void): number => {
    const m = new Shape();
    build(m);
    const g = m.geometry();
    for (const [key, a] of Object.entries(g.attributes)) for (let i = 0; i < a.array.length; i++) if (!Number.isFinite(a.array[i]!)) throw new Error(`${name}: ${key} ${i} is no number`);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y, name).toBeGreaterThan(-0.5);
    return g.getAttribute('position').count / 3;
  };
  it('are whole numbers of sound triangles, few enough', () => {
    const sums = { home: 0, garden: 0, far: 0 };
    for (const open of [true, false]) {
      for (let n = 0; n < HOMES; n++) {
        const [near, far] = [triangles(`home ${n}`, (m) => buildHome(m, n, open)), triangles(`home far ${n}`, (m) => buildFar(m, n, open))];
        expect(near).toBeLessThan(1000);
        expect(far).toBeLessThan(60);
        sums.home = Math.max(sums.home, near), (sums.far = Math.max(sums.far, far));
      }
      for (let n = 0; n < GARDENS; n++) {
        const near = triangles(`garden ${n}`, (m) => buildGarden(m, n, open));
        expect(near).toBeLessThan(2600);
        expect(triangles(`garden far ${n}`, (m) => buildGardenFar(m, n, open))).toBeLessThan(90);
        sums.garden = Math.max(sums.garden, near);
      }
    }
    for (const [name, build] of [['lamp', buildLamp], ['kiosk', buildKiosk], ['wash', buildWash], ['board', (m: Shape) => buildBoard(m, 1)], ['flag', (m: Shape) => buildFlag(m, 1)]] as const) expect(triangles(name, build), name).toBeLessThan(900);
    // forty pitches are drawn fine at once: no more than a few parked cars together
    expect(40 * (sums.home + sums.garden)).toBeLessThan(130000);
  });
  it('carry the invented name of the site', () => {
    SITES.forEach((s, i) => expect(siteName(i)).toBe(s.name));
  });
});
