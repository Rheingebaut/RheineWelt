// The calendar at work with the game's real clock: other days, events that begin and end, the clock that waits.
import { beforeEach, describe, expect, it } from 'vitest';
import { createEvents } from '../../src/core/events';
import { SaveService } from '../../src/core/save';
import { setSwitch } from '../../src/core/switches';
import { createCalendar, type CalendarControl } from '../../src/game/calendar/calendar';
import { numberOf } from '../../src/game/calendar/dates';
import { filled } from '../../src/game/calendar/events';
import type { EventRun } from '../../src/game/calendar';
import { Clock } from '../../src/game/street/clock';
import { bareOn, followYear } from '../../src/world/season';
import type { MenuSpec } from '../../src/game/menu';

const list = [
  filled({ id: 'abend', title: 'Abend', text: 'Musik.', days: ['2006-01-14'], hours: [20, 23], place: [1000, 0], radius: 100, minutes: 12, part: 'evening', weather: 'fair' }),
  filled({ id: 'ohne', title: 'Ohne', text: 'Nichts.', days: ['2006-01-15'], hours: [12, 13], place: [0, 0], part: 'missing', weather: 'fair' }),
];

let clock: Clock;
let calendar: CalendarControl;
let me = { x: 0, z: 0 };
let why: string | null = null;
let seen: string[];
let run: EventRun | null;
let menu: MenuSpec | null;
let ways: { x: number; z: number }[];
let days: string[];
/** How often the maps were told that their marks have changed. */
let tells: number;
/** Whether the trees stand bare, as the game last dressed them. */
let bare: boolean;

let night: () => void;

/** Seconds of play, as the game does them. */
const play = (seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.5) (clock.update(0.5, false), calendar.update(0.5));
};

beforeEach(() => {
  setSwitch('calendar', true);
  clock = new Clock();
  [me, why, seen, run, menu, ways, days] = [{ x: 0, z: 0 }, null, [], null, null, [], []];
  tells = 0;
  const events = createEvents();
  followYear(events, () => clock.date(), (d, now) => now && (bare = bareOn(d)));
  night = () => events.emit('look.preset', { preset: 'night', clock: true });
  events.on('waypoint.ask', (w) => ways.push(w));
  events.on('calendar.day', (d) => days.push(`${d.day} ${d.season} ${d.jumped}`));
  calendar = createCalendar({
    events, save: new SaveService(null), list, position: () => me, commit: () => {}, tellMarks: () => void tells++,
    street: { clock, goTo: (d, h) => clock.goTo(d, h), bound: () => why },
    openList: (m) => ((menu = m), true), closeList: () => (menu = null),
  })!;
  calendar.register('evening', { begin: (r) => (seen.push(`begin ${r.phase}`), (run = r)), end: () => void seen.push('end') });
});

describe('the trees', () => {
  it('follow a date the player chooses, at once: a day of the sheet and each of the four seasons', () => {
    expect(bare).toBe(true);
    for (const [day, hour, want] of [['2006-07-15', 18, false], ['2007-01-15', 13, true], ['2006-06-01', 3, false], ['2005-12-25', 14, true]] as const) {
      expect(calendar.goTo(day, hour)).toBeNull();
      expect([calendar.today(), bare], day).toEqual([day, want]);
    }
    for (const [season, want] of [['summer', false], ['winter', true], ['spring', false], ['winter', true], ['autumn', false]] as const) {
      expect(calendar.goToSeason(season)).toBeNull();
      expect(bare, season).toBe(want);
    }
  });
  it('wait for nightfall when only the clock was turned: what a test does with `clock.seconds`, no player can', () => {
    clock.seconds = 200 * 1800;
    play(1);
    expect([clock.date().month, bare]).toEqual([7, true]);
    night();
    expect(bare).toBe(false);
  });
});

describe('the marks for the maps', () => {
  const picture = (): void => calendar.update(1 / 60);
  it('are told in the very next picture after a jump, a new part and a part that goes', () => {
    calendar.goTo('2006-01-13', 12);
    picture();
    expect([tells, calendar.marks()]).toEqual([0, []]);
    picture();
    calendar.goTo('2006-01-14', 12);
    picture();
    expect([tells, calendar.marks().map((m) => m.id)]).toEqual([1, ['event-abend']]);
    picture();
    const off = calendar.register('missing', { begin: () => {}, end: () => {} });
    calendar.goTo('2006-01-15', 12.5);
    picture();
    expect([tells, calendar.marks().map((m) => m.id)]).toEqual([2, ['event-ohne']]);
    picture();
    off();
    picture();
    expect([tells, calendar.marks()]).toEqual([3, []]);
  });
  it('follow the clock within a second of play', () => {
    calendar.goTo('2006-01-14', 23.99);
    picture();
    const before = tells;
    clock.seconds += 2 * 1800 / 24 * 3;
    for (let i = 0; i < 61; i++) picture();
    expect([tells - before, calendar.marks()]).toEqual([1, []]);
  });
  it('are worked out about once a second, not in every picture', () => {
    calendar.goTo('2006-01-14', 12);
    let asked = 0;
    const own = clock.date.bind(clock);
    clock.date = () => (asked++, own());
    picture();
    asked = 0;
    for (let i = 0; i < 60; i++) picture();
    const usual = asked;
    // `look` and the day ask in each picture; the marks once more, in one of them
    expect(usual).toBeLessThanOrEqual(60 * 2 + 2);
  });
});

describe('another day', () => {
  it('keeps the hour, and the seconds of play only go on', () => {
    for (const from of [0, 400, 1000, 1500, 1799, 5000]) {
      for (const [day, hour] of [['2005-01-01', 0], ['2005-07-15', 13.99], ['2006-02-27', 14], ['2006-12-31', 23.5]] as const) {
        clock.seconds = from;
        clock.shift = 0;
        clock.goTo(numberOf(day)!, hour);
        const d = clock.date();
        expect([calendar.today(), Math.abs(d.hour + d.minute / 60 - hour) < 0.05], `${day} ${hour} from ${from}`).toEqual([day, true]);
        expect(clock.seconds).toBeGreaterThanOrEqual(from);
        expect(clock.seconds).toBeLessThan(from + 2 * 1800);
      }
    }
  });
  it('has the sun of its season', () => {
    calendar.goTo('2005-07-15', 13);
    const summer = clock.sun().elevation;
    calendar.goTo('2006-01-15', 13);
    expect(summer).toBeGreaterThan(55);
    expect(clock.sun().elevation).toBeLessThan(20);
  });
  it('is chosen by season too, the next one ahead, and told to the others', () => {
    expect(calendar.goToSeason('summer')).toBeNull();
    expect(calendar.date()).toMatchObject({ day: 15, month: 7, year: 2006, hour: 14 });
    expect(days).toEqual(['2006-07-15 summer true']);
    for (const [season, day] of [['autumn', '2006-10-20'], ['winter', '2007-01-15'], ['spring', '2007-05-05'], ['winter', '2008-01-15']] as const) {
      expect(calendar.goToSeason(season)).toBeNull();
      expect(calendar.today()).toBe(day);
    }
  });
  it('has the weather its event asks for, counted from the first day of the clock, and only if the event can be shown', () => {
    for (const from of [0, 5000]) {
      clock.seconds = from;
      calendar.force('2006-01-14', 12);
      const today = Math.floor(clock.hours() / 24);
      expect(calendar.sky(today)).toEqual({ state: 'fair', until: 24 });
      expect(calendar.sky(today - 1)).toBeNull();
      expect(calendar.sky(today + 1)).toBeNull(); // the part of that day's event is not there
    }
  });
  it('is refused outside the range and while something runs', () => {
    expect(calendar.goTo('2004-12-31')).toMatch(/Kalender/);
    expect(calendar.goTo('2007-01-01')).toMatch(/Kalender/);
    why = 'Erst das Rennen zu Ende fahren.';
    expect(calendar.goTo('2006-01-01')).toBe(why);
    expect(calendar.today()).toBe('2005-12-25');
  });
});

describe('an event of the town', () => {
  it('without its part is offered nowhere', () => {
    expect(calendar.events().map((e) => e.id)).toEqual(['abend']);
    expect(calendar.offer('ohne')).toBe(false);
    expect(calendar.visit('ohne')).not.toBeNull();
  });
  it('waits for the player after a jump, and then lasts as long as its file says', () => {
    expect(calendar.visit('abend')).toBeNull();
    expect(ways).toEqual([{ x: 1000, z: 0 }]);
    play(300);
    expect(calendar.date()).toMatchObject({ day: 14, month: 1, hour: 19, minute: 30 });
    expect(seen).toEqual(['begin before']);
    me = { x: 1000, z: 50 };
    let on = 0;
    for (let t = 0; t < 3600 && !seen.includes('end'); t += 0.5) {
      play(0.5);
      if (calendar.isOn('abend')) on += 0.5;
    }
    expect(on / 60).toBeGreaterThan(11);
    expect(on / 60).toBeLessThan(13);
    expect(run!.share).toBe(1);
    expect(calendar.run('abend')).toBeNull();
    play(1);
    expect(clock.rate).toBe(1);
  });
  it('does not hold the clock for ever', () => {
    calendar.visit('abend');
    play(21 * 60);
    expect(clock.rate).toBe(1);
  });
  it('is taken down when the player goes to another day', () => {
    calendar.force('2006-01-14', 21);
    play(1);
    expect(seen).toEqual(['begin on']);
    calendar.goTo('2006-05-01');
    expect(seen).toEqual(['begin on', 'end']);
  });
  it('is offered with a list that jumps there', () => {
    expect(calendar.offer('abend')).toBe(true);
    expect(menu!.note).toContain('Samstag, 14. Januar 2006, 20 Uhr');
    menu!.rows()[0]!.run();
    expect([menu, calendar.today()]).toEqual([null, '2006-01-14']);
  });
  it('whose part fails is off, and the game goes on', () => {
    calendar.register('evening', { begin: () => { throw new Error('no stage'); }, end: () => {} });
    calendar.force('2006-01-14', 21);
    expect(() => play(2)).not.toThrow();
    expect(calendar.events()).toEqual([]);
  });
});
