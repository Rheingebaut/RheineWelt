// The board as it stands in the street: a narrow metal slab with a light reading face. Made in code; no crest, no mark of
// a real institution. All boards share one picture and one material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FONT, INK, QUIET, RIVER, SHEET } from '../../ui/look';
import { wholeSentences, type Board } from './rules';

/** Metres: half width, height and half depth of the slab. */
export const SLAB = { half: 0.29, high: 1.62, deep: 0.045 };
const FACE = { wide: 0.5, low: 0.82, high: 1.54 };
const CELL = { w: 256, h: 368 };
const COLUMNS = 8;
/** Letter sizes of the text on the face, the larger first; smaller than the last is not readable from the pavement. */
const SIZES = [12, 11];
/** Under a text that does not all fit. */
const MORE = 'Weiterlesen: E';

function wrap(g: CanvasRenderingContext2D, text: string, wide: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > wide) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

/** Draws the faces; again once the typeface is there. */
function paint(c: HTMLCanvasElement, boards: readonly Board[]): void {
  const g = c.getContext('2d')!;
  boards.forEach((b, i) => {
    const [x, y] = [(i % COLUMNS) * CELL.w, Math.floor(i / COLUMNS) * CELL.h];
    g.fillStyle = b.quiet ? '#d9dad6' : SHEET;
    g.fillRect(x, y, CELL.w, CELL.h);
    if (!b.quiet) (g.fillStyle = RIVER), g.fillRect(x, y, CELL.w, 12);
    let at = y + 46;
    const write = (text: string, size: number, weight: number, colour: string, most: number): void => {
      g.font = `${weight} ${size}px ${FONT}`;
      g.fillStyle = colour;
      for (const line of wrap(g, text, CELL.w - 36)) {
        if (at > y + most) return;
        g.fillText(line, x + 18, at);
        at += size * 1.22;
      }
    };
    write(b.when, 16, 600, QUIET, 60);
    at += 8;
    write(b.title, 27, 600, INK, 150);
    at += 4;
    const last = y + CELL.h - 14;
    /** Whether these paragraphs end above the lower edge, leaving room for the line below them. */
    const fits = (size: number) => (text: string[], whole: boolean): boolean => {
      g.font = `500 ${size}px ${FONT}`;
      const lines = text.map((t) => wrap(g, t, CELL.w - 36).length);
      const end = at + lines.reduce((sum, n) => sum + n * size * 1.22 + 5, 0) - size * 1.22 - 5;
      return end <= last - (whole ? 0 : 19);
    };
    const size = SIZES.find((n) => fits(n)(b.text, true)) ?? SIZES.at(-1)!;
    const shown = wholeSentences(b.text, fits(size));
    for (const t of shown.text) {
      write(t, size, 500, INK, CELL.h - 14);
      at += 5;
    }
    if (!shown.whole) {
      at = last;
      write(MORE, 12, 600, QUIET, CELL.h - 14);
    }
  });
  // the last cell is plain: the metal takes its colour from the points
  g.fillStyle = '#fff';
  g.fillRect((COLUMNS - 1) * CELL.w, c.height - CELL.h, CELL.w, CELL.h);
}

export interface Steles {
  material: THREE.MeshStandardMaterial;
  geometry(i: number): THREE.BufferGeometry;
  repaint(): void;
}

export function steles(boards: readonly Board[]): Steles {
  const canvas = document.createElement('canvas');
  const rows = Math.ceil((boards.length + 1) / COLUMNS);
  canvas.width = COLUMNS * CELL.w;
  canvas.height = rows * CELL.h;
  paint(canvas, boards);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62, metalness: 0.15 });
  material.name = 'history boards';

  const dressed = (g: THREE.BufferGeometry, colour: string): THREE.BufferGeometry => {
    const c = new THREE.Color(colour);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
    return g;
  };
  return {
    material,
    geometry(i) {
      // the front looks along −z, as every model's does
      const slab = new THREE.BoxGeometry(SLAB.half * 2, SLAB.high + 0.3, SLAB.deep * 2).translate(0, (SLAB.high - 0.3) / 2, 0);
      const uv = slab.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setXY(k, 1 - 0.5 / COLUMNS, 0.5 / rows);
      const face = new THREE.PlaneGeometry(FACE.wide, FACE.high - FACE.low).rotateY(Math.PI).translate(0, (FACE.high + FACE.low) / 2, -SLAB.deep - 0.004);
      const at = face.getAttribute('uv');
      const [col, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
      for (let k = 0; k < at.count; k++) at.setXY(k, (col + 0.004 + at.getX(k) * 0.992) / COLUMNS, 1 - (row + 1 - at.getY(k)) / rows);
      return mergeGeometries([dressed(slab, boards[i]!.quiet ? '#24282a' : '#33474c'), dressed(face, '#ffffff')])!;
    },
    repaint() {
      paint(canvas, boards);
      map.needsUpdate = true;
    },
  };
}
