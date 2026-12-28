// For play tests: beside a tram, light rail car or S-Bahn of a kind at its stop, and into it by the player's keys.
import type { Page } from '@playwright/test';
import { loaded } from './_driver';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Where each kind stops: a place in the street, or a platform below it. */
const AT: Record<string, { x: number; z: number } | { hall: string }> = { tram_pair: { hall: 'Heinrich-Heine-Allee' }, tram_low: { x: -6092, z: -5967 }, tram_old: { x: -6092, z: -5967 }, tram_new: { x: -6092, z: -5967 }, sbahn: { x: -4766, z: -9500 } };

/** Beside the third body of a train of this kind that has just come to its stop. */
export const beside = async (page: Page, kind: string, front?: string): Promise<string> => {
  await page.evaluate((at) => {
    const g = (window as any).__game;
    g.player.mover?.stop();
    if (!('hall' in at)) return g.teleport(at.x, at.z);
    const { s } = g.underground.halls.find((h: any) => h.s.name === at.hall);
    const l = s.levels.at(-1);
    const u = l.platforms[0].u[0] + 1;
    (window as any).__rail = l.rail;
    g.teleport(s.x - s.dz * u, s.z + s.dx * u, undefined, l.rail + 1);
    g.player.walker.place(s.x - s.dz * u, s.z + s.dx * u, 0, l.rail + 1);
  }, AT[kind]!);
  await loaded(page);
  if (kind !== 'tram_pair') {
    const off = await page.evaluate(({ x, z }) => { const p = (window as any).__game.player.getPosition(); return Math.hypot(p.x - x, p.z - z); }, AT[kind] as { x: number; z: number });
    if (off > 30) throw new Error(`he did not get to the stop, ${Math.round(off)} m away: does this world have it?`);
  }
  return page.evaluate(async ({ kind, front }) => {
    const g = (window as any).__game;
    for (let i = 0; i < 1300; i++) {
      g.advance(0.5);
      // which kind comes is left to chance: here every train still to come is one of this kind
      if (i % 20 === 0) for (const t of g.traffic().trains()) {
        const k = g.traffic().trackOf(t);
        const plan = k?.plans.find((p: any) => p.formation.kind.id === kind);
        if (plan) for (const r of k.runs) if (!r.train) r.plan = plan;
      }
      const me = g.player.getPosition();
      const v = g.traffic().trains().find((o: any) => o.kind.id === kind && (!front || o.parts[0].id === front) && o.staying > 9 && o.service.stops.length > 1 && Math.hypot(o.x - me.x, o.z - me.z) < 220 && (kind !== 'tram_pair' || Math.abs(o.y - (window as any).__rail) < 1));
      if (i % 60 === 0) await new Promise((r) => setTimeout(r, 0));
      if (!v) continue;
      const b = v.boxes()[Math.min(1, v.parts.length - 1)];
      const side = (v.line.stops.find((q: any) => q.name === g.traffic().ride.ahead(v)[0]?.name) && v.path.marks(v.kind.length).find((q: any) => Math.abs(q.s - v.end) < 9)?.side) === 'left' ? -1 : 1;
      const off = (b.halfWidth + 1.2) * side;
      const y = b.y + (kind === 'tram_pair' ? 0.95 : 0.8);
      g.teleport(b.x + Math.cos(b.heading) * off, b.z - Math.sin(b.heading) * off, undefined, y);
      if (kind === 'tram_pair') g.player.walker.place(b.x + Math.cos(b.heading) * off, b.z - Math.sin(b.heading) * off, 0, y);
      g.advance(0.1);
      if (!g.traffic().trains().includes(v)) continue;
      (window as any).__train = v;
      return `${v.service.line} ${v.service.to}, ${v.display}, after ${i / 2} s`;
    }
    const me = g.player.getPosition();
    const near = g.traffic().trains().map((o: any) => `${o.kind.id}/${o.parts[0].id} to ${o.line.to} ${Math.round(Math.hypot(o.x - me.x, o.z - me.z))} m, ${o.v.toFixed(1)} m/s, stays ${o.staying.toFixed(0)}, waited ${o.waited.toFixed(0)}, ${o.reason}, ${o.service.stops.length} stops`);
    throw new Error(`no ${kind} came; he is at ${JSON.stringify(me)} as ${g.player.mode}, mover ${!!g.player.mover}, tiles ${JSON.stringify(g.world.stream?.stats())}, trains: ${near.join(' | ') || 'none'}`);
  }, { kind, front });
};

/** Gets in: as the driver, or as a passenger. False = it did not work, and says why. The game's time runs afterwards. */
export async function board(page: Page, kind: string, drives: boolean, front?: string, again?: () => Promise<void>): Promise<boolean> {
  await page.evaluate(() => (window as any).__game.holdTime(true));
  try {
    console.log(kind, front ?? '', await beside(page, kind, front));
    await page.evaluate(() => (window as any).__game.holdTime(false));
    await page.waitForFunction(() => String((window as any).__hint).includes('einsteigen'), null, { timeout: 8000 });
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(300);
    if (drives) await page.keyboard.press('KeyS');
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(300);
    if (!drives) await page.keyboard.press('KeyE');
    await page.waitForFunction(() => !!(window as any).__game.player.mover, null, { timeout: 6000 });
    return true;
  } catch (e) {
    console.log(`${kind}: not aboard: ${String(e).slice(0, 1500)} ${await page.evaluate(() => (window as any).__hint)}`);
    if (!again) return false;
    await again(); // a fresh page, once
    return board(page, kind, drives, front);
  }
}
