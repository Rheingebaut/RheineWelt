// Paints the squares of the website's map with the game's `Drawer`, beside the page.
import { FACE } from '../../src/ui/look';
import { Drawer, type Job, type Picture } from '../../src/ui/map/drawing';
import type { Line, MapData } from '../../src/ui/map/data';
import { zoomOf } from '../../src/ui/map/levels';
import { decode } from './format';

export type Order = { far: ArrayBuffer; farTo: number; body: ArrayBuffer; face: string } | { job: Job; ticket: number };
export interface Painted {
  ticket: number;
  picture: Picture;
}

const here = self as unknown as { onmessage: ((e: MessageEvent<Order>) => void) | null; postMessage(m: Painted, move: Transferable[]): void; fonts?: FontFaceSet };
let far: Promise<Drawer> | null = null;
let near: Promise<Drawer> | null = null;
let farTo = 0;

const unpack = async (packed: ArrayBuffer): Promise<MapData> =>
  decode(new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));

function nearDrawer(map: MapData): Drawer {
  const made = new Drawer({ ...map, blocks: [] });
  // in squares, so that a picture touches only the houses near it
  const squares = new Map<string, Line[]>();
  for (const b of map.blocks) {
    const key = `${Math.floor(b[0]! / 2000)} ${Math.floor(b[1]! / 2000)}`;
    if (!squares.has(key)) squares.set(key, []);
    squares.get(key)!.push(b);
  }
  for (const houses of squares.values()) made.addHouses(houses);
  return made;
}

/** An error in a promise does not reach the page by itself; this one does, and the page goes back to its picture. */
const giveUp = (e: unknown): void => void setTimeout(() => {
  throw e;
});

here.onmessage = ({ data: o }) => {
  if ('body' in o) {
    farTo = o.farTo;
    const face = new FontFace(FACE.replaceAll("'", ''), `url(${o.face}) format('woff2')`, { weight: '600 900' }).load().then((f) => here.fonts?.add(f), (e: unknown) => console.warn('map: typeface', e));
    far = face.then(() => unpack(o.far)).then((map) => new Drawer(map));
    // once the first view stands
    near = far.then(() => new Promise((done) => setTimeout(done, 300))).then(() => unpack(o.body)).then(nearDrawer);
  } else {
    void ('square' in o.job && zoomOf(o.job.square.level) <= farTo ? far : near)!.then((drawer) => {
      const picture = drawer.paint(o.job);
      here.postMessage({ ticket: o.ticket, picture }, [picture as ImageBitmap]);
    }).catch(giveUp);
  }
};
