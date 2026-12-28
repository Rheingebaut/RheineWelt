// Works out the shapes of the clouds beside the game: they take some tenths of a second.
import { read, serve } from '../../../world/files';
import { flatNoise, pieceOf, puffs } from './shapes';

export interface ShapesRequest { ticket: number; url: string }
export interface ShapesAnswer {
  ticket: number;
  error?: string;
  puffs?: Uint8Array<ArrayBuffer>;
  noise?: Uint8Array<ArrayBuffer>;
  piece?: Uint8Array<ArrayBuffer>;
}

serve<ShapesRequest, ShapesAnswer>(
  async ({ ticket, url }) => {
    const packed = (await read(url)).body!.pipeThrough(new DecompressionStream('gzip'));
    const file = new Uint8Array(await new Response(packed).arrayBuffer());
    return { ticket, puffs: puffs(), noise: flatNoise(), piece: pieceOf(file) };
  },
  (a) => [a.puffs, a.noise, a.piece],
);
