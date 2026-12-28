// Makes public/vendor/ruhrside/jet/jet.glb (source and permission: src/vendor/ruhrside/README.md). The jet has no model file
// there: the site builds it in code. This runs that builder once, in Node, and writes what comes out.
//
//   node tools/vendor/jet_body.mjs <folder with a copy of the site's scripts> public/vendor/ruhrside/jet/jet.glb
//
// It runs third-party code: give it a throw-away copy of the scripts, and on macOS start it under `sandbox-exec` with the
// network and all writes outside the two folders denied. The copy gets a package.json and one export line added.
//
// Out: the hull, glass and engine faces, and every moving part as a node of its own with its pivot, axis and full swing
// (extras). Metres, facing -z, y = 0 under the tyres. Their surface kinds become three materials with the colour in the
// points. Left out: the layer of printed warnings and lettering, the boarding ladder, small fittings on moving parts.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [dir, out] = process.argv.slice(2).map((p) => path.resolve(p));
if (!out) throw new Error('usage: jet_body.mjs <scripts> <out.glb>');

// ---- as much of a browser as their scripts touch while they load
const anything = () => {
  const own = new Map();
  return new Proxy(function () {}, {
    get(_, k) {
      if (own.has(k)) return own.get(k);
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      own.set(k, anything());
      return own.get(k);
    },
    set: (_, k, v) => (own.set(k, v), true),
    apply: anything,
    construct: anything,
    has: () => true,
  });
};
const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: () => null, length: 0, clear: () => m.clear() };
};
const later = globalThis.setTimeout;
let ticks = 0;
for (const k of ['window', 'document', 'self', 'HTMLElement', 'HTMLCanvasElement', 'Image', 'ImageBitmap', 'OffscreenCanvas', 'Worker', 'Audio', 'AudioContext', 'Path2D', 'FontFace', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'customElements', 'history', 'screen', 'indexedDB', 'caches', 'DOMParser', 'KeyboardEvent', 'PointerEvent', 'CSS']) define(k, anything());
define('navigator', { userAgent: 'node', platform: '', language: 'en', languages: ['en'], hardwareConcurrency: 4, deviceMemory: 8, maxTouchPoints: 0, getGamepads: () => [] });
define('location', new URL('http://localhost/play/'));
define('localStorage', store());
define('sessionStorage', store());
define('fetch', async () => Promise.reject(new Error('offline')));
define('setTimeout', (f, ms, ...a) => (ticks++ < 2000 && (ms ?? 0) <= 50 ? later(f, 0, ...a) : 0));
define('setInterval', () => 0);
for (const k of ['addEventListener', 'removeEventListener']) define(k, () => {});
define('requestAnimationFrame', () => 0);
define('matchMedia', () => ({ matches: false, addEventListener() {} }));
define('getComputedStyle', anything);
define('innerWidth', 1280);
define('innerHeight', 720);
define('devicePixelRatio', 1);
const say = process.stdout.write.bind(process.stdout);
console.log = console.error = console.warn = () => {};
process.on('unhandledRejection', () => {});

// ---- their builder
const file = fs.readdirSync(dir).find((f) => /^lamps-.{8}\.js$/.test(f));
if (!file) throw new Error(`no lamps-*.js in ${dir}`);
fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
// `ePi(type)` builds one aircraft and returns its shapes; the name is that of the snapshot the README names
if (!fs.readFileSync(path.join(dir, file), 'utf8').includes('export{ePi as __build}')) fs.appendFileSync(path.join(dir, file), '\n;export{ePi as __build};\n');
const built = (await import(pathToFileURL(path.join(dir, file)).href)).__build('jet');

// ---- into this game's frame and materials
/** Their surface kinds (`aAccent` = 2 * kind, + 1 where the livery colour goes). */
const PAINT = new Set([0, 1, 2]);
const METAL = new Set([3, 10, 11]);
const HOT = [0.09, 0.066, 0.048]; // their shader colours the nozzle
const linear = (hex) => [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2);
const LIVERY = linear(0x1f4e8c);

/** Triangles [from, to) of one of their shapes, sorted by material into `into`: name -> corners. */
function sort(g, into, name, to = Infinity) {
  const [p, n, c, a] = ['position', 'normal', 'color', 'aAccent'].map((k) => g.attributes[k].array);
  const corners = Math.min(p.length / 3, to * 3);
  for (let i = 0; i < corners; i += 3) {
    const kind = a[i] >> 1;
    const list = (into[name ?? (PAINT.has(kind) ? 'paint' : METAL.has(kind) ? 'metal' : 'matte')] ??= []);
    for (let v = i; v < i + 3; v++) {
      // the game's glass has a tint of its own
      const colour = name === 'glass' ? [1, 1, 1] : kind === 10 ? HOT : [0, 1, 2].map((k) => c[v * 3 + k] * (a[v] & 1 ? LIVERY[k] : 1));
      // turned half round: theirs faces +z
      list.push([-p[v * 3], p[v * 3 + 1], -p[v * 3 + 2], -n[v * 3], n[v * 3 + 1], -n[v * 3 + 2], ...colour]);
    }
  }
}

const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] };
const chunks = [];
let length = 0;
function view(array, target) {
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, target });
  const pad = (4 - (bytes.length % 4)) % 4;
  chunks.push(bytes, Buffer.alloc(pad));
  length += bytes.length + pad;
  return json.bufferViews.length - 1;
}
const accessor = (array, type, componentType, count, more = {}, target = 34962) => json.accessors.push({ bufferView: view(array, target), componentType, count, type, ...more }) - 1;

/** A node with one mesh, its corners welded; `at` = where its points count from. */
function node(name, corners, at = [0, 0, 0], extras) {
  const seen = new Map();
  const points = [];
  const index = new Uint32Array(corners.length);
  corners.forEach((v, i) => {
    const local = [v[0] - at[0], v[1] - at[1], v[2] - at[2]];
    const normal = [v[3], v[4], v[5]].map((x) => Math.max(-127, Math.min(127, Math.round(x * 127))));
    const colour = [v[6], v[7], v[8]].map((x) => Math.max(0, Math.min(255, Math.round(x * 255))));
    const key = `${local.map((x) => Math.round(x * 1000))} ${normal} ${colour}`;
    let j = seen.get(key);
    if (j === undefined) seen.set(key, (j = points.push({ local, normal, colour }) - 1));
    index[i] = j;
  });
  const count = points.length;
  const position = new Float32Array(count * 3);
  const normal = new Int8Array(count * 4);
  const colour = new Uint8Array(count * 4);
  points.forEach((p, i) => {
    position.set(p.local, i * 3);
    normal.set(p.normal, i * 4);
    colour.set([...p.colour, 255], i * 4);
  });
  const min = [0, 1, 2].map((k) => points.reduce((m, p) => Math.min(m, Math.fround(p.local[k])), Infinity));
  const max = [0, 1, 2].map((k) => points.reduce((m, p) => Math.max(m, Math.fround(p.local[k])), -Infinity));
  const attributes = {
    POSITION: accessor(position, 'VEC3', 5126, count, { min, max }),
    NORMAL: accessor(normal, 'VEC3', 5120, count, { normalized: true }),
    COLOR_0: accessor(colour, 'VEC4', 5121, count, { normalized: true }),
  };
  json.bufferViews[json.accessors[attributes.NORMAL].bufferView].byteStride = 4;
  const indices = accessor(count > 65535 ? index : Uint16Array.from(index), 'SCALAR', count > 65535 ? 5125 : 5123, index.length, {}, 34963);
  json.meshes.push({ primitives: [{ attributes, indices }] });
  json.scenes[0].nodes.push(json.nodes.push({ name, mesh: json.meshes.length - 1, translation: at, ...(extras && { extras }) }) - 1);
}

const MOVES = new Set(['flap', 'aileron', 'elevator', 'fin', 'leg', 'door']);
const body = {};
sort(built.frame, body);
sort(built.small, body);
sort(built.panes, body, 'glass');
for (const part of built.parts) if (part.kind === 'lid') sort(part.geo, body); // the canopy stays shut
for (const [name, corners] of Object.entries(body)) node(`body-${name}`, corners);
built.parts.filter((p) => MOVES.has(p.kind)).forEach((part, i) => {
  const [x, y, z] = part.at;
  const own = {};
  // their shape ends with its small fittings; the points count from the pivot already
  const g = part.geo;
  sort(g, own, undefined, (g.attributes.position.count - (part.small?.attributes.position.count ?? 0)) / 3);
  const [ax, ay, az] = part.axis;
  for (const [name, corners] of Object.entries(own)) {
    const placed = corners.map((v) => [v[0] - x, v[1] + y, v[2] - z, ...v.slice(3)]);
    node(`${part.kind}${i}-${name}`, placed, [-x, y, -z], { part: part.kind, axis: [-ax, ay, -az], turn: part.turn });
  }
});

json.buffers[0].byteLength = length;
const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
const text = pad(Buffer.from(JSON.stringify(json)), 0x20);
const bin = Buffer.concat(chunks);
const head = (n, type) => Buffer.from(new Uint32Array([n, type]).buffer);
const all = [head(0x46546c67, 2), Buffer.from(new Uint32Array([12 + 8 + text.length + 8 + bin.length]).buffer), head(text.length, 0x4e4f534a), text, head(bin.length, 0x004e4942), bin];
fs.writeFileSync(out, Buffer.concat(all));
const triangles = json.meshes.reduce((s, m) => s + json.accessors[m.primitives[0].indices].count / 3, 0);
say(`${out}: ${json.nodes.length} nodes, ${triangles} triangles, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB\n`);
process.exit(0);
