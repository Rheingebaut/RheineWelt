// Draws the signs of the stops: post, frame or box, timetable case, and a sheet with name and lines. All sheets lie in one stack of
// pictures; the nearest stops get theirs written, one per picture at most, those far away show the first one, without words.
import * as THREE from 'three';
import type { InstanceLayer, LayerItem, LayerModel } from '../dressing/layer';
import type { Placed } from '../dressing/catalogue';
import { deal, SHEET, sheetOf, stopSign, type StopSign } from './plan';

/** Stops with a sheet of their own, and the metres within which they get it. */
const SHEETS = 24;
const READ = 75;
const FONT = "600 100px 'Barlow Semi Condensed', sans-serif";

type RGB = readonly [number, number, number];
const YELLOW: RGB = [0.75, 0.5, 0.02];
const ZINC: RGB = [0.3, 0.31, 0.32];
const ALU: RGB = [0.48, 0.48, 0.47];
const DARK: RGB = [0.1, 0.105, 0.11];
const PAPER: RGB = [0.72, 0.72, 0.68];
const ORANGE: RGB = [0.62, 0.17, 0.015];
const INK: RGB = [0.16, 0.16, 0.17];

/** Boxes, tubes and sheets in one geometry: colour per corner, `aSheet` 1 = flag, 2 = lit box, 0 = no picture. */
class Shape {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private u: number[] = [];
  private s: number[] = [];

  private corner(p: readonly number[], n: readonly number[], c: RGB, uv: readonly number[], sheet: number): void {
    this.p.push(...p);
    this.n.push(...n);
    this.c.push(...c);
    this.u.push(...uv);
    this.s.push(sheet);
  }
  /** Corners anticlockwise from the front, from the lower left. */
  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], n: readonly number[], colour: RGB, sheet = 0): this {
    const q = [a, b, c, d];
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.corner(q[i]!, n, colour, uv[i]!, sheet);
    return this;
  }
  /** An upright rectangle that looks along (nx, nz), `out` metres from the middle. */
  panel(nx: number, nz: number, out: number, wide: number, y0: number, y1: number, colour: RGB, sheet = 0): this {
    const [rx, rz] = [nz, -nx]; // to the right for whoever looks at it
    const at = (s: number, y: number): number[] => [nx * out + rx * s * wide * 0.5, y, nz * out + rz * s * wide * 0.5];
    return this.quad(at(-1, y0), at(1, y0), at(1, y1), at(-1, y1), [nx, 0, nz], colour, sheet);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, colour: RGB): this {
    const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], colour);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], colour);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], colour);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], colour);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], colour);
    return this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], colour);
  }
  tube(r: number, y0: number, y1: number, sides: number, colour: RGB): this {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * 2 * Math.PI, ((i + 1) / sides) * 2 * Math.PI];
      const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
      const [A, B, C, D] = [[ca * r, y0, sa * r], [ca * r, y1, sa * r], [cb * r, y1, sb * r], [cb * r, y0, sb * r]];
      for (const [q, x, z] of [[A, ca, sa], [B, ca, sa], [C, cb, sb], [A, ca, sa], [C, cb, sb], [D, cb, sb]] as const) this.corner(q, [x, 0, z], colour, [0, 0], 0);
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, a, k] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2], ['aSheet', this.s, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
    g.computeBoundingSphere();
    return g;
  }
}

/** The timetable in its case at the height of the eyes, on the front of the post. */
function timetable(s: Shape, out: number, back: RGB, near: boolean): Shape {
  s.box(0, 1.5, -out - 0.02, 0.34, 0.5, 0.04, back);
  s.panel(0, -1, out + 0.042, 0.29, 1.28, 1.72, PAPER);
  if (near) for (let i = 0; i < 9; i++) s.panel(0, -1, out + 0.044, i ? 0.24 : 0.16, 1.655 - i * 0.043, 1.655 - i * 0.043 + (i ? 0.014 : 0.026), INK);
  return s;
}

export function flagShape(near: boolean): THREE.BufferGeometry {
  const [y0, y1, w, d] = [2.3, 3.37, 0.535, 0.036];
  const s = new Shape().tube(0.03, -0.1, y0, near ? 10 : 5, ZINC).tube(0.038, y0 - 0.2, y0, near ? 10 : 5, YELLOW);
  for (const x of [-1, 1]) s.box(x * (w / 2 + 0.0225), (y0 + y1) / 2, 0, 0.045, y1 - y0, 0.055, YELLOW);
  s.box(0, y0 - 0.0225, 0, w + 0.09, 0.045, 0.055, YELLOW).box(0, y1 + 0.004, 0, w, 0.008, d, ALU);
  for (const nz of [-1, 1]) s.panel(0, nz, d / 2, w, y0, y1, PAPER, 1);
  return timetable(s, 0.032, ORANGE, near).build();
}

export function boxShape(near: boolean): THREE.BufferGeometry {
  const [y0, y1, w] = [2.35, 3.55, 0.66];
  const s = new Shape().tube(0.055, -0.1, y0, near ? 12 : 6, DARK).box(0, y0 - 0.02, 0, w, 0.04, w, DARK).box(0, y1 + 0.02, 0, w, 0.04, w, ALU);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * (w / 2 - 0.02), (y0 + y1) / 2, z * (w / 2 - 0.02), 0.04, y1 - y0, 0.04, ALU);
  for (const [nx, nz] of [[0, -1], [0, 1], [1, 0], [-1, 0]] as const) s.panel(nx, nz, w / 2 - 0.008, w - 0.08, y0, y1, PAPER, 2);
  return timetable(s, 0.057, DARK, near).build();
}

function material(sheets: THREE.DataArrayTexture, night: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 });
  m.name = 'stop sign';
  m.onBeforeCompile = (s) => {
    s.uniforms.uSheets = { value: sheets };
    s.uniforms.uNight = night;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSheet; attribute vec4 iSheet; varying vec3 vSheet; varying float vSort;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = vec3(uv, iSheet.x); vSort = aSheet;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uSheets; uniform float uNight; varying vec3 vSheet; varying float vSort;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vSort > .5) diffuseColor.rgb = texture(uSheets, vec3(vSheet.xy, floor(vSheet.z + .5))).rgb * .82;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vSort > .5) totalEmissiveRadiance += diffuseColor.rgb * uNight * (vSort > 1.5 ? .5 : .04);');
  };
  m.customProgramCacheKey = () => 'stop-sign';
  return m;
}

/** Writes one sheet. */
export function paint(c: OffscreenCanvasRenderingContext2D, s: StopSign | null): void {
  const { w, h } = SHEET;
  const sheet = sheetOf(s ?? { name: '', platform: '', kind: 'flag', lines: [] });
  c.fillStyle = '#f1f0ea';
  c.fillRect(0, 0, w, h);
  if (sheet.band) {
    c.fillStyle = '#6cb52d';
    c.fillRect(0, h - sheet.band, w, sheet.band);
  }
  c.fillStyle = '#8b8d8c';
  for (const y of sheet.joints) c.fillRect(0, y, w, 1.5);
  // traffic sign 224: green ring and letter on yellow
  const { x, y, r } = sheet.h;
  for (const [k, colour] of [[1, '#f5c400'], [0.96, '#1a8a4c'], [0.74, '#f5c400']] as const) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x, y, r * k, 0, 2 * Math.PI);
    c.fill();
  }
  c.fillStyle = '#1a8a4c';
  for (const sx of [-1, 1]) c.fillRect(x + sx * r * 0.29 - r * 0.095, y - r * 0.46, r * 0.19, r * 0.92);
  c.fillRect(x - r * 0.29, y - r * 0.09, r * 0.58, r * 0.18);
  c.fillStyle = '#1b1c1e';
  if (!s) {
    // from afar: grey where words would be
    c.fillStyle = '#77797a';
    c.fillRect(30, 176, w - 60, 20);
    for (let i = 0; i < 3; i++) c.fillRect(10, 238 + i * 56, 40, 18), c.fillRect(68, 241 + i * 56, 130, 12);
    return;
  }
  c.textBaseline = 'middle';
  for (const t of sheet.texts) {
    if (!t.text) continue;
    // letters 1.35 times their cap height; too long ones are pressed together
    c.font = FONT.replace('100px', `${Math.round(t.size * 1.18)}px`);
    c.textAlign = t.align;
    c.fillText(t.text, t.x, t.y, t.room);
  }
}

export class StopSigns {
  readonly models: Map<string, LayerModel>;
  private stack: THREE.DataArrayTexture;
  private pen: OffscreenCanvasRenderingContext2D;
  /** Per copy: the number of its sheet, 0 = without words. The list of copies reads the same arrays. */
  private data = new Map<string, number[]>();
  private held = new Map<string, number>();
  private wait = 0;

  constructor(night: { value: number }, anisotropy: number) {
    const { w, h } = SHEET;
    this.pen = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    this.stack = new THREE.DataArrayTexture(new Uint8Array(w * h * 4 * (SHEETS + 1)), w, h, SHEETS + 1);
    this.stack.colorSpace = THREE.SRGBColorSpace;
    this.stack.magFilter = THREE.LinearFilter;
    this.stack.minFilter = THREE.LinearMipmapLinearFilter;
    this.stack.generateMipmaps = true;
    this.stack.anisotropy = anisotropy;
    for (let i = 0; i <= SHEETS; i++) this.write(i, null);
    this.stack.clearLayerUpdates();
    const m = material(this.stack, night);
    const model = (shape: (near: boolean) => THREE.BufferGeometry): LayerModel => {
      const far = shape(false);
      return { levels: [{ parts: [{ geometry: shape(true), material: m }], to: 22, shadow: 'both' }, { parts: [{ geometry: far, material: m }], to: 190, shadow: 'receive' }], caster: far, radius: 3.7 };
    };
    this.models = new Map([['flag', model(flagShape)], ['box', model(boxShape)]]);
  }

  private write(layer: number, s: StopSign | null): void {
    const { w, h } = SHEET;
    paint(this.pen, s);
    this.stack.image.data!.set(this.pen.getImageData(0, 0, w, h).data, layer * w * h * 4);
    this.stack.addLayerUpdate(layer);
    this.stack.needsUpdate = true;
  }

  *items(objects: readonly Placed[], matrixOf: (o: Placed) => THREE.Matrix4): Generator<LayerItem> {
    for (const o of objects) {
      if (!o.stop) continue;
      const id = `${o.id}#stop`;
      const data = [this.held.get(id) ?? 0, 0, 0, 0];
      this.data.set(id, data);
      yield { id, model: stopSign(o.id).kind, matrix: matrixOf(o), data };
    }
  }

  /** Once per picture: every quarter of a second at most one sheet is written. */
  update(layer: InstanceLayer, camera: THREE.Camera): void {
    if (++this.wait % 15) return;
    const e = camera.matrixWorld.elements;
    const near = layer.near(e[12]!, e[14]!, READ).map((id) => {
      const at = layer.matrixOf(id)!.elements;
      return { id, d: Math.hypot(at[12]! - e[12]!, at[14]! - e[14]!) };
    });
    for (const id of this.data.keys()) if (!layer.has(id)) this.data.delete(id), this.held.delete(id);
    const { drop, next } = deal(near, this.held, SHEETS);
    for (const id of drop) this.give(id, 0);
    if (next === null || this.held.size >= SHEETS) return;
    const used = new Set(this.held.values());
    let free = 1;
    while (used.has(free)) free++;
    this.write(free, stopSign(next.replace(/#stop$/, '')));
    this.give(next, free);
    layer.touch();
  }

  private give(id: string, sheet: number): void {
    if (sheet) this.held.set(id, sheet);
    else this.held.delete(id);
    const d = this.data.get(id);
    if (d) d[0] = sheet;
  }
}
