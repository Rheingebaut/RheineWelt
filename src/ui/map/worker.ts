// Paints the pictures of the maps beside the game (pictures.ts asks, drawing.ts paints).
import { FACE } from '../look';
import { Drawer, type Job, type Picture } from './drawing';
import { unpackLines, unpackMap, type Lines, type PackedMap } from './pack';

/** First the map and the address of the typeface, then houses and pictures in the order they are sent. */
export type Order = { map: PackedMap; face: string } | { houses: Lines } | { job: Job; ticket: number };
export interface Painted {
  ticket: number;
  picture: Picture;
}

const here = self as unknown as { onmessage: ((e: MessageEvent<Order>) => void) | null; postMessage(m: Painted, move: Transferable[]): void; fonts?: FontFaceSet };
let drawer: Drawer | null = null;
let ready: Promise<unknown> = Promise.resolve();

/** Without the typeface the next one of the list serves. */
const loadFace = (url: string): Promise<unknown> =>
  typeof FontFace === 'undefined' ? Promise.resolve() : new FontFace(FACE.replaceAll("'", ''), `url(${url}) format('woff2')`, { weight: '600 900' }).load().then((f) => here.fonts?.add(f), (e: unknown) => console.warn('map: typeface', e));

here.onmessage = ({ data: o }) => {
  if ('map' in o) {
    drawer = new Drawer(unpackMap(o.map));
    ready = loadFace(o.face);
  } else if ('houses' in o) drawer!.addHouses(unpackLines(o.houses));
  else
    void ('round' in o.job ? Promise.resolve() : ready).then(() => { // the small map has no names on it
      const picture = drawer!.paint(o.job);
      here.postMessage({ ticket: o.ticket, picture }, [picture as ImageBitmap]);
    });
};
