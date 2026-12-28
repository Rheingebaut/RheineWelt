// The trains as the player sees them: one of each kind stands at a stop and is looked at from the front, the side and above,
// by day and at night. No new shader may be made on the way. SHOTS=<folder> keeps pictures; KINDS=sbahn,tram,u picks; `under` = height of a platform below the ground.
import { expect, test } from '@playwright/test';
import { loaded, open } from './_driver';

/* eslint-disable @typescript-eslint/no-explicit-any */
const PLACES: Record<string, { x: number; z: number; want: string; under?: number }[]> = {
  sbahn: [{ x: 672, z: -1004, want: 'Essen' }, { x: 672, z: -1004, want: 'Köln' }],
  tram: [{ x: 590, z: -925, want: 'tram_low' }, { x: 590, z: -925, want: 'tram_old' }],
  u: [{ x: -6785, z: -10640, want: 'tram_pair' }, { x: -6220, z: -8311, want: 'tram_pair', under: 27.6 }],
};

test('the look of the trains', async ({ page }) => {
  test.setTimeout(840_000);
  // what every shader program is, to name one that is built while a train is looked at
  await page.addInitScript(() => {
    const w = window as any;
    w.__built = [];
    const p = WebGL2RenderingContext.prototype as any;
    const [source, link, attach] = [p.shaderSource, p.linkProgram, p.attachShader];
    const text = new WeakMap();
    p.shaderSource = function (s: any, t: string) { text.set(s, t); return source.call(this, s, t); };
    p.attachShader = function (g: any, s: any) { g.__t = (g.__t ?? '') + (text.get(s) ?? ''); return attach.call(this, g, s); };
    p.linkProgram = function (g: any) { w.__built.push([...new Set((g.__t ?? '').match(/#define [^\n]+/g) ?? [])].map((d: any) => d.slice(8)).sort()); return link.call(this, g); };
  });
  const problems = await open(page);
  const kinds = (process.env.KINDS ?? 'sbahn,tram').split(',');
  const to = process.env.SHOTS ?? process.env.RIG_OUT;
  const built = (): Promise<string[][]> => page.evaluate(() => (window as any).__built);
  const shot = async (name: string): Promise<void> => {
    await page.waitForTimeout(900);
    if (to) await page.screenshot({ path: `${to}/${name}.jpg`, type: 'jpeg', quality: 82 });
  };
  for (const kind of kinds) for (const [n, at] of PLACES[kind]!.entries()) {
    await page.evaluate((p) => { const g = (window as any).__game; g.freeCamera(null); g.teleport(p.x, p.z); }, at);
    await loaded(page);
    if (at.under) await page.evaluate((p) => { const g = (window as any).__game; g.player.walker.place(p.x, p.z, 0, p.under); g.advance(1); }, at);
    const found = await page.evaluate(async ({ want }) => {
      const g = (window as any).__game;
      for (let i = 0; i < 2400; i++) {
        g.advance(1);
        if (i % 50 === 0) await new Promise((r) => setTimeout(r, 0));
        const me = g.player.getPosition();
        const v = g.traffic().trains().find((o: any) => (o.line.to === want || o.kind.id === want) && o.staying > 3 && Math.hypot(o.x - me.x, o.z - me.z) < 160);
        if (v) return { boxes: v.boxes().map((b: any) => ({ x: b.x, y: b.y, z: b.z, heading: b.heading, half: b.halfLength })), kind: v.kind.id };
      }
      return null;
    }, at);
    expect(found, `${kind} ${at.want}`).not.toBeNull();
    // `across` metres to the right of the middle of a body, `along` before it
    const before = (await built()).length;
    const look = (body: number, from: [number, number, number], at: [number, number, number]) => page.evaluate(({ b, from, at }) => {
      const p = ([across, up, along]: number[]) => [b.x + Math.cos(b.heading) * across! - Math.sin(b.heading) * along!, b.y + up!, b.z - Math.sin(b.heading) * across! - Math.cos(b.heading) * along!];
      (window as any).__game.freeCamera(p(from), p(at));
    }, { b: found!.boxes[body]!, from, at });
    const h = found!.boxes[0]!.half;
    const last = found!.boxes.length - 1;
    for (const time of n ? ['day'] : ['day', 'night']) {
      await page.evaluate((t) => (window as any).__game.setPreset(t), time);
      if (at.under) {
        // between the walls of the tube, and from both platforms
        await look(0, [1, 2.4, h + 9], [0, 1.9, h - 3]);
        await shot(`${kind}-${n}-${time}-front`);
        for (const side of [-1, 1]) {
          await look(0, [side * 4, 2.7, h + 2], [0, 1.8, h - 7]);
          await shot(`${kind}-${n}-${time}-platform${side}`);
        }
        continue;
      }
      await look(0, [5, 2.2, h + 6], [0, 1.9, h - 3]);
      await shot(`${kind}-${n}-${time}-front`);
      await look(0, [-6.5, 2, h - 6], [0, 2, h - 9]);
      await shot(`${kind}-${n}-${time}-side`);
      await look(last, [3, 8.5, -h - 8], [0, 2, 6]);
      await shot(`${kind}-${n}-${time}-above`);
    }
    // half a metre at a time over the line where the light body takes over: no step may stand out (compare the pictures)
    if (!n && !at.under) {
      await page.evaluate(() => (window as any).__game.setPreset('day'));
      for (const d of [138.7, 139.2, 139.7, 140.2, 140.7, 141.2]) {
        await look(0, [4, 4, 0.9995 * (h + d)], [0, 2, 0]);
        await shot(`${kind}-far-${d}`);
        const r = h + d; // from the side and above, where the windows and the roof show
        await look(0, [r * 0.42, r * 0.36, r * 0.833], [0, 2, 0]);
        await shot(`${kind}-far-high-${d}`);
      }
    }
    // the bodies are instances in materials without a name, but for their paint; an instance has a colour of its own only in the car paint and the lamps.
    // The rest is something else in the street
    const fresh = (await built()).slice(before);
    console.log(kind, n, JSON.stringify(fresh.map((d) => d.filter((q) => /SHADER_NAME|SHADER_TYPE|USE_/.test(q)))));
    expect(fresh.filter((d) => d.includes('USE_INSTANCING') && d.some((q) => /^SHADER_NAME (livery)?$/.test(q)) && !(d.includes('USE_INSTANCING_COLOR') && d.includes('SHADER_TYPE MeshStandardMaterial') && !d.includes('USE_COLOR_ALPHA'))), `${kind} ${at.want}: no new shader`).toEqual([]);
  }
  expect(problems).toEqual([]);
});
