// An 8-bit grey PNG (`surface.png`) as its numbers, for the join tools: a browser reads it through a canvas.
import { inflateSync } from 'node:zlib';

export function grayPng(file) {
  if (file.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let at = 8;
  let width = 0;
  let height = 0;
  const data = [];
  while (at < file.length) {
    const n = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const from = at + 8;
    if (type === 'IHDR') {
      [width, height] = [file.readUInt32BE(from), file.readUInt32BE(from + 4)];
      const [depth, colour, , , interlace] = file.subarray(from + 8, from + 13);
      if (depth !== 8 || colour !== 0 || interlace !== 0) throw new Error(`PNG of depth ${depth}, colour ${colour}: only 8-bit grey without interlacing`);
    }
    if (type === 'IDAT') data.push(file.subarray(from, from + n));
    at = from + n + 4;
  }
  const raw = inflateSync(Buffer.concat(data));
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (width + 1)];
    for (let x = 0; x < width; x++) {
      const k = y * width + x;
      const a = x ? out[k - 1] : 0;
      const b = y ? out[k - width] : 0;
      const c = x && y ? out[k - width - 1] : 0;
      let guess = 0;
      if (filter === 1) guess = a;
      else if (filter === 2) guess = b;
      else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) {
        const q = a + b - c;
        const [da, db, dc] = [Math.abs(q - a), Math.abs(q - b), Math.abs(q - c)];
        guess = da <= db && da <= dc ? a : db <= dc ? b : c;
      }
      out[k] = raw[y * (width + 1) + 1 + x] + guess;
    }
  }
  return { width, height, data: out };
}
