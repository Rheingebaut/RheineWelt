// The year in what grows (src/world/season.ts), the days of the Christmas markets and the snow of a mild winter.
import { BufferAttribute, BufferGeometry, MeshLambertMaterial, ShaderLib, MeshStandardMaterial, Vector3, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { BIRCH, CHESTNUT, HEDGE_GREEN, KINDS, MAPLE, OAK, hangOf, hedgeBrown, hedgeTurn, leafCode, turnOf } from '../../src/world/autumn';
import { bandMaterial, dirtMaterial, plantMaterial } from '../../src/world/motorway/weeds';
import { DECIDUOUS, bareOn, fallen, fallenOn, lawn, lawnOn, leaf, leafOn, roadsideDry } from '../../src/world/season';
import { LeafFall, patchesUnder } from '../../src/world/vegetation/leaf-fall';
import { CAMERA_INSIDE, barkMaterial, foliageMaterial } from '../../src/world/vegetation/foliage';
import { marketsOpen, setMarketDay } from '../../src/world/market/plan';
import { Forecast } from '../../src/world/weather/forecast';
import manifest from '../../public/vegetation/manifest.json';
import models from '../../public/vegetation/trees/manifest.json';

const days = Array.from({ length: 365 }, (_, i) => {
  const d = new Date(Date.UTC(2006, 0, 1 + i));
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() };
});

describe('the year', () => {
  it('moves a little every day, never by a jump, also over New Year', () => {
    days.forEach((d, i) => {
      const next = days[(i + 1) % 365]!;
      expect(Math.abs(lawnOn(next) - lawnOn(d)), JSON.stringify(d)).toBeLessThan(0.08);
      leafOn(next).forEach((v, k) => expect(Math.abs(v - leafOn(d)[k]!), JSON.stringify(d)).toBeLessThan(0.08));
    });
  });
  it('turns each tree at its own pace: chestnuts first, all of them by the middle of November', () => {
    const on = (month: number, day: number): number => leafOn({ month, day })[0];
    const trees = KINDS.flatMap((_, k) => [0.01, 0.5, 0.97].map((own) => k + own));
    const turned = (d: number): number => trees.filter((c) => turnOf(c, d) > 0.5).length / trees.length;
    expect(turned(on(9, 20))).toBe(0);
    expect(turnOf(CHESTNUT + 0.5, on(10, 5))).toBeGreaterThan(0.6);
    expect(turnOf(OAK + 0.5, on(10, 5))).toBe(0);
    expect([turned(on(10, 12)), turned(on(10, 20))].every((v) => v > 0.15 && v < 0.85)).toBe(true);
    expect(turned(on(11, 8))).toBe(1);
    for (const c of trees) expect(hangOf(c, on(11, 15)), String(c)).toBeLessThan(0.5);
  });
  it('dries the growth beside motorways plant by plant in autumn and greens it in spring, never by a jump', () => {
    const dry = (d: { month: number; day: number }, own: number): number => roadsideDry(own, lawnOn(d), leafOn(d)[0]);
    const all = [0, 0.25, 0.5, 0.75, 1];
    const mean = (month: number, day: number): number => all.reduce((s, o) => s + dry({ month, day }, o), 0) / all.length;
    expect(mean(7, 1)).toBe(0);
    expect(mean(12, 26)).toBe(1);
    expect(mean(2, 10)).toBe(1);
    expect(mean(5, 15)).toBe(0);
    const [early, late] = [mean(10, 10), mean(10, 30)];
    expect(early).toBeGreaterThan(0.1);
    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThan(1);
    expect(dry({ month: 10, day: 10 }, 0)).toBeGreaterThan(dry({ month: 10, day: 10 }, 0.75) + 0.2);
    days.forEach((d, i) => all.forEach((o) => expect(Math.abs(dry(days[(i + 1) % 365]!, o) - dry(d, o)), JSON.stringify(d)).toBeLessThan(0.08)));
    // the three materials read the days, not the step from leaf to bare
    for (const m of [plantMaterial({ value: 78 }), bandMaterial({ value: 380 }), dirtMaterial()]) {
      const s = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
      m.onBeforeCompile(s as never, null as unknown as WebGLRenderer);
      expect(s.uniforms.uWinter, m.name).toBe(lawn);
      expect(s.uniforms.uYear, m.name).toBe(leaf);
      expect(s.fragmentShader.split('roadsideYear(').length, m.name).toBe(3);
    }
  });
  it('browns hornbeam hedges from October to April, without a jump when the trees go bare, and leaves the others green', () => {
    const on = (month: number, day: number, code: number): number => hedgeTurn(code, leafOn({ month, day }), bareOn({ month, day }) ? 1 : 0);
    for (const code of [0, 0.5, 1].map(hedgeBrown)) {
      expect([on(5, 1, code), on(7, 15, code), on(9, 30, code)]).toEqual([0, 0, 0]);
      expect([on(11, 15, code), on(12, 25, code), on(2, 10, code), on(4, 1, code)].every((v) => v > 0.95)).toBe(true);
    }
    expect(on(10, 25, hedgeBrown(0.5))).toBeGreaterThan(0.5);
    expect([on(10, 25, HEDGE_GREEN), on(12, 25, HEDGE_GREEN)]).toEqual([0, 0]);
  });
  it('gives the leaves of a hedge and the picture behind them the same year', () => {
    for (const make of [foliageMaterial, barkMaterial]) {
      const shader = { uniforms: {}, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
      make(new MeshStandardMaterial({ name: 'hedge_face' })).onBeforeCompile(shader as never, null as unknown as WebGLRenderer);
      const f = shader.fragmentShader;
      for (const once of ['varying float vLeaf;', 'uniform vec3 uYear;', 'uniform float uWinter;', 'diffuseColor.rgb = hedgeYear(']) expect(f.split(once), once).toHaveLength(2);
      expect(f.indexOf('hedgeYear(diffuseColor')).toBeLessThan(f.indexOf('diffuseColor.rgb *= vTree.rgb')); // the shade of its kind comes on top
    }
  });
  it('knows a tree by its name, and an avenue is mostly of one kind', () => {
    expect(Math.floor(leafCode('plane', 5, 5, 'Acer platanoides'))).toBe(MAPLE);
    expect(Math.floor(leafCode('birch', 5, 5, 'Populus nigra'))).toBe(BIRCH);
    const row = Array.from({ length: 14 }, (_, i) => leafCode('lime', 1000 + i * 10, 1000, undefined, true));
    const most = Math.max(...KINDS.map((_, k) => row.filter((c) => Math.floor(c) === k).length));
    expect(most).toBeGreaterThanOrEqual(10);
    expect(new Set(row.map((c) => (c % 1).toFixed(1))).size).toBeGreaterThan(4); // each with its own pace
  });
  it('lays leaves on lawn and paving, and on a carriageway mostly along the kerb', () => {
    const under = (surface: number, heightAt: (x: number, z: number) => number = () => 0) => patchesUnder({ x: 0, z: 0 }, 5, { heightAt, surfaceAt: () => surface }).length;
    expect(under(4)).toBeGreaterThan(20);
    expect(under(1)).toBeLessThan(under(4) / 2);
    expect(under(1, (x) => (Math.floor(x) % 2 ? 0.12 : 0))).toBeGreaterThan(under(1));
    expect([under(8), under(11)]).toEqual([0, 0]);
    expect(fallenOn({ month: 12, day: 25 }).lie).toBe(0);
  });
  it('lays the leaves out when the trees come after the camera, and on the blades of a lawn', () => {
    const part = () => ({ geometry: new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3)), material: new MeshLambertMaterial() });
    const trees: { tree: never; crown: number; code: number }[] = [];
    const forest = { changes: 0, treesNear: () => trees };
    const fall = new LeafFall([part(), part()], forest, { heightAt: () => 0, surfaceAt: () => 4 });
    const was = [fallen.lie, leaf.value[0]];
    try {
      fallen.lie = 1;
      leaf.value[0] = 1;
      const eye = new Vector3(0, 1.7, 0);
      fall.update(eye);
      expect(fall.drawn.lying).toBe(0);
      trees.push({ tree: { x: 3, z: 3 } as never, crown: 5, code: 0.5 });
      forest.changes++;
      fall.update(eye);
      expect(fall.drawn.lying).toBeGreaterThan(20);
      expect(fall.update(eye)).toBe(false); // nothing new: nothing to do
    } finally {
      [fallen.lie, leaf.value[0]] = was as [number, number];
    }
    expect(Math.min(...patchesUnder({ x: 0, z: 0 }, 5, { heightAt: () => 0, surfaceAt: () => 4 }).map((p) => p.m.elements[13]!))).toBeGreaterThan(0.04);
  });
  it('is dull at Christmas, green in summer, golden in October, fresh in May', () => {
    expect([lawnOn({ month: 12, day: 25 }), lawnOn({ month: 7, day: 15 })]).toEqual([1, 0]);
    expect(leafOn({ month: 7, day: 15 })).toEqual([0, 0, 1]);
    expect(leafOn({ month: 10, day: 20 })[0]).toBeCloseTo(0.5, 1);
    expect(leafOn({ month: 5, day: 5 })[1]).toBeGreaterThan(0.5);
  });
  it('has few leaves on the day the trees change over, so that the step is small', () => {
    const steps = days.filter((d, i) => bareOn(d) !== bareOn(days[(i + 1) % 365]!));
    expect(steps).toHaveLength(2);
    expect(leafOn({ month: 4, day: 1 })[2]).toBeLessThan(0.45);
  });
  it('reaches the near leaves: three.js defines USE_INSTANCING in the vertex shader only', () => {
    const shader = { uniforms: {}, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
    foliageMaterial(new MeshStandardMaterial()).onBeforeCompile(shader as never, null as unknown as WebGLRenderer);
    expect(shader.fragmentShader).not.toContain('USE_INSTANCING');
    for (const part of ['diffuseColor.rgb = leafYear(', 'leafHangs(vLeaf, uYear)', 'diffuseColor.rgb *= vTree.rgb', 'abs(vTree.w)']) expect(shader.fragmentShader).toContain(part);
    // written for every mesh, also one that is no list of copies: what is read must be there
    expect(shader.vertexShader.indexOf('varying vec4 vTree')).toBeLessThan(shader.vertexShader.indexOf('#ifdef USE_INSTANCING'));
  });
  it('a crown the camera is in loses leaves, never its trunk; bare twigs go card by card', () => {
    const built = (make: typeof barkMaterial, twigs = false) => {
      const src = new MeshStandardMaterial();
      src.userData.twigs = twigs;
      const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
      const m = make(src);
      m.onBeforeCompile(shader as never, null as unknown as WebGLRenderer);
      return { ...shader, key: m.customProgramCacheKey() };
    };
    // the bark thins out only below 1: a trunk 0.7 m away or further is whole
    expect(CAMERA_INSIDE).toBeGreaterThan(2.5);
    const bark = built(barkMaterial).fragmentShader;
    expect(bark).toContain('if (abs(vTree.w) < 0.999)');
    expect(Number(/smoothstep\([\d.]+, ([\d.]+), vViewPosition\.z\)\) discard/.exec(bark)![1])).toBeLessThanOrEqual(0.7);
    const [leaves, twigs] = [built(foliageMaterial), built(foliageMaterial, true)];
    expect(leaves.fragmentShader).toContain('floor(uTwigs > 0.5 ? vec2(vCard + 0.5, 0.0) : vMapUv * 40.0)');
    expect([leaves.uniforms.uTwigs!.value, twigs.uniforms.uTwigs!.value]).toEqual([0, 1]);
    // one program for both
    expect([twigs.key, twigs.fragmentShader]).toEqual([leaves.key, leaves.fragmentShader]);
  });
  it('names only species that exist', () => {
    // the model trees (switch `modelTrees`) bring species of their own
    for (const id of DECIDUOUS) expect(Object.keys({ ...manifest.species, ...models.species })).toContain(id);
  });
});

it('Christmas markets stand in their weeks only, and always without a calendar', () => {
  const open = (day: string | null): boolean => (setMarketDay(day), marketsOpen());
  expect([open('2005-12-25'), open('2006-02-27'), open('2006-07-15'), open('2005-11-22'), open(null)]).toEqual([true, false, false, true, true]);
});

it('snow falls on a few days after New Year, never in the December of the story', () => {
  const snow: Record<number, number> = {};
  for (let seed = 1; seed <= 200; seed++) {
    const f = new Forecast(seed, { month: 12, date: 25, mild: true });
    for (let n = 0; n < 120; n++) {
      const d = f.day(n);
      if (d.spells.some((s) => s.state === 'snow')) snow[d.month] = (snow[d.month] ?? 0) + 1;
    }
  }
  const share = (month: number, length: number): number => (snow[month] ?? 0) / (200 * length);
  expect([snow[12], snow[3], snow[4]]).toEqual([undefined, undefined, undefined]);
  for (const s of [share(1, 31), share(2, 28)]) {
    expect(s).toBeGreaterThan(0.06);
    expect(s).toBeLessThan(0.2);
  }
});
