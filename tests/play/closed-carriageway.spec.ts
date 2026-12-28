// A motorway that leads nowhere is shut behind the last exit (docs/dev/closed-exits.md): boards, beacons and barrier stand there, and the
// row leaves the exit free. Needs the whole region: WORLD=full. Pictures go to the test's folder.
import { expect, test } from '@playwright/test';
import data from '../../regions/de-0211-duesseldorf/content/traffic/closed-exits.json' with { type: 'json' };

test.skip(process.env.WORLD !== 'full', 'the motorways are only in the whole town');

interface Shut { id: string; kind: string; at: number[]; turn: number; beacons: number[][]; notices?: number[][] }
const across = (data.closed as unknown as Shut[]).filter((c) => c.kind === 'carriageway');

for (const id of (process.env.CLOSED ?? 'carriageway-w126500248,carriageway-w26481956').split(',')) {
  test(`${id} stands there`, async ({ page }, info) => {
    test.setTimeout(400_000);
    const c = across.find((e) => e.id === id)!;
    await page.routeWebSocket(/.*/, () => {});
    await page.goto('/?on=fullWorld,closedExits,roadside');
    await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 240_000, polling: 500 });
    await page.evaluate(() => (window as any).__game.start(true));
    const looks: [string, number[], number][] = [...(c.notices ?? []).map((n): [string, number[], number] => [`board-${n[4]}`, n, 22]), ['beacons', c.beacons[0]!, 25], ['fork', c.beacons[Math.floor(c.beacons.length * 0.6)]!, 25], ['barrier', [...c.at, c.turn], 30]];
    for (const [name, [x, , z, turn], back] of looks) {
      const from = [x! - Math.sin(turn!) * back, z! - Math.cos(turn!) * back] as const;
      const compass = ((180 - (turn! * 180) / Math.PI) % 360 + 360) % 360; // turn = atan2(dx, dz), north is −z
      await page.evaluate(([px, pz, a]) => (window as any).__game.teleport(px, pz, a), [from[0], from[1], compass] as const);
      await page.waitForFunction(([px, pz]) => (window as any).__game.world.isLoaded(px, pz), from, { timeout: 120_000, polling: 500 });
      await page.waitForTimeout(3000);
      await page.screenshot({ path: info.outputPath(`${id}-${name}.png`) });
    }
    const state = await page.evaluate(() => (window as any).__game.closedExits());
    expect(state.drawn.barrier).toBeGreaterThan(3);
    expect(state.drawn.beacon + state.drawn.beaconLeft).toBeGreaterThan(15);
  });
}
