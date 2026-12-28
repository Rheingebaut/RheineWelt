// The painted ground of both maps: asks for the squares of the big map and the round piece of the small one, keeps
// them and puts them on the picture. Nothing is painted here, so moving and zooming cost some dozen copies a frame.
// While the player drives, the squares he would see on opening the map are painted ahead.
import type { Explored } from '../../core/explored';
import type { Bounds } from '../../core/types';
import type { MapData } from './data';
import type { Picture, Round } from './drawing';
import { inTheOpen, levelFor, squaresIn, touch, zoomOf, type Square } from './levels';
import { sound } from './pack';
import type { Hand } from './hand';

/** Pictures on their way at a time: few, so that a new wish is not behind old ones. */
const AT_ONCE = 2;
/** Squares kept (1 MB each) while the map is open, and while it is closed. */
const KEEP = { open: 220, closed: 120 };
/** Milliseconds a frame for handing over houses. */
const BUDGET = 4;
/** Metres a house may reach out of the square it is listed in. */
const LONGEST = 250;
/** Painted ahead besides the first view: steps for the land around, and for the whole world. */
const AROUND = { level: -5, half: 2300 };
const WHOLE = -12;

export interface ScreenView {
  cx: number;
  cz: number;
  /** CSS pixels per metre, and the size of the screen in them. */
  zoom: number;
  width: number;
  height: number;
  dpr: number;
}
export const boxOf = (v: ScreenView): Bounds => ({ x0: v.cx - v.width / 2 / v.zoom, x1: v.cx + v.width / 2 / v.zoom, z0: v.cz - v.height / 2 / v.zoom, z1: v.cz + v.height / 2 / v.zoom });
/** Pictures are painted for whole ratios up to 2; anything between is stretched a little. */
const ratio = (dpr: number): number => (dpr > 1.25 ? 2 : 1);

export class Pictures {
  /** Oldest use first. */
  private kept = new Map<string, { square: Square; picture: Picture }>();
  /** Those the next opening shows; they stay, however far the view wanders. */
  private home: ReadonlySet<string> = new Set();
  private wanted: Square[] = [];
  private rounds: { round: Round; done: (p: Picture) => void }[] = [];
  private asked = new Set<string>();
  private busy = 0;
  private later: { square: Bounds; blocks: () => MapData['blocks'] }[];
  private feeding = 0;
  private isOpen = false;
  private failed = false;
  private hand: Hand;
  /** Squares painted so far. */
  painted = 0;

  /** `spare` = who paints when `hand` cannot; `onReady` = a square has come. */
  constructor(
    private data: MapData,
    hand: Hand | null,
    private spare: () => Hand,
    private grid: () => Explored | null,
    private onReady: () => void,
  ) {
    this.hand = hand ?? spare();
    this.later = this.allHouses();
  }

  private allHouses(): { square: Bounds; blocks: () => MapData['blocks'] }[] {
    const { later, blocks, bounds } = this.data;
    return blocks.length ? [...later, { square: bounds, blocks: () => blocks }] : [...later];
  }

  /** Hands over the houses round `box`, or any, for at most `ms`; true when none of them is missing. */
  private feed(ms: number, box?: Bounds): boolean {
    const end = performance.now() + ms;
    for (;;) {
      const n = box ? this.later.findIndex((l) => touch(l.square, box, LONGEST)) : this.later.length - 1;
      if (n < 0) return true;
      if (performance.now() >= end) return false;
      const [part] = this.later.splice(n, 1);
      this.hand.addHouses(part!.blocks().filter(sound));
    }
  }

  /** The houses of the whole city, while the machine has time. */
  feedAhead(): void {
    if (this.feeding || !this.later.length) return;
    const next = (idle?: IdleDeadline): void => {
      this.feeding = 0;
      if (!this.feed(idle ? Math.min(2, idle.timeRemaining() / 2) : 1)) this.feedAhead();
    };
    this.feeding = typeof requestIdleCallback === 'function' ? requestIdleCallback(next) : (setTimeout(next, 50) as unknown as number);
  }

  /** The map was closed: only what the next opening needs is kept. */
  close(): void {
    this.isOpen = false;
    this.wanted = [];
    this.trim(new Set());
  }

  /** Paints ahead what the map shows when it is opened at `view`, and round it. */
  ahead(view: ScreenView): void {
    if (this.isOpen) return;
    const dpr = ratio(view.dpr);
    const around = { x0: view.cx - AROUND.half, x1: view.cx + AROUND.half, z0: view.cz - AROUND.half, z1: view.cz + AROUND.half };
    const list = [
      ...squaresIn(boxOf(view), this.data.bounds, levelFor(view.zoom), dpr),
      ...squaresIn(around, this.data.bounds, AROUND.level, dpr),
      ...(this.later.length ? [] : squaresIn(this.data.bounds, this.data.bounds, WHOLE, dpr)),
    ];
    this.home = new Set(list.map((s) => s.key));
    this.want(list);
  }

  /** Takes the place of the wish before. */
  private want(list: readonly Square[]): void {
    const grid = this.grid();
    this.wanted = [];
    const needed = new Set<string>();
    for (const s of list) {
      const have = this.kept.get(s.key);
      if (have) {
        needed.add(s.key);
        this.kept.delete(s.key);
        this.kept.set(s.key, have); // used last
      } else if (!this.asked.has(s.key) && inTheOpen(grid, s.box)) this.wanted.push(s);
    }
    this.trim(needed);
    this.pump();
  }

  private trim(needed: ReadonlySet<string>): void {
    const most = this.isOpen ? KEEP.open : KEEP.closed;
    for (const [key, { picture }] of this.kept) {
      if (this.kept.size <= most) return;
      if (needed.has(key) || this.home.has(key)) continue;
      this.kept.delete(key);
      if ('close' in picture) picture.close();
    }
  }

  /** The ground of the small map; goes before the squares. */
  round(round: Round): Promise<Picture> {
    return new Promise((done) => {
      this.rounds.push({ round, done });
      this.pump();
    });
  }

  private pumping = 0;
  private pump(): void {
    while (this.busy < AT_ONCE) {
      const r = this.rounds.shift();
      if (r) {
        this.give({ round: r.round }, r.done, () => this.rounds.unshift(r));
        continue;
      }
      const s = this.wanted[0];
      if (!s) return;
      if (!this.feed(BUDGET, s.box)) {
        // the rest of its houses in the next frame
        this.pumping ||= setTimeout(() => {
          this.pumping = 0;
          this.pump();
        }, 12) as unknown as number;
        return;
      }
      this.wanted.shift();
      this.asked.add(s.key);
      this.give({ square: s }, (picture) => {
        this.asked.delete(s.key);
        this.painted++;
        this.kept.set(s.key, { square: s, picture });
        this.onReady();
      }, () => {
        this.asked.delete(s.key);
        this.wanted.unshift(s);
      });
    }
  }

  /** `again` puts the job back in line. One that also fails without the worker is left out, and not asked for again. */
  private give(job: { round: Round } | { square: Square }, done: (p: Picture) => void, again: () => void): void {
    const { hand } = this;
    this.busy++;
    hand.paint(job).then(
      (p) => {
        this.busy--;
        done(p);
        this.pump();
      },
      (e: unknown) => {
        this.busy--;
        if (hand === this.hand && !this.failed) {
          // from now on beside the game: slower, but there is a map
          console.warn('map: painted without a worker,', e);
          this.failed = true;
          this.hand = this.spare();
          this.later = this.allHouses();
        }
        if (hand !== this.hand) again();
        else console.warn('map: a picture is missing,', e);
        this.pump();
      },
    );
  }

  /** Puts the ground of `v` on `g` (set up in canvas pixels). Where a square is still missing, what is there of other steps shows. */
  draw(g: CanvasRenderingContext2D, v: ScreenView): { level: number; missing: number } {
    this.isOpen = true;
    const box = boxOf(v);
    const dpr = ratio(v.dpr);
    const level = levelFor(v.zoom);
    const grid = this.grid();
    const seen = squaresIn(box, this.data.bounds, level, dpr);
    this.want([...seen, ...squaresIn(box, this.data.bounds, level, dpr, 1).filter((s) => !touch(s.box, box))]);
    const missing = seen.filter((s) => !this.kept.has(s.key) && inTheOpen(grid, s.box)).length;
    const scale = v.zoom * v.dpr;
    // whole pixels, so that no seam shows and step 0 stays sharp
    const x = (m: number): number => Math.round((v.width / 2) * v.dpr + (m - v.cx) * scale);
    const y = (m: number): number => Math.round((v.height / 2) * v.dpr + (m - v.cz) * scale);
    const put = ({ square: { box: b }, picture }: { square: Square; picture: Picture }): void => g.drawImage(picture, x(b.x0), y(b.z0), x(b.x1) - x(b.x0), y(b.z1) - y(b.z0));
    g.imageSmoothingQuality = 'medium';
    if (missing) {
      const others = [...this.kept.values()].filter(({ square: s }) => s.level !== level && s.level <= level + 4 && touch(s.box, box));
      // coarse ones at the bottom, then the finer ones, the nearest step last
      const order = (l: number): number => (l < level ? l : 1000 - l);
      for (const k of others.sort((a, b) => order(a.square.level) - order(b.square.level))) put(k);
    }
    for (const s of seen) {
      const k = this.kept.get(s.key);
      if (k) put(k);
    }
    return { level, missing };
  }

  debugState(): Record<string, unknown> {
    return { kept: this.kept.size, wanted: this.wanted.length + this.asked.size, painted: this.painted, housesLeft: this.later.length, worker: !this.failed, zoomOfFirst: zoomOf(0) };
  }
}
