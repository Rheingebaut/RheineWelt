// Words of motorway direction boards that are wrong in a baked world. The words are painted into the pictures of the
// world, so a region may bring a picture of its own with the right faces (`content/motorway/signs.json` and its
// pages): a board is named by its place and width, and gets the other face. A square whose file says `words` was baked
// with the rules of tools/bake/motorway/roadside/words.py and is left as it is.
import type { RoadsideTile } from './roadside';

export interface SignWords {
  pages: string[];
  signs: { at: [number, number]; was: number; page: number; size: [number, number]; uv: number[] }[];
}

/** Marks a picture in `faces` that is not one of the world's. */
export const OWN_PICTURE = 'own:';

const FILES = import.meta.glob<SignWords>('@region/content/motorway/signs.json', { eager: true, import: 'default' });
const PICTURES = import.meta.glob<string>('@region/content/motorway/*.webp', { eager: true, query: '?url', import: 'default' });

const url = (name: string): string | undefined => Object.entries(PICTURES).find(([path]) => path.endsWith(`/${name}`))?.[1];

export function signWords(words: SignWords | undefined = Object.values(FILES)[0], picture: (name: string) => string | undefined = url): (tile: RoadsideTile) => RoadsideTile {
  const byPlace = new Map(words?.signs.map((s) => [`${s.at[0]},${s.at[1]}`, s]));
  return (tile) => {
    if (tile.words) return tile;
    const faces = [...tile.faces];
    const signs = tile.signs.map((sign) => {
      const fix = byPlace.get(`${sign.x},${sign.z}`);
      const [, middle, w, h] = sign.face as [number, number, number, number];
      if (!fix || Math.abs(fix.was - w) > 0.02) return sign;
      const src = picture(words!.pages[fix.page]!);
      if (!src) return sign;
      let page = faces.indexOf(OWN_PICTURE + src);
      if (page < 0) page = faces.push(OWN_PICTURE + src) - 1;
      const [width, height] = fix.size;
      // the lower edge stays where it was; posts reach to the new upper edge
      const grown = height - h;
      return { ...sign, face: [page, middle + grown / 2, width, height, ...fix.uv], posts: sign.posts.map(([x, high, r]): [number, number, number] => [x, high + grown, r]) };
    });
    return { ...tile, faces, signs };
  };
}
