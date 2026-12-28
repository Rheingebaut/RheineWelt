// The names on the ground of the big map: laid out once per zoom step for the whole city (labels.ts), sorted by the
// squares they touch, and painted into those.
import { FONT, ink } from '../look';
import type { MapData } from './data';
import { joinStreets, layoutLabels, PLACE_FONT, STREET_FONT, wrapPlaces, type PlaceLabel, type Street, type StreetLabel } from './labels';
import { sideOf, zoomOf, type Square } from './levels';
import type { Pen } from './paint';

interface Here {
  streets: StreetLabel[];
  places: PlaceLabel[];
}
/** Pixels a letter reaches round its middle. */
const LETTER = 14;
const sizeOf = (l: PlaceLabel): number => (l.look === 'district' ? 21 : PLACE_FONT);

export class Names {
  private streets: Street[];
  private places: PlaceLabel[];
  /** By step and pixel ratio: what each square holds. */
  private laid = new Map<string, Map<string, Here>>();

  constructor(data: MapData) {
    this.streets = joinStreets(data.streets);
    this.places = wrapPlaces(data.places);
  }

  private at(g: Pen, level: number, dpr: number): Map<string, Here> {
    const key = `${level} ${dpr}`;
    const known = this.laid.get(key);
    if (known) return known;
    const zoom = zoomOf(level);
    const side = sideOf(level, dpr);
    const all = layoutLabels(g, zoom, this.places, this.streets);
    const by = new Map<string, Here>();
    /** Puts a label into every square that the box round it touches; `reach` = pixels from its points outwards. */
    const put = (points: readonly { x: number; z: number }[], across: number, down: number, add: (h: Here) => void): void => {
      const range = (v: number[], reach: number): [number, number] => [Math.floor((Math.min(...v) - reach / zoom) / side), Math.floor((Math.max(...v) + reach / zoom) / side)];
      const [i0, i1] = range(points.map((p) => p.x), across);
      const [j0, j1] = range(points.map((p) => p.z), down);
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const k = `${i} ${j}`;
          if (!by.has(k)) by.set(k, { streets: [], places: [] });
          add(by.get(k)!);
        }
      }
    };
    for (const l of all.streets) put(l.glyphs, LETTER, LETTER, (h) => h.streets.push(l));
    for (const l of all.places) {
      g.font = `600 ${sizeOf(l)}px ${FONT}`;
      put([l], Math.max(...l.lines.map((t) => g.measureText(t).width)) / 2 + 4, (l.below ?? 0) + l.lines.length * sizeOf(l), (h) => h.places.push(l));
    }
    this.laid.set(key, by);
    return by;
  }

  /** `g` is set up in CSS pixels from the corner of the square. */
  paint(g: Pen, { level, dpr, i, j, box }: Square): void {
    const here = this.at(g, level, dpr).get(`${i} ${j}`);
    if (!here) return;
    const zoom = zoomOf(level);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    // all outlines first, so that no letter is cut by the outline of the next
    for (const pass of ['strokeText', 'fillText'] as const) {
      g.font = `600 ${STREET_FONT}px ${FONT}`;
      g.strokeStyle = ink(0.94);
      g.fillStyle = '#ffffff';
      g.lineWidth = 3.4;
      for (const l of here.streets) {
        for (const c of l.glyphs) {
          g.save();
          g.translate((c.x - box.x0) * zoom, (c.z - box.z0) * zoom);
          g.rotate(c.angle);
          g[pass](c.ch, 0, 0);
          g.restore();
        }
      }
      for (const l of here.places) {
        const size = sizeOf(l);
        g.font = `600 ${size}px ${FONT}`;
        g.fillStyle = l.look === 'water' ? '#a8dcff' : l.look === 'green' ? '#a9dcae' : '#ffe2a3';
        l.lines.forEach((t, n) => g[pass](t, (l.x - box.x0) * zoom, (l.z - box.z0) * zoom + (l.below ?? 0) + (n - (l.lines.length - 1) / 2) * size * 1.15));
      }
    }
  }
}
