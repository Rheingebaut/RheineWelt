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
${M}:has(figure) { width: min(980px, 94%); }
${M} .note figure { float: right; width: 42%; margin: 12px 0 10px 26px; }
${M} .note img { display: block; width: 100%; max-height: 46vh; object-fit: contain; }
${M} .note figcaption { margin-top: 7px; font: 500 14px/1.35 ${FONT}; color: ${QUIET}; }
${M} .row .detail { color: inherit; opacity: 0.72; }
/* sources to open: small lines at the foot, the site's name beside the label */
${M} .row[data-id^="history-link-"] { min-height: 0; padding-top: 3px; padding-bottom: 3px; }
${M} .row[data-id^="history-link-"] .what { display: flex; gap: 8px; align-items: baseline; }
${M} .row[data-id^="history-link-"] .label { font: 500 14px/1.3 ${FONT}; }
${M} .row[data-id^="history-link-"] .detail { font: 500 12px/1.3 ${FONT}; }
${M} .row[data-id="history-link-0"] { margin-top: 6px; }
${M} .row[data-id^="history-link-"]:last-child { margin-bottom: 10px; }
@media (max-height: 820px) {
${M} .head .title { font-size: 28px; }
${M} .note li { margin-bottom: 7px; font-size: 17px; line-height: 1.34; }
${M} .note li:last-child { margin-top: 8px; font-size: 13px; }
}
${M} .rows { flex: none; overflow: hidden; margin-top: 10px; padding: 0 22px; }
${M} .rows::after { display: none; }
${M} .row.on::before { background: ${ACCENT}; }
${M} .keys { color: ${QUIET}; }
${M} .keys kbd { background: ${INK}; color: ${LAND}; }
`;

export function cardOf(b: Board, close: () => void, done: () => void): MenuSpec {
  const from = `Quellen: ${b.sources.join('. ')}.`;
  const { more } = b;
  const host = (url: string): string => new URL(url).hostname.replace(/^www\./, '');
  const links = b.links ?? [];
  return {
    id: CARD_ID,
    title: b.title,
    note: [b.when, ...b.text, from].join('\n'),
    verb: more || links.length ? 'wählen' : 'weiter',
    // „Weiter“ stands first, so that pressing the key twice never leaves the game
    rows: () => [
      { id: 'history-close', label: 'Weiter', detail: '', enabled: true, run: close },
      ...(more ? [{ id: 'history-more', label: `Mehr erfahren: ${more.label}`, detail: host(more.url), enabled: true, run: () => visit(more.url) }] : []),
      ...links.map((l, i) => ({ id: `history-link-${i}`, label: l.label, detail: host(l.url), enabled: true, run: () => visit(l.url) })),
    ],
    onClose: done,
  };
}

/** Opens the page in a new tab that knows nothing of the game. */
function visit(url: string): void {
  Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener noreferrer' }).click();
}

/** Puts the picture with its caption into the open card; the list menu itself shows text only. */
export function hang(picture: NonNullable<Board['picture']>, src: string): void {
  const note = document.querySelector(`#menu[data-menu="${CARD_ID}"] .note`);
  if (!note || note.querySelector('figure')) return;
  const figure = document.createElement('figure');
  const img = Object.assign(document.createElement('img'), { src, alt: picture.caption });
  const caption = Object.assign(document.createElement('figcaption'), { textContent: `${picture.caption} Bild: ${picture.credit}` });
  figure.append(img, caption);
  note.prepend(figure);
}
