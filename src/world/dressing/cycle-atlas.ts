// The picture with the words and marks of the cycle signs, drawn once at the start (cycle-signs.ts says where).
import { PX, type CycleBook } from './cycle-signs';

const RED = '#b5131c';
const WHITE = '#f4f4ef';
export const CYCLE_FACE = 'Barlow Semi Condensed';

/** A bicycle in a box 100 wide and 62 high, in lines. */
function bicycle(c: CanvasRenderingContext2D, x: number, y: number, wide: number): void {
  c.save();
  c.translate(x - wide / 2, y - wide * 0.31);
  c.scale(wide / 100, wide / 100);
  c.lineWidth = 6;
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = RED;
  c.beginPath();
  for (const at of [20, 80]) {
    c.moveTo(at + 17, 43);
    c.arc(at, 43, 17, 0, 2 * Math.PI);
  }
  // frame, saddle and handlebar
  c.moveTo(20, 43); c.lineTo(48, 43); c.lineTo(36, 16); c.lineTo(20, 43);
  c.moveTo(48, 43); c.lineTo(70, 18); c.lineTo(36, 18);
  c.moveTo(80, 43); c.lineTo(66, 6); c.lineTo(76, 6);
  c.moveTo(36, 18); c.lineTo(33, 8); c.moveTo(27, 8); c.lineTo(41, 8);
  c.stroke();
  c.restore();
}

/** An arrow with its point up, `turn` radians clockwise. */
function arrow(c: CanvasRenderingContext2D, x: number, y: number, long: number, turn: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(long / 100, long / 100);
  c.fillStyle = RED;
  c.beginPath();
  for (const [i, [u, v]] of [[0, -50], [34, -8], [12, -8], [12, 50], [-12, 50], [-12, -8], [-34, -8]].entries()) c[i ? 'lineTo' : 'moveTo'](u!, v!);
  c.fill();
  c.restore();
}

function words(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, room: number, align: CanvasTextAlign): void {
  c.font = `600 ${size}px '${CYCLE_FACE}', Arial, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = RED;
  c.fillText(text, x, y, room);
}

export function drawCycleAtlas(book: CycleBook): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = book.size;
  const c = canvas.getContext('2d')!;
  for (const [cell, [, , u0, v0, u1, v1]] of Object.entries(book.cells)) {
    const [x, y, w, h] = [Math.round(u0 * canvas.width), Math.round(v0 * canvas.height), Math.round((u1 - u0) * canvas.width), Math.round((v1 - v0) * canvas.height)];
    const [, kind, ...rest] = cell.split(':');
    const text = rest.join(':');
    // the ground runs on round the cell, so that smaller levels of the picture do not turn dark
    c.fillStyle = kind === 'red' ? RED : WHITE;
    c.fillRect(x - 4, y - 4, w + 8, h + 8);
    c.save();
    c.translate(x, y);
    if (kind === 'name') words(c, text, 0.03 * PX, h / 2 + 1, 0.085 * PX, w - 0.04 * PX, 'left');
    else if (kind === 'km') words(c, text, w - 0.01 * PX, h / 2 + 1, 0.075 * PX, w - 0.02 * PX, 'right');
    else if (kind === 'arrow') arrow(c, w / 2, h / 2, h * 0.78, text === 'l' ? -Math.PI / 2 : Math.PI / 2);
    else if (kind === 'small') bicycle(c, w / 2, h / 2, w * 0.7);
    else if (kind === 'number' || kind === 'node') {
      const r = Math.min(w, h) * (kind === 'node' ? 0.42 : 0.44);
      c.strokeStyle = RED;
      c.lineWidth = r * 0.16;
      c.beginPath();
      c.arc(w / 2, h / 2, r, 0, 2 * Math.PI);
      c.stroke();
      words(c, text, w / 2, h / 2 + r * 0.06, r * 1.25, r * 1.5, 'center');
    } else if (kind === 'route') {
      c.strokeStyle = RED;
      c.lineWidth = 2;
      c.strokeRect(2, 2, w - 4, h - 4);
      words(c, text, w / 2, h / 2 + 1, 0.055 * PX, w - 12, 'center');
    } else if (kind === 'way' || kind === 'bike') {
      c.strokeStyle = RED;
      c.lineWidth = 3;
      c.strokeRect(5, 5, w - 10, h - 10);
      if (kind === 'bike') bicycle(c, w / 2, h / 2, w * 0.66);
      else {
        bicycle(c, w / 2, h * 0.3, w * 0.62);
        arrow(c, w / 2, h * 0.69, h * 0.42, text === 'left' ? -Math.PI / 2 : text === 'right' ? Math.PI / 2 : 0);
      }
    }
    c.restore();
  }
  return canvas;
}
