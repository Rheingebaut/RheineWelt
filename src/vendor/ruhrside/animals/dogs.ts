// The eight dogs: how often each is met, its size and the colours of its coat, taken over from ruhrside.com.
import { KINDS } from './beasts';

export const DOGS: Readonly<Record<string, { share: number; leg: number; coats: readonly string[] }>> = {
  labrador: { share: 0.19, leg: 0.42, coats: ['#ffffff', '#1c1a1c', '#5c3524', '#dc9a68'] },
  shepherd: { share: 0.13, leg: 0.46, coats: ['#ffffff', '#f3e2cf', '#c9c6c2'] },
  dachshund: { share: 0.15, leg: 0.178, coats: ['#ffffff', '#b98f78', '#4a3a36'] },
  russell: { share: 0.15, leg: 0.222, coats: ['#ffffff'] },
  frenchie: { share: 0.12, leg: 0.226, coats: ['#ffffff', '#4b4340', '#a39a98'] },
  golden: { share: 0.09, leg: 0.425, coats: ['#ffffff', '#fff1d8', '#dfb48c'] },
  collie: { share: 0.08, leg: 0.385, coats: ['#ffffff'] },
  doodle: { share: 0.09, leg: 0.37, coats: ['#ffffff', '#2b2523', '#fff4e6', '#7d5440'] },
};

/** The breed for a number 0 … 1. */
export function breedFor(luck: number): string {
  for (const [breed, d] of Object.entries(DOGS)) if ((luck -= d.share) < 0) return breed;
  return 'labrador';
}

// In parks they roam as a herd does; how fast and how shy is this game's.
for (const [breed, { leg, coats }] of Object.entries(DOGS)) {
  KINDS[breed] = { r: 0.1 + leg * 0.2, leg, long: leg * 1.4, far: 24, walk: 0.6 + leg, run: 3 + leg * 5, fear: 0, likes: 7, dog: true, tints: coats, second: ['#ffffff', 0] };
}
