// Paints the pictures of both maps. Runs in the worker (worker.ts), or beside the game where a browser has none.
import type { Bounds } from '../../core/types';
import type { Line, MapData } from './data';
import { DETAILS, detailFor, housesFor, SIDE, thin, zoomOf, type Square } from './levels';
import { Names } from './names';
import { makeCanvas, Painter, type Pen } from './paint';

export type Picture = ImageBitmap | HTMLCanvasElement;
/** The ground of the small map: `scale` = pixels per metre. */
export interface Round {
  box: Bounds;
  scale: number;
  main: boolean;
}
export type Job = { square: Square } | { round: Round };

export class Drawer {
  /** One per detail, made when it is needed. */
  private painters: (Painter | undefined)[] = [];
  private houses: Line[][] = [];
  private names: Names | null = null;

  constructor(private data: MapData) {}

  /** The houses of one more part of the city. */
  addHouses(houses: Line[]): void {
    this.houses.push(houses);
    this.painters.forEach((p, n) => p?.addHouses(housesFor(houses, DETAILS[n]!)));
  }

  private painter(n: number): Painter {
    let p = this.painters[n];
    if (!p) {
      const d = DETAILS[n]!;
      p = this.painters[n] = new Painter(thin(this.data, d), d.cell);
      for (const h of this.houses) p.addHouses(housesFor(h, d));
    }
    return p;
  }

  paint(job: Job): Picture {
    return 'square' in job ? this.square(job.square) : this.round(job.round);
  }

  private square(s: Square): Picture {
    const c = makeCanvas(SIDE, SIDE);
    const g = c.getContext('2d', PLAIN) as Pen;
    const zoom = zoomOf(s.level);
    g.scale(s.dpr * zoom, s.dpr * zoom);
    g.translate(-s.box.x0, -s.box.z0);
    this.painter(detailFor(zoom)).paint(g, zoom, s.box);
    g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    this.names ??= new Names(this.data);
    this.names.paint(g, s);
    return done(c);
  }

  private round({ box, scale, main }: Round): Picture {
    const c = makeCanvas(Math.max(1, Math.round((box.x1 - box.x0) * scale)), Math.max(1, Math.round((box.z1 - box.z0) * scale)));
    const g = c.getContext('2d', PLAIN) as Pen;
    const painter = this.painter(DETAILS.length - 1);
    painter.paintHatch(g, c.width, c.height);
    g.scale(scale, scale);
    g.translate(-box.x0, -box.z0);
    painter.paint(g, scale, box, { simple: true, main });
    return done(c);
  }
}

/** Painted by the processor: the graphics chip belongs to the running game. */
const PLAIN = { willReadFrequently: true } as const;
const done = (c: OffscreenCanvas | HTMLCanvasElement): Picture => ('transferToImageBitmap' in c ? c.transferToImageBitmap() : c);
