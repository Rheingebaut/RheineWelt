// Whole races by made-up players on the real tracks: one who does it for the first time, one who has got the hang of it, one who does
// nearly all of it right. They press and aim with the delays and slips of a hand, not like a machine.
import { describe, expect, it } from 'vitest';
import content from '@region/content/ski/race.json';
import { SkiPlan, snowLine } from '../../../src/game/events/ski/plan';
import { APART, DISC, Race, Shooting, Skiing, type Length, type RivalDef } from '../../../src/game/events/ski/rules';
import { VENUES } from '../../../src/game/events/ski/venues';
import { rng } from '../helpers';

interface Hand {
  /** Seconds his own beat is slower than the right one, how far single strokes are off it (spread), share of strokes on the wrong leg, and whether he tucks downhill. */
  slow: number;
  off: number;
  wrong: number;
  tucks: boolean;
  /** At the range: seconds behind the sight, share of the disc within which he shoots, seconds between two shots, holds his breath. */
  lag: number;
  within: number;
  pause: number;
  holds: boolean;
}
const FIRST: Hand = { slow: 0.12, off: 0.12, wrong: 0.04, tucks: false, lag: 0.3, within: 1.15, pause: 3, holds: false };
const USED: Hand = { slow: 0.04, off: 0.09, wrong: 0.02, tucks: true, lag: 0.25, within: 0.9, pause: 2.4, holds: true };
const GOOD: Hand = { slow: 0, off: 0.05, wrong: 0, tucks: true, lag: 0.2, within: 0.65, pause: 1.9, holds: true };

const DT = 1 / 60;
const LENGTHS = content.lengths as Length[];
const tracks = Object.entries(VENUES).map(([name, place]) => {
  const plan = new SkiPlan(place);
  const top = snowLine(plan, () => 36);
  const at = (s: number): number => top[((Math.round(s) % top.length) + top.length) % top.length]!;
  return { name, plan, climb: (d: number) => (at(plan.start + d + 1) - at(plan.start + d - 1)) / 2 };
});

/** One race: his place, his seconds on the leader or on the second, his misses. */
function run({ plan, climb }: (typeof tracks)[number], length: Length, hand: Hand, seed: number) {
  const random = rng(seed);
  const normal = (): number => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const race = new Race(plan, length, content.rivals as unknown as RivalDef[], random);
  const { me } = race;
  const ski = new Skiing();
  let leg = true;
  let late = 0;
  let shooting: Shooting | null = null;
  let seen: { x: number; y: number }[] = [];
  let [last, rest] = [0, 0];
  while (me.time === null && race.time < 1500) {
    race.step(DT, climb);
    if (me.stage === 'ski' || me.stage === 'penalty') {
      const slope = me.stage === 'ski' ? climb(me.d) : 0;
      ski.tuck = hand.tucks && slope < -0.03;
      if (!ski.tuck && ski.since >= ski.beat() + late) {
        ski.push(leg ? 'left' : 'right');
        if (random() >= hand.wrong) leg = !leg;
        late = hand.slow + normal() * hand.off;
      }
      ski.step(DT, slope);
      race.move(ski.v * DT);
      continue;
    }
    ski.step(DT, 0);
    ski.v = Math.max(0, ski.v - 6 * DT);
    if (me.stage !== 'range' || me.t < 3) continue; // to the mat and down
    const bout = length.bouts[me.misses.length]!;
    if (!shooting) [shooting, seen, last, rest] = [new Shooting(bout, ski.pulse, random() * 6), [], 0.8, 0];
    const s = shooting;
    if (s.done) {
      if ((rest += DT) < 1.1) continue;
      ski.pulse = Math.max(0.4, ski.pulse - s.time * 0.01);
      race.leaveRange(s.missed);
      shooting = null;
      continue;
    }
    seen.push(s.sight);
    const was = seen[Math.max(0, seen.length - 1 - Math.round(hand.lag / DT))]!;
    const disc = (s.hit.findIndex((h) => !h) - 2) * APART;
    const [dx, dy] = [disc - was.x, -was.y];
    // the hand goes after it, a little unsteady; whoever has waited too long shoots anyway
    const go = 2.2 * DT;
    s.step(DT, dx * go + normal() * 0.0006, dy * go + normal() * 0.0006, hand.holds && s.ready && s.time - last > hand.pause - 1.2);
    const waited = s.time - last;
    if (s.ready && waited > hand.pause && (Math.hypot(dx, dy) < DISC[bout] * hand.within || waited > hand.pause + 4)) {
      s.fire();
      last = s.time;
    }
  }
  const table = race.table();
  const mine = table.find((r) => r.me)!;
  const best = table.find((r) => !r.me)!;
  return { place: table.indexOf(mine) + 1, ahead: best.time - mine.time, misses: me.misses.reduce((a, b) => a + b, 0), time: mine.time, best: best.time };
}
const N = 60;
function many(track: (typeof tracks)[number], length: Length, hand: Hand) {
  const all = Array.from({ length: N }, (_, i) => run(track, length, hand, 100 + i * 7));
  const mean = (f: (r: (typeof all)[number]) => number): number => all.reduce((a, r) => a + f(r), 0) / N;
  return { place: mean((r) => r.place), wins: mean((r) => +(r.place === 1)), last: mean((r) => +(r.place === 8)), ahead: mean((r) => r.ahead), misses: mean((r) => r.misses), time: mean((r) => r.time), best: mean((r) => r.best) };
}

describe.each(tracks)('$name', (track) => {
  it.each(LENGTHS)('$name: the first time he lands in the middle of the field, used to it he fights for the podium, a good run wins', (length) => {
    const [first, used, good] = [FIRST, USED, GOOD].map((h) => many(track, length, h)) as [ReturnType<typeof many>, ReturnType<typeof many>, ReturnType<typeof many>];
    expect(first.place).toBeGreaterThan(3.5);
    expect(first.place).toBeLessThan(6.2);
    expect(first.last).toBeLessThan(0.15);
    expect(used.place).toBeLessThan(3.5);
    expect(good.wins).toBeGreaterThan(0.8);
    expect(good.ahead).toBeGreaterThan(5);
  });
});
