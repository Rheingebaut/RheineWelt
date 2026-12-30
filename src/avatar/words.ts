// Words that speak of the player. Most texts say "du" and need nothing. Where a word has a gender, a text holds three forms
// in the order woman, man, everybody else:   "Umdrehen, {Mädche|Jung|Kind}."   The third is also used while nobody has chosen.
// It has to be a word people really say, not a mixture of the other two; if there is none, the sentence is worded anew.
import { avatar } from './choice';

export function form(woman: string, man: string, neutral: string): string {
  const who = avatar();
  return who === 'woman' ? woman : who === 'man' ? man : neutral;
}

/** Fills the forms in a text; marks without a bar, such as {interact}, stay. */
export const worded = (text: string): string => text.replace(/\{([^{}|]*)\|([^{}|]*)\|([^{}|]*)\}/g, (_, w: string, m: string, n: string) => form(w, m, n));
