// node --test tools/perf/smooth-judge.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { better, judge, unplayed } from './smooth-judge.mjs';

const machine = { name: 'A', gpu: 'a', processors: 10, emptyPage: { perSecond: 60, longest: 18 } };
const run = (numbers, more = {}) => ({ machine, busyBefore: 0.3, scenes: { ride: { title: 'A ride', metres: 1000, busy: 0.5, numbers } }, ...more });
const verdict = (now, was, options) => Object.fromEntries(judge(now, was, options).map((r) => [r.key, r.verdict]));
const base = { over50: 4, programs: 0, callsMiddle: 1000, underWhole: 100, errors: 0 };

test('the same again passes, noise passes, more than noise does not', () => {
  assert.deepEqual(new Set(Object.values(verdict(run(base), run(base)))), new Set(['PASS']));
  assert.equal(verdict(run({ ...base, callsMiddle: 1090 }), run(base)).callsMiddle, 'PASS');
  assert.equal(verdict(run({ ...base, callsMiddle: 1200 }), run(base)).callsMiddle, 'WORSE');
  assert.equal(verdict(run({ ...base, underWhole: 90 }), run(base)).underWhole, 'WORSE');
  assert.equal(verdict(run({ ...base, over50: 30 }), run(base)).over50, 'WORSE');
});

test('what one of the rides of the reference showed as well is not worse', () => {
  const was = run(base);
  was.scenes.ride.rides = [base, { ...base, over50: 200 }];
  assert.equal(verdict(run({ ...base, over50: 200 }), was).over50, 'PASS');
  assert.equal(verdict(run({ ...base, over50: 201 }), was).over50, 'WORSE');
});

test('on a busy or another machine times are not judged, counters are', () => {
  const now = { ...base, over50: 300, programs: 9 };
  const busy = verdict(run(now, { busyBefore: 6 }), run(base));
  assert.match(busy.over50, /not judged, machine busy/);
  assert.equal(busy.programs, 'WORSE');
  assert.match(verdict(run(now, { machine: { ...machine, name: 'B' } }), run(base)).over50, /other machine/);
  assert.match(verdict(run(now), run(base, { busyBefore: 6 })).over50, /reference from a busy machine/);
});

test('fixed limits hold without a reference', () => {
  assert.equal(verdict(run({ ...base, errors: 1 }), null).errors, 'OVER');
  assert.equal(verdict(run(base), null).callsMiddle, 'new');
  assert.equal(verdict(run(base), null, { limits: { ride: { callsMiddle: 900 } } }).callsMiddle, 'OVER');
  assert.equal(verdict(run({ wholeSeconds: null }), null).wholeSeconds, 'NEVER');
});

test('of two rides the better one counts, but no error is lost', () => {
  assert.deepEqual(better([{ over50: 9, underWhole: 80, errors: 0 }, { over50: 4, underWhole: 95, errors: 2 }]), { over50: 4, underWhole: 95, errors: 2 });
});

test('a ride that got stuck is no result', () => {
  const stuck = run(base);
  stuck.scenes.ride.metres = 300;
  assert.equal(unplayed(stuck, run(base)).length, 1);
  assert.equal(unplayed(run(base), run(base)).length, 0);
});
