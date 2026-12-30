// What the player chose on the page "Bausteine" of the start menu (src/ui/parts-page.ts), and how defaults, choices and the
// address together say which parts are on. Without any browser of its own, so that it can be tested; switches.ts uses it once.
import { recordOf } from './check';
import { readSettings, writeSettings } from './settings';

export type States = Record<string, boolean>;

export interface Address {
  on: string[];
  off: string[];
  /** Exactly these and nothing else; null = the address does not say so. */
  only: string[] | null;
}

/** The free-roam game needs these four, also when a test asks for it alone with ?on=street. */
const STREET_NEEDS = ['blaulicht', 'traffic', 'fullWorld', 'weather'];

/**
 * The parts that are on: the defaults, over them the player's choices, over them the address.
 * A part goes with the one it needs (`needs`), unless the address asks for it by name.
 */
export function settle(defaults: Readonly<States>, needs: Readonly<Partial<Record<string, string>>>, address: Address, choices: Readonly<States> = {}): States {
  const state = { ...defaults };
  const { on, off, only } = address;
  const chosen = only ? {} : choices;
  if (only) for (const name of Object.keys(state)) state[name] = only.includes(name);
  for (const [name, is] of Object.entries(chosen)) if (name in state) state[name] = is;
  for (const name of on) if (name in state) state[name] = true;
  for (const name of off) if (name in state) state[name] = false;
  const pairs = Object.entries(needs);
  for (const [name, other] of pairs) if (off.includes(other!) && !on.includes(name)) state[name] = false;
  // what he turned off takes along what needs it, and what needs that
  const gone = new Set(Object.keys(chosen).filter((name) => !chosen[name] && !on.includes(name)));
  for (let size = -1; size !== gone.size; ) {
    size = gone.size;
    for (const [name, other] of pairs) if (gone.has(other!) && !on.includes(name)) gone.add(name);
  }
  for (const name of gone) if (name in state) state[name] = false;
  if (state.street && !only) for (const name of STREET_NEEDS) if (!off.includes(name) && !gone.has(name)) state[name] = true;
  return state;
}

type Store = Parameters<typeof readSettings>[0];

const differing = (choices: Readonly<Record<string, unknown>>, defaults: Readonly<States>): States =>
  Object.fromEntries(Object.entries(choices).filter((e): e is [string, boolean] => typeof e[1] === 'boolean' && e[0] in defaults && defaults[e[0]] !== e[1]));

/** The stored choices that differ from the default of today: one stored before a default changed may say the same as it now, and is no choice then. */
export const readChoices = (defaults: Readonly<States>, store?: Store): States => differing(recordOf(readSettings(store).switches), defaults);

/** Keeps the choices; those that say the same as the default, or name no switch, are left out. Returns what is stored now. */
export function writeChoices(choices: Readonly<States>, defaults: Readonly<States>, store?: Store): States {
  const kept = differing(choices, defaults);
  writeSettings({ switches: Object.keys(kept).length ? kept : undefined }, store);
  return readChoices(defaults, store);
}
