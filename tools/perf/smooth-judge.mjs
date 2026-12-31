// The judging of `pnpm smooth`, without a browser: numbers of two runs in, verdicts out. Tested in smooth-judge.test.mjs.
import { readFileSync } from 'node:fs';

export const BUDGETS = JSON.parse(readFileSync(new URL('./smooth-budgets.json', import.meta.url), 'utf8'));

/** The better one of several rides, number by number; errors are never forgiven, and "never" (null) loses against any value. */
export function better(rides, numbers = BUDGETS.numbers) {
  return Object.fromEntries([...new Set(rides.flatMap(Object.keys))].map((k) => {
    const all = rides.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
    if (!all.length) return [k, null];
    return [k, k === 'errors' || numbers[k]?.good === 'more' ? Math.max(...all) : Math.min(...all)];
  }));
}

/** Several rides as one result: `rides` and `ends` keep what each of them gave. */
export const join = (runs) => ({
  ...runs[0], rides: runs.length, busyBefore: Math.max(...runs.map((r) => r.busyBefore)),
  scenes: Object.fromEntries(Object.entries(runs[0].scenes).map(([id, first]) => {
    // a ride in which this scene broke counts only if it broke in all of them
    const whole = runs.map((r) => r.scenes[id]).filter((s) => !s.end.startsWith('failed'));
    const list = whole.length ? whole : [first];
    return [id, { ...list[0], busy: Math.max(...list.map((s) => s.busy)), ends: list.map((s) => s.end), faults: list.flatMap((s) => s.faults), numbers: better(list.map((s) => s.numbers)), rides: list.map((s) => s.numbers) }];
  })),
});

/** Was the machine free enough, before and during the scene, for its times to count? */
export function isQuiet(run, scene, quiet = BUDGETS.quiet) {
  const { emptyPage, processors } = run.machine;
  const room = (processors * quiet.busyShare) / 100;
  return emptyPage.perSecond >= quiet.emptyPagePerSecond && emptyPage.longest <= quiet.emptyPageLongest && run.busyBefore <= room && scene.busy <= room;
}

/**
 * Every number of every scene with its verdict: `PASS`, `WORSE` (than the reference, beyond the noise and beyond each of its rides), `OVER` (a fixed limit),
 * `better`, `not judged, …`, `new` (nothing to compare with). `limits`: by scene, from the region's list of scenes.
 */
export function judge(now, reference, { budgets = BUDGETS, limits = {} } = {}) {
  const rows = [];
  const sameMachine = !!reference && reference.machine.name === now.machine.name && reference.machine.gpu === now.machine.gpu;
  for (const [id, scene] of Object.entries(now.scenes)) {
    const old = reference?.scenes[id];
    const quiet = isQuiet(now, scene, budgets.quiet);
    const oldQuiet = !!old && isQuiet(reference, old, budgets.quiet);
    for (const [key, rule] of Object.entries(budgets.numbers)) {
      if (!(key in scene.numbers)) continue;
      const value = scene.numbers[key];
      const was = old?.numbers[key];
      const sign = rule.good === 'more' ? -1 : 1;
      const limit = limits[id]?.[key] ?? rule.limit;
      const row = { scene: id, title: scene.title, key, name: rule.title, kind: rule.kind, was: was ?? null, now: value, difference: value === null || was === null || was === undefined ? null : Math.round((value - was) * 100) / 100 };
      const beyond = value === null || (limit !== undefined && sign * (value - limit) > 0);
      if (rule.kind === 'note') row.verdict = 'only reported';
      else if (rule.kind === 'time' && !quiet) row.verdict = 'not judged, machine busy';
      else if (beyond) row.verdict = value === null ? 'NEVER' : 'OVER';
      else if (was === undefined || was === null) row.verdict = 'new';
      else if (rule.kind === 'time' && !sameMachine) row.verdict = 'not judged, other machine';
      else if (rule.kind === 'time' && !oldQuiet) row.verdict = 'not judged, reference from a busy machine';
      else {
        const noise = Math.max(rule.plus, (Math.abs(was) * rule.share) / 100);
        const worse = sign * (value - was);
        // the reference's own rides differ too: what one of them showed as well is no step back
        const shown = (old.rides ?? []).some((r) => r[key] !== null && r[key] !== undefined && sign * (value - r[key]) <= 0);
        row.verdict = worse > noise + 1e-9 && !shown ? 'WORSE' : worse < -noise ? 'better' : 'PASS';
      }
      row.fails = ['WORSE', 'OVER', 'NEVER'].includes(row.verdict);
      rows.push(row);
    }
  }
  return rows;
}

/** Scenes that did not play as planned: their numbers are of something else. */
export const unplayed = (run, reference) =>
  Object.entries(run.scenes).flatMap(([id, s]) => {
    const broken = s.ends?.find((e) => e.startsWith('failed'));
    if (broken) return [`${s.title}: ${broken}`];
    const was = reference?.scenes[id]?.metres;
    return was > 50 && Math.abs(s.metres - was) > 0.25 * was ? [`${s.title}: ${s.metres} m driven, ${was} m in the reference`] : [];
  });
