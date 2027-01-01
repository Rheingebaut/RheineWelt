// Settings of the start menu, "Bausteine": every switch of src/core/switches.ts, by itself, with the words of switch-texts.ts.
// A choice is stored at once and counts after a reload, because the switches are read once, before the world is loaded.
// No saving first: on the start screen no game is running. docs/dev/switches.md
import { readChoices, writeChoices, type States } from '../core/switch-choice';
import { SWITCH_GROUPS, SWITCH_TEXTS, type SwitchGroup, type SwitchText } from '../core/switch-texts';
import { fixedByAddress, switchDefaults, switchNeeds, switchesAtStart, withChoices } from '../core/switches';
import { h, show } from './dom';

/** A switch nobody has written a text for yet still shows, by its id. */
export const textOf = (id: string): SwitchText => SWITCH_TEXTS[id] ?? { name: id, line: 'Noch ohne Beschreibung.', group: 'Technik', settings: 'expert' };

export interface Found {
  groups: [SwitchGroup, string[]][];
  /** Found too, but only shown with "Alle zeigen". */
  more: number;
}

const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** The switches for the page: by heading, those with all words of the search. */
export function findParts(ids: readonly string[], search: string, all: boolean): Found {
  const words = plain(search).split(/\s+/).filter(Boolean);
  let more = 0;
  const found = ids.filter((id) => {
    const t = textOf(id);
    if (t.settings === 'hidden') return false;
    const text = plain(`${t.name} ${t.line} ${t.group} ${id}`);
    if (!words.every((w) => text.includes(w))) return false;
    if (t.settings === 'player' || all) return true;
    more++;
    return false;
  });
  const byName = (a: string, b: string): number => textOf(a).name.localeCompare(textOf(b).name, 'de');
  return { groups: SWITCH_GROUPS.map((g): [SwitchGroup, string[]] => [g, found.filter((id) => textOf(id).group === g).sort(byName)]).filter(([, list]) => list.length > 0), more };
}

const nameOf = (id: string): string => `„${textOf(id).name}“`;

export function partsPanel(reload: () => void = () => location.reload()): { el: HTMLElement; open(): void } {
  const ids = Object.keys(switchDefaults);
  const opened = new Set<SwitchGroup>();
  let all = false;
  let choices: States = {};
  let after: States = {};

  const button = (id: string, text: string, run: () => void): HTMLButtonElement => {
    const b = h('button', { id, class: 'pm-choice' }, h('span', {}, text));
    b.addEventListener('click', run);
    return b;
  };
  const search = h('input', { id: 'parts-search' });
  search.type = 'search';
  search.placeholder = 'Suchen, zum Beispiel Bahn';
  search.setAttribute('aria-label', 'Bausteine suchen');
  search.autocomplete = 'off';
  search.addEventListener('input', () => draw());
  // the letters are for the field: W, A, S, D, E and P are keys of the menu, others of the radio
  search.addEventListener('keydown', (e) => !['ArrowUp', 'ArrowDown', 'Escape'].includes(e.code) && e.stopPropagation());
  const more = button('parts-all', 'Alle zeigen', () => {
    all = !all;
    draw();
  });
  const reset = button('parts-reset', 'Alles auf Standard', () => store({}));
  const waiting = h('span');
  const wait = h('div', { id: 'parts-waiting', class: 'pm-waiting' }, waiting, button('parts-reload', 'Neu laden', reload));
  const said = h('p', { id: 'parts-said', class: 'pm-hint' });
  said.setAttribute('role', 'status');
  const warning = h('p', { id: 'parts-warning', class: 'pm-hint' }, 'Jetzt siehst du auch technische und noch nicht fertig geprüfte Bausteine. Manche machen das Spiel langsam oder nehmen ihm etwas weg. Mit „Alles auf Standard“ ist alles wieder wie vorher.');
  const list = h('div', { class: 'pm-parts' });
  const el = h('div', {}, h('p', {}, 'Hier schaltest du Teile des Spiels an und aus. Ruckelt es, schalte etwas ab. Änderungen gelten, wenn das Spiel neu geladen ist.'), h('div', { class: 'pm-choices' }, search, more, reset), warning, said, list, wait);

  function store(next: States): void {
    choices = writeChoices(next, switchDefaults);
    const kept = Object.keys(next).every((id) => switchDefaults[id] === next[id] || choices[id] === next[id]);
    draw(kept ? '' : 'Dein Browser speichert nichts. Die Änderung geht nicht.');
  }

  /** Why it stands as it does and cannot be changed here; '' = it can. */
  function held(id: string): string {
    if (fixedByAddress(id)) return 'Steht in der Adresszeile fest.';
    const other = switchNeeds(id);
    return other && !after[other] && !after[id] ? `Geht nur zusammen mit ${nameOf(other)}.` : '';
  }

  function row(id: string): HTMLElement {
    const t = textOf(id);
    const on = after[id] === true;
    const changed = id in choices;
    const missing = held(id) ? undefined : t.needs?.find((other) => after[other] === false);
    const notes = [held(id), on && missing ? `Wirkt nur zusammen mit ${nameOf(missing)}.` : '', t.warn ?? ''].filter(Boolean);
    const b = h(
      'button', { id: `part-${id}`, class: `pm-row${changed ? ' on' : ''}` },
      h('span', { class: 'pm-main' }, h('b', {}, t.name), h('small', {}, t.line), ...notes.map((n) => h('small', { class: 'pm-warn' }, n))),
      h('span', { class: `pm-state${on ? '' : ' off'}` }, on ? 'An' : 'Aus', ...(changed ? [h('small', {}, 'geändert')] : [])),
    );
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(on));
    b.addEventListener('click', () => {
      const why = held(id);
      if (why) return draw(`${nameOf(id)}: ${why}`);
      store({ ...choices, [id]: !on });
    });
    if (!changed) return h('div', { class: 'pm-part' }, b);
    const back = button(`part-back-${id}`, 'Standard', () => store(Object.fromEntries(Object.entries(choices).filter(([k]) => k !== id))));
    back.setAttribute('aria-label', `${t.name} auf Standard`);
    return h('div', { class: 'pm-part' }, b, back);
  }

  function draw(say = ''): void {
    const focus = el.contains(document.activeElement) ? document.activeElement!.id : '';
    after = withChoices(choices);
    const found = findParts(ids, search.value, all);
    const searching = search.value.trim() !== '';
    list.replaceChildren(
      ...found.groups.flatMap(([group, parts]) => {
        const isOpen = searching || opened.has(group);
        const off = parts.filter((id) => !after[id]).length;
        const head = h('button', { id: `parts-${SWITCH_GROUPS.indexOf(group)}`, class: 'pm-row pm-group' }, h('span', { class: 'pm-main' }, h('b', {}, group)), h('span', {}, `${parts.length - off} von ${parts.length} an`));
        head.setAttribute('aria-expanded', String(isOpen));
        head.addEventListener('click', () => {
          if (searching) return;
          if (!opened.delete(group)) opened.add(group);
          draw();
        });
        return [head, ...(isOpen ? parts.map(row) : [])];
      }),
    );
    const none = found.groups.length ? '' : 'Nichts gefunden.';
    const hint = searching && found.more ? `${found.more} weitere unter „Alle zeigen“.` : '';
    said.textContent = say || [none, hint].filter(Boolean).join(' ');
    show(said, said.textContent !== '');
    show(warning, all);
    more.classList.toggle('on', all);
    more.setAttribute('aria-pressed', String(all));
    reset.disabled = Object.keys(choices).length === 0;
    const n = ids.filter((id) => after[id] !== switchesAtStart[id]).length;
    waiting.textContent = n === 1 ? 'Eine Änderung wartet aufs Neuladen.' : `${n} Änderungen warten aufs Neuladen.`;
    show(wait, n > 0);
    // a row is made anew; the button that is gone hands the highlight to its row
    if (focus && document.activeElement?.id !== focus) (document.getElementById(focus) ?? document.getElementById(focus.replace('part-back-', 'part-')) ?? search).focus({ preventScroll: true });
    if (focus === 'parts-reset' && reset.disabled) search.focus({ preventScroll: true });
  }

  return {
    el,
    open: () => {
      choices = readChoices(switchDefaults);
      draw();
    },
  };
}
