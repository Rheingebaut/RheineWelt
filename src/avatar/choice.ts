// Who the player plays: a woman, a man or a non-binary person. Three equal choices; until one is taken nobody is assumed,
// and texts use the form that fits everybody (words.ts). Pure: no page, no three.js.

export type Avatar = 'woman' | 'man' | 'nonbinary';

/** The words on the choice screen and the figure of the people pack. The keys stand in saved games. */
export const AVATARS: Readonly<Record<Avatar, { label: string; figure: string }>> = {
  woman: { label: 'Frau', figure: 'teen_kira' },
  man: { label: 'Mann', figure: 'teen_player' },
  nonbinary: { label: 'Nicht-binär', figure: 'player_alex' },
};

/** Only seen where no choice was made: in tests, and behind the start screen. */
const NOBODY_YET = 'teen_player';

let now: Avatar | null = null;

export const avatar = (): Avatar | null => now;
export function setAvatar(a: Avatar | null): void {
  now = a;
}
export const avatarFigure = (): string => (now ? AVATARS[now].figure : NOBODY_YET);

/** What a saved game holds; anything else counts as "not chosen yet". */
export function cleanAvatar(raw: unknown): Avatar | null {
  const who = (raw as { who?: unknown } | null | undefined)?.who;
  return typeof who === 'string' && Object.hasOwn(AVATARS, who) ? (who as Avatar) : null;
}

/** The three in an order by chance, so that none of them is always first. */
export function mixedOrder(random: () => number = Math.random): Avatar[] {
  const all = Object.keys(AVATARS) as Avatar[];
  for (let i = all.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [all[i], all[k]] = [all[k]!, all[i]!];
  }
  return all;
}
