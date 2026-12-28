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

/** The distance, right-aligned at (x, y): the part after the comma is smaller. */
function distance(c: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  const [whole, part] = text.split(',');
  const small = part === undefined ? '' : `,${part}`;
  words(c, small, x, y + 0.01 * PX, 0.068 * PX, 0.07 * PX, 'right');
  const narrow = small ? Math.min(c.measureText(small).width, 0.07 * PX) : 0;
  words(c, whole!, x - narrow, y, 0.092 * PX, 0.11 * PX, 'right');
}

export function drawCycleAtlas(book: CycleBook): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = book.size;
  const c = canvas.getContext('2d')!;
  for (const [cell, [, , u0, v0, u1, v1]] of Object.entries(book.cells)) {
    const [x, y, w, h] = [Math.round(u0 * canvas.width), Math.round(v0 * canvas.height), Math.round((u1 - u0) * canvas.width), Math.round((v1 - v0) * canvas.height)];
    const [, kind, ...rest] = cell.split(':');
    const text = rest.join(':');
    const insert = kind === 'route' ? (book.inserts[text] ?? [text.split(/[ -]/)[0]!.slice(0, 8), '#4a5560']) : null;
    const ground = insert ? insert[1] : kind === 'next' ? RED : kind === 'rim' ? '#c3c7c9' : kind === 'clamp' ? '#8c9194' : WHITE;
    c.save();
    // the ground runs on round the cell, so that smaller levels of the picture do not turn dark; a frame is clear inside
    if (kind !== 'frame') {
      c.fillStyle = ground;
      c.fillRect(x - 4, y - 4, w + 8, h + 8);
    }
    c.translate(x, y);
    if (kind === 'name') words(c, text, 0.02 * PX, h / 2 + 1, 0.095 * PX, w - 0.03 * PX, 'left');
    else if (kind === 'km') distance(c, text, w - 0.03 * PX, h / 2 + 1);
    else if (kind === 'frame') {
      c.strokeStyle = RED;
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(3.5, 3.5, w - 7, h - 7, 0.02 * PX);
      c.stroke();
    } else if (kind === 'end') {
      // the red point of the arrow at the outer edge, the bicycle inside it
      const at = (u: number): number => (text === 'l' ? u * w : (1 - u) * w);
      c.strokeStyle = RED;
      c.lineWidth = 0.028 * PX;
      c.lineJoin = 'miter';
      c.beginPath();
      c.moveTo(at(0.4), h * 0.13);
      c.lineTo(at(0.13), h / 2);
      c.lineTo(at(0.4), h * 0.87);
      c.stroke();
      bicycle(c, at(0.68), h / 2, w * 0.46);
    } else if (kind === 'next' || insert) {
      c.strokeStyle = c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if (kind === 'next') {
        c.lineWidth = 3;
        c.beginPath();
        c.arc(w / 2, h / 2, w * 0.36, 0, 2 * Math.PI);
        c.stroke();
      }
      const lines = insert ? insert[0].split('\n') : [text];
      const size = kind === 'next' ? w * 0.48 : lines.length > 1 ? w * 0.3 : w * 0.38;
      c.font = `600 ${size}px '${CYCLE_FACE}', Arial, sans-serif`;
      for (const [i, line] of lines.entries()) c.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size + 1, w - 6);
      c.strokeStyle = '#d8dbdc';
      c.lineWidth = 2;
      c.strokeRect(1, 1, w - 2, h - 2);
    } else if (kind === 'node') {
      const r = Math.min(w, h) * 0.42;
      c.strokeStyle = RED;
      c.lineWidth = r * 0.16;
      c.beginPath();
      c.arc(w / 2, h / 2, r, 0, 2 * Math.PI);
      c.stroke();
      words(c, text, w / 2, h / 2 + r * 0.06, r * 1.25, r * 1.5, 'center');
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
