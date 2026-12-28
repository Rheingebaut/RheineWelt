// Draws the skins of papier-mâché figures beside the game: one takes half a second to two seconds.
import { sculpt, type Sculpture } from './sculpt';

const answer = self.postMessage.bind(self) as (message: unknown, transfer: Transferable[]) => void;
self.onmessage = ({ data }: MessageEvent<{ id: number; figure: Sculpture; cell: number }>) => {
  const skin = sculpt(data.figure, data.cell);
  answer({ id: data.id, skin }, [skin.position.buffer, skin.normal.buffer, skin.color.buffer, skin.index.buffer]);
};
