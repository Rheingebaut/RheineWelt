/** Packs the car files ruhrside_cars.py made (EXT_meshopt_compression: about a third of the size, decoded while loading).
 *  node tools/vendor/pack_cars.mjs <work folder> <target folder>
 *  meshoptimizer comes with three's type package; nothing has to be installed for it. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('../../', import.meta.url).pathname;
const { MeshoptEncoder: pack } = await import(pathToFileURL(join(ROOT, 'node_modules/.pnpm/node_modules/meshoptimizer/index.js')).href);
await pack.ready;
const [work, target] = process.argv.slice(2);
mkdirSync(target, { recursive: true });

/** A quarter of a millimetre: round numbers pack well. */
const STEP = 4096;

for (const name of readdirSync(work).filter((f) => f.endsWith('.glb')).sort()) {
  const b = readFileSync(join(work, name));
  const n = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  const bin = b.subarray(28 + n);
  const bytes = (view) => Uint8Array.from(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength));
  const views = [];
  const chunks = [];
  let at = 0;
  let open = 0;
  const put = (data) => {
    const from = at;
    chunks.push(Buffer.from(data), Buffer.alloc((4 - (data.length % 4)) % 4));
    at += data.length + ((4 - (data.length % 4)) % 4);
    return from;
  };
  const add = (packed, view, count, stride, mode) => {
    views.push({
      buffer: 1, byteOffset: open, byteLength: count * stride, target: view.target, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: put(packed), byteLength: packed.length, byteStride: stride, count, mode } },
    });
    open += (count * stride + 3) & ~3;
    return views.length - 1;
  };
  for (const { primitives } of g.meshes) for (const p of primitives) {
    const index = g.accessors[p.indices];
    const raw = bytes(g.bufferViews[index.bufferView]);
    const old = index.componentType === 5125 ? new Uint32Array(raw.buffer) : Uint32Array.from(new Uint16Array(raw.buffer));
    const [order, count] = pack.reorderMesh(old, true, false);
    // reorderMesh has already put the new numbers into `old`
    const wide = count > 65535;
    const now = wide ? old : Uint16Array.from(old);
    index.componentType = wide ? 5125 : 5123;
    index.bufferView = add(pack.encodeGltfBuffer(new Uint8Array(now.buffer), now.length, wide ? 4 : 2, 'TRIANGLES'), { target: 34963 }, now.length, wide ? 4 : 2, 'TRIANGLES');
    for (const [kind, i] of Object.entries(p.attributes)) {
      const a = g.accessors[i];
      const view = g.bufferViews[a.bufferView];
      const from = bytes(view);
      const stride = view.byteStride;
      const to = new Uint8Array(count * stride);
      for (let k = 0; k < order.length; k++) if (order[k] !== 0xffffffff) to.set(from.subarray(k * stride, (k + 1) * stride), order[k] * stride);
      if (kind === 'POSITION') {
        const f = new Float32Array(to.buffer);
        for (let k = 0; k < f.length; k++) f[k] = Math.round(f[k] * STEP) / STEP;
        a.min = [0, 1, 2].map((c) => f.reduce((m, v, k) => (k % 3 === c ? Math.min(m, v) : m), Infinity));
        a.max = [0, 1, 2].map((c) => f.reduce((m, v, k) => (k % 3 === c ? Math.max(m, v) : m), -Infinity));
      }
      a.count = count;
      a.bufferView = add(pack.encodeGltfBuffer(to, count, stride, 'ATTRIBUTES'), view, count, stride, 'ATTRIBUTES');
    }
  }
  for (const image of g.images ?? []) {
    const data = bytes(g.bufferViews[image.bufferView]);
    views.push({ buffer: 0, byteOffset: put(data), byteLength: data.length });
    image.bufferView = views.length - 1;
  }
  g.bufferViews = views;
  g.buffers = [{ byteLength: at }, { byteLength: open, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  for (const list of ['extensionsUsed', 'extensionsRequired']) g[list].push('EXT_meshopt_compression');
  let text = Buffer.from(JSON.stringify(g));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const data = Buffer.concat(chunks);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + data.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.write('JSON', 16);
  const middle = Buffer.alloc(8);
  middle.writeUInt32LE(data.length, 0);
  middle.write('BIN\0', 4);
  writeFileSync(join(target, name), Buffer.concat([head, text, middle, data]));
  console.log(name.padEnd(28), `${(b.length / 1024).toFixed(0)} -> ${((28 + text.length + data.length) / 1024).toFixed(0)} kB`);
}
