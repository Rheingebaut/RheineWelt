// The page "Bausteine": defaults, the player's choices and the address together; the German texts; what it lists.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SETTINGS_KEY, readSettings, writeSettings } from '../../src/core/settings';
import { readChoices, settle, writeChoices, type Address } from '../../src/core/switch-choice';
import { SWITCH_GROUPS, SWITCH_TEXTS } from '../../src/core/switch-texts';
import { asPlayer, switchDefaults, switchNeeds, switchStates, withChoices } from '../../src/core/switches';
import { findParts, textOf } from '../../src/ui/parts-page';

const memory = (at: Record<string, string> = {}) => ({ getItem: (k: string) => at[k] ?? null, setItem: (k: string, v: string) => void (at[k] = v) });
const address = (a: Partial<Address> = {}): Address => ({ on: [], off: [], only: null, ...a });
const DEFAULTS = { kit: true, signs: true, plates: true, tool: false, trains: true };
const NEEDS = { signs: 'kit', plates: 'signs' };
const states = (a: Partial<Address>, choices = {}) => settle(DEFAULTS, NEEDS, address(a), choices);

describe('which parts are on', () => {
  it('the defaults, without choice and address', () => expect(states({})).toEqual(DEFAULTS));
  it('a choice lies over the default, both ways, and what needs a part goes with it', () => {
    expect(states({}, { trains: false, tool: true })).toEqual({ ...DEFAULTS, trains: false, tool: true });
    expect(states({}, { kit: false })).toMatchObject({ kit: false, signs: false, plates: false, trains: true });
  });
  it('the address wins over the choice', () => {
    expect(states({ on: ['trains'] }, { trains: false }).trains).toBe(true);
    expect(states({ off: ['tool'] }, { tool: true }).tool).toBe(false);
    expect(states({ on: ['kit'] }, { kit: false })).toEqual(DEFAULTS);
    expect(states({ on: ['signs'] }, { kit: false })).toMatchObject({ kit: false, signs: true });
    expect(states({ only: ['signs'] }, { trains: true, signs: false })).toEqual({ kit: false, signs: true, plates: false, tool: false, trains: false });
  });
  it('the address alone works as before: one step, and by name nothing goes along', () => {
    expect(states({ off: ['kit'] })).toMatchObject({ kit: false, signs: false, plates: true });
    expect(states({ off: ['kit'], on: ['signs'] }).signs).toBe(true);
  });
  it('the free-roam game brings its four parts, unless the player or the address turned one off', () => {
    const d = { street: true, blaulicht: false, traffic: false, fullWorld: false, weather: false };
    expect(settle(d, {}, address())).toEqual({ street: true, blaulicht: true, traffic: true, fullWorld: true, weather: true });
    expect(settle(d, {}, address({ off: ['traffic'] }), { weather: false })).toMatchObject({ traffic: false, weather: false, blaulicht: true });
    expect(settle(d, {}, address({ on: ['weather'] }), { weather: false }).weather).toBe(true);
  });
  it('a name that is no switch any more does nothing', () => expect(states({ on: ['gone'] }, { old: true })).toEqual(DEFAULTS));
  it('tests keep their lean defaults and never read a choice', () => {
    expect(asPlayer).toBe(false);
    expect(Object.keys(switchDefaults).filter((id) => switchDefaults[id]).sort()).toEqual(['boxKiosk', 'mapJump', 'worldSounds']);
    expect(switchStates()).toEqual(switchDefaults);
    expect(withChoices({ worldSounds: false, traffic: true })).toEqual(switchDefaults);
  });
});

describe('the stored choices', () => {
  it('stand beside the other settings, and only what differs from the default is kept', () => {
    const store = memory();
    writeSettings({ quality: 'low' }, store);
    expect(writeChoices({ trains: false, kit: true, gone: true }, DEFAULTS, store)).toEqual({ trains: false });
    expect(readSettings(store)).toEqual({ quality: 'low', switches: { trains: false } });
    writeChoices({}, DEFAULTS, store);
    expect(readSettings(store)).toEqual({ quality: 'low' });
  });
  it('an old or broken entry counts as no choice', () => {
    for (const raw of ['{}', '{"quality":"high"}', '{"switches":[true]}', '{"switches":"x"}', 'nonsense']) expect(readChoices(DEFAULTS, memory({ [SETTINGS_KEY]: raw })), raw).toEqual({});
    expect(readChoices(DEFAULTS, memory({ [SETTINGS_KEY]: '{"switches":{"kit":false,"signs":"yes","gone":true}}' }))).toEqual({ kit: false });
  });
  it('a choice that became the default is no longer marked as changed, and goes with the next one', () => {
    const store = memory({ [SETTINGS_KEY]: '{"switches":{"tool":false,"trains":false}}' }); // stored while `tool` was on by default
    expect(readChoices(DEFAULTS, store)).toEqual({ trains: false });
    writeChoices({ ...readChoices(DEFAULTS, store), kit: false }, DEFAULTS, store);
    expect(readSettings(store)).toEqual({ switches: { trains: false, kit: false } });
  });
});

describe('the texts', () => {
  const ids = Object.keys(switchDefaults);
  it('every switch has its German text in src/core/switch-texts.ts, and no text is left over', () => {
    expect(ids.filter((id) => !SWITCH_TEXTS[id]), 'switches without a text').toEqual([]);
    expect(Object.keys(SWITCH_TEXTS).filter((id) => !(id in switchDefaults)), 'texts without a switch').toEqual([]);
  });
  it('have a heading, a name of their own and a short line, and name only switches that exist', () => {
    const names = Object.values(SWITCH_TEXTS).map((t) => t.name);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    for (const [id, t] of Object.entries(SWITCH_TEXTS)) {
      expect(SWITCH_GROUPS, id).toContain(t.group);
      expect(t.name.length, id).toBeLessThan(36);
      expect(t.line.length, id).toBeLessThan(90);
      for (const other of t.needs ?? []) expect(ids, id).toContain(other);
    }
  });
  it('tools are hidden; what is off for players too is behind "Alle zeigen", or its line says that it is unfinished', () => {
    expect(ids.filter((id) => textOf(id).settings === 'hidden').sort()).toEqual(['perf', 'tileLoading']);
    const code = readFileSync('src/core/switches.ts', 'utf8');
    for (const [, id] of code.matchAll(/^ {2}(\w+): false,/gm)) if (textOf(id!).settings === 'player') expect(textOf(id!).line, id).toMatch(/\(noch in Arbeit\)$/);
  });
  it('what a player sees does not need a part that is hidden', () => {
    for (const id of ids) for (const other of [switchNeeds(id), ...(textOf(id).needs ?? [])]) if (other) expect(textOf(other).settings, `${id} needs ${other}`).not.toBe('hidden');
  });
});

describe('the list on the page', () => {
  const ids = Object.keys(switchDefaults);
  const listed = (search: string, all = false) => findParts(ids, search, all).groups.flatMap(([, list]) => list);
  it('shows the players’ parts first, all but the tools with "Alle zeigen"', () => {
    expect(listed('')).toContain('tramWires');
    expect(listed('')).not.toContain('fullWorld');
    expect(listed('', true).length).toBe(ids.length - 2);
  });
  it('finds by name, line and id, without regard to capitals and dots, and says what it holds back', () => {
    expect(listed('OBERLEIT')).toEqual(['tramWires', 'railWires']);
    expect(listed('tramwires')).toEqual(['tramWires']);
    expect(listed('baume winter')).toEqual(['winterTrees']);
    expect(findParts(ids, 'ganze stadt', false)).toMatchObject({ groups: [], more: 1 });
    expect(listed('zzz', true)).toEqual([]);
  });
  it('a switch without a text shows by its id', () => {
    expect(findParts(['brandNew'], '', true).groups).toEqual([['Technik', ['brandNew']]]);
    expect(findParts(['brandNew'], '', false).more).toBe(1);
    expect(textOf('brandNew').name).toBe('brandNew');
  });
});
