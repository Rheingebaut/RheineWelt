// What counts for the history boards: which was found and read, which title that earns. Pure, tested in tests/unit/history.test.ts.

export interface Board {
  /** Stays for good: saved games hold it. The file is called the same. */
  id: string;
  title: string;
  /** The year or years, as the card shows them. */
  when: string;
  x: number;
  z: number;
  /** Compass degrees the board faces. */
  to: number;
  /** Paragraphs, German, 60 to 120 words together. */
  text: string[];
  sources: string[];
  /** 'draft' until a person has checked text and sources; a mark for us, the player sees nothing of it. */
  review: 'draft' | 'checked';
  /** A place of persecution or remembrance: darker board, no title, no money, no sound. */
  quiet?: boolean;
  /** Metres round a quiet board in which nothing scores or pays (switch `quietPlaces`); ZONE when not given. */
  zone?: number;
  /** Why it does not stand yet (its part of the town is not built). It is not placed and not counted. */
  waits?: string;
  /** One historical picture of the place, a file in content/history/pictures/. */
  picture?: { file: string; caption: string; credit: string };
  /** The institution's own page on this place, opened in a new tab. */
  more?: { label: string; url: string };
  /** Sources the reader can open, each a row under the card: where a number is disputed, the pages that give it. */
  links?: { label: string; url: string }[];
}

export interface Award {
  id: string;
  at: number | 'all';
  title: string;
  cents: number;
}

export interface HistoryRecord {
  found: string[];
  read: string[];
  /** Titles already given, so that none is paid twice, also when boards are added later. */
  awards: string[];
}

/** Metres at which a board can be read, and at which it has been found and goes on the map. */
export const REACH = 2.6;
export const FOUND = 35;
export const ZONE = 5;

/** Whose pages a board may link to. */
const HOSTS = ['duesseldorf.de', 'erinnerungsort-duesseldorf.de', 'landtag.nrw.de', 'kuladig.de', 'lvr.de', 'ns-gedenkstaetten.de', 'gedenkbuch-duesseldorf.de'];

function institution(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' && HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`));
}

/** Where a sentence ends: not after the day of a date or a short form. */
const BETWEEN = /(?<=[.!?][“”"]?)(?<!\b(?:\d{1,2}|Dr|St|bzw)\.)\s+(?=[„(]?[A-ZÄÖÜ0-9])/;

/**
 * The longest run of whole sentences from the start that `fits` says yes to, as paragraphs; `whole` when nothing is
 * left over. The slab never ends in the middle of a sentence.
 */
export function wholeSentences(paragraphs: readonly string[], fits: (some: string[], whole: boolean) => boolean): { text: string[]; whole: boolean } {
  const parts = paragraphs.map((p) => p.split(BETWEEN));
  const all = parts.reduce((n, p) => n + p.length, 0);
  for (let n = all; n > 0; n--) {
    let left = n;
    const text = parts.flatMap((p) => {
      const some = p.slice(0, Math.max(0, left));
      left -= p.length;
      return some.length ? [some.join(' ')] : [];
    });
    if (fits(text, n === all)) return { text, whole: n === all };
  }
  return { text: [], whole: all === 0 };
}

/** Faults in the content, one line each. */
export function faults(b: Board): string[] {
  const out: string[] = [];
  const words = b.text.join(' ').split(/\s+/).length;
  if (!/^[a-z0-9-]+$/.test(b.id)) out.push('id');
  if (!b.title || !b.when) out.push('title or when');
  if (![b.x, b.z, b.to].every(Number.isFinite)) out.push('position');
  if (words < 60 || words > 120) out.push(`${words} words`);
  if (b.text.some((t) => !t.trim() || t.includes('\n'))) out.push('paragraph');
  if (!b.sources.length) out.push('no source');
  if (b.zone !== undefined && (!b.quiet || !(b.zone > 0))) out.push('zone');
  if (b.review !== 'draft' && b.review !== 'checked') out.push('review');
  const { picture: p, more } = b;
  if (p && !/^[a-z0-9-]+\.jpg$/.test(p.file)) out.push('picture file');
  if (p && !/\b(1[6-9]|20)\d\d\b/.test(p.caption)) out.push('picture caption without a year');
  // public domain, CC0 or CC BY only; share-alike does not get in
  if (p && !/\b(gemeinfrei|CC0|CC BY [1-4]\.\d)/.test(p.credit)) out.push('picture licence');
  if (more && (!more.label || !institution(more.url))) out.push('more');
  if (b.links?.some((l) => !l.label || !institution(l.url))) out.push('links');
  return out;
}

const words = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string'))] : []);

/** From the save; ids this version does not know are kept. */
export function readRecord(raw: unknown): HistoryRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { found: words(r.found), read: words(r.read), awards: words(r.awards) };
}

export function nearest(boards: readonly Board[], x: number, z: number, within: number): Board | null {
  let [best, at]: [Board | null, number] = [null, within];
  for (const b of boards) {
    const d = Math.hypot(b.x - x, b.z - z);
    if (d <= at) [best, at] = [b, d];
  }
  return best;
}

/** The quiet board whose zone holds this point, or null. */
export function zoneAt(boards: readonly Board[], x: number, z: number): Board | null {
  return boards.find((b) => b.quiet && !b.waits && Math.hypot(b.x - x, b.z - z) <= (b.zone ?? ZONE)) ?? null;
}

/** Read boards of one sort, and how many there are. */
export function tally(boards: readonly Board[], r: HistoryRecord, quiet = false): { read: number; of: number } {
  const own = boards.filter((b) => !b.waits && !!b.quiet === quiet);
  return { read: own.filter((b) => r.read.includes(b.id)).length, of: own.length };
}

/** Notes that a board was read. Returns the titles this earns, each only once. */
export function noteRead(boards: readonly Board[], awards: readonly Award[], r: HistoryRecord, id: string): Award[] {
  if (!r.found.includes(id)) r.found.push(id);
  if (r.read.includes(id)) return [];
  r.read.push(id);
  if (boards.find((b) => b.id === id)?.quiet) return [];
  const { read, of } = tally(boards, r);
  const won = awards.filter((a) => !r.awards.includes(a.id) && read >= (a.at === 'all' ? of : a.at));
  r.awards.push(...won.map((a) => a.id));
  return won;
}

/** The highest title so far. */
export function titleOf(awards: readonly Award[], r: HistoryRecord): string | null {
  return awards.filter((a) => r.awards.includes(a.id)).at(-1)?.title ?? null;
}
