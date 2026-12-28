// The boards of the region: one file each in content/history/boards/, the titles in content/history/awards.json.
import titles from '@region/content/history/awards.json';
import type { Award, Board } from './rules';

export const BOARDS: readonly Board[] = Object.values(import.meta.glob<Board>('@region/content/history/boards/*.json', { eager: true, import: 'default' })).sort((a, b) => a.id.localeCompare(b.id));
export const AWARDS = titles.awards as readonly Award[];
/** After so many quiet boards one line stands in the phone. */
export const QUIET = { at: titles.quietAt, line: titles.quiet };
