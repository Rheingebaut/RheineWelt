// The reading card: the game's one list menu with one row, dressed as a quiet page (src/ui/menu.ts splits a note into its
// first line and a list; here every line is a paragraph).
import type { MenuSpec } from '../menu';
import { ACCENT, FONT, INK, LAND, QUIET, SHEET } from '../../ui/look';
import type { Board } from './rules';

export const CARD_ID = 'history-board';
const M = `#ui #hud #menu[data-menu="${CARD_ID}"]`;

export const CARD_CSS = `
${M} { width: min(680px, 92%); max-height: 90%; padding: 30px 0 18px; background: ${SHEET}; color: ${INK}; }
${M} > * { padding-left: 40px; padding-right: 40px; }
${M} .balance { display: none; }
${M} .head .title { font-size: 34px; line-height: 1.1; }
${M} .note { margin: 10px 0 0; font: 600 17px/1.3 ${FONT}; color: ${QUIET}; overflow-y: auto; min-height: 0; }
${M} .note ol { margin: 12px 0 0; }
${M} .note li { display: block; margin: 0 0 11px; padding: 0; background: none; color: ${INK}; font: 500 20px/1.42 ${FONT}; white-space: normal; }
${M} .note li::before { content: none; }
${M} .note li:last-child { margin: 16px 0 0; font-size: 15px; line-height: 1.35; color: ${QUIET}; }
${M} .rows { flex: none; overflow: hidden; margin-top: 10px; padding: 0 22px; }
${M} .rows::after { display: none; }
${M} .row.on::before { background: ${ACCENT}; }
${M} .keys { color: ${QUIET}; }
${M} .keys kbd { background: ${INK}; color: ${LAND}; }
`;

export function cardOf(b: Board, close: () => void, done: () => void): MenuSpec {
  const from = `Quellen: ${b.sources.join('. ')}.${b.review === 'draft' ? ' Entwurf, noch nicht geprüft.' : ''}`;
  return {
    id: CARD_ID,
    title: b.title,
    note: [b.when, ...b.text, from].join('\n'),
    verb: 'weiter',
    rows: () => [{ id: 'history-close', label: 'Weiter', detail: '', enabled: true, run: close }],
    onClose: done,
  };
}
