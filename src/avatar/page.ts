// The choice "Wen spielst du?" as a page of the menus: three cards side by side, each with its figure. The highlight is the
// menu's own, so keyboard, controller and mouse work as on every other page (src/ui/menu-shell.ts).
import { dataUrl } from '../core/base';
import { h } from '../ui/dom';
import { ACCENT, INK, LABEL, RIVER, SHEET, land } from '../ui/look';
import { AVATARS, avatar, mixedOrder, type Avatar } from './choice';

export interface AvatarChoice {
  el: HTMLElement;
  open(): void;
  /** The card the highlight goes to: the one that is played, else the first of this time's order. */
  first(): HTMLElement;
}

/** `id`: the choice is there more than once, in the start screen and in the pause menu. `now`: shows which one is played. */
export function avatarChoice(id: string, note: string, pick: (who: Avatar) => void, now = false): AvatarChoice {
  const cards = mixedOrder().map((who) => {
    const { label, figure } = AVATARS[who];
    const img = h('img');
    img.src = dataUrl(`/models/people/portraits/${figure}.webp`);
    img.alt = '';
    img.draggable = false;
    const b = h('button', { id: `${id}-${who}`, class: 'pm-avatar' }, img, h('span', {}, label));
    b.addEventListener('click', () => {
      pick(who);
      mark();
    });
    return { who, b };
  });
  const mark = (): void => cards.forEach(({ who, b }) => b.classList.toggle('on', now && who === avatar()));
  return { el: h('div', {}, h('p', { class: 'pm-avatar-note' }, note), h('div', { class: 'pm-avatars' }, ...cards.map((c) => c.b))), open: mark, first: () => (cards.find(({ who }) => now && who === avatar()) ?? cards[0]!).b };
}

const M = '#ui :is(#start, #pause)';
export const AVATAR_CSS = `
${M} .pm-avatar-note { font-size: 20px; margin: 0 0 14px; }
${M} .pm-avatars { display: grid; grid-template-columns: repeat(3, minmax(0, 250px)); gap: 14px; }
${M} .pm-avatar { box-sizing: border-box; display: flex; flex-direction: column; align-items: center; padding: 12px 6px 12px; border: 3px solid transparent; border-radius: 6px; background: ${land(0.55)}; }
${M} .pm-avatar img { display: block; width: 100%; height: min(36vh, 480px); object-fit: contain; pointer-events: none; }
${M} .pm-avatar span { ${LABEL} font-size: 24px; margin-top: 8px; padding: 2px 16px 3px; border-radius: 99px; white-space: nowrap; }
${M} .pm-avatar:hover { background: ${land(1)}; }
${M} .pm-avatar.on span { background: ${RIVER}; color: ${SHEET}; }
${M} .pm-avatar:focus { border-color: ${ACCENT}; }
${M} .pm-avatar:focus span { background: ${ACCENT}; color: ${INK}; }
@media (max-width: 1180px) { ${M} .pm-avatar span { font-size: 19px; padding: 2px 10px 3px; } }
`;
