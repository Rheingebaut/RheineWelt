// What a photo is made of, as plain numbers: its size, the pieces it is drawn in, and how far each of its many
// pictures is shifted. Nothing here knows the game or the graphics chip (tests/unit/photo/plan.test.ts).

export interface PhotoOptions {
  /** Size of the finished picture in pixels. */
  width?: number;
  height?: number;
  /** Pictures added up for each piece. More = cleaner edges and softer shadows, and longer. */
  frames?: number;
  /** 2 = every pixel is drawn as 2 × 2, which also brings out finer texture; 1 = quicker. */
  sharp?: 1 | 2;
  /** Depth of field: metres to what is sharp, and the width of the lens opening in metres. Left out = all sharp. */
  focus?: { distance: number; opening: number };
  /** Seconds at most to wait until everything in view is there in full detail. */
  patience?: number;
}

export interface PhotoPlan {
  width: number;
  height: number;
  frames: number;
  sharp: 1 | 2;
  focus: { distance: number; opening: number } | null;
  patience: number;
}

/** Longest side and number of pixels the finished picture may have: it is put together in the page's memory. */
export const MOST = { side: 12000, pixels: 48e6, frames: 256 } as const;
/** Pixels of one piece as it is drawn (before 2 × 2 become one). This, not the picture's size, decides the memory. */
export const PIECE_PIXELS = 9.2e6;
/** Pixels drawn round each piece and thrown away: ambient shading needs neighbours, and the patterns are moved about. */
export const BORDER = 40;
/** Pixels of the finished picture by which pieces lie over each other. Shading that looks round a corner knows nothing beyond its
 *  piece, so two neighbours differ a little; over this width one goes over into the other. */
export const OVERLAP = 128;
/** Whole pixels by which the pictures are moved against each other, so that nothing that sticks to the screen stays. */
export const ROAM = 8;
/** Half the width of the sun in the sky, as seen from the earth (radians). */
export const SUN_RADIUS = (0.2666 * Math.PI) / 180;

const whole = (v: unknown, fallback: number, least: number, most: number): number => {
  const n = Math.round(Number(v ?? fallback));
  return Number.isFinite(n) ? Math.min(most, Math.max(least, n)) : fallback;
};

export function planOf(o: PhotoOptions = {}): PhotoPlan {
  let width = whole(o.width, 3840, 64, MOST.side);
  let height = whole(o.height, 2160, 64, MOST.side);
  const over = Math.sqrt((width * height) / MOST.pixels);
  if (over > 1) [width, height] = [Math.floor(width / over), Math.floor(height / over)];
  const f = o.focus;
  const focus = f && f.distance > 0 && f.opening > 0 ? { distance: Math.max(0.3, f.distance), opening: Math.min(1, f.opening) } : null;
  return { width, height, frames: whole(o.frames, 32, 1, MOST.frames), sharp: o.sharp === 1 ? 1 : 2, focus, patience: Math.min(120, Math.max(0, Number(o.patience ?? 20) || 0)) };
}

/** A piece of the finished picture, in its pixels, counted from the upper left corner. */
export interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The picture cut into equal pieces that overlap, each small enough to be drawn at once. Those at the right and the bottom may be cut off. */
export function piecesOf(p: Pick<PhotoPlan, 'width' | 'height' | 'sharp'>, most = PIECE_PIXELS): { w: number; h: number; list: Piece[] } {
  const drawn = (w: number, h: number): number => (w * p.sharp + 2 * BORDER) * (h * p.sharp + 2 * BORDER);
  let [across, down] = [1, 1];
  const side = (all: number, n: number): number => Math.ceil((all + (n - 1) * OVERLAP) / n);
  const size = (): [number, number] => [side(p.width, across), side(p.height, down)];
  for (let [w, h] = size(); drawn(w, h) > most && (w > 3 * OVERLAP || h > 3 * OVERLAP); [w, h] = size()) {
    if (w >= h) across++;
    else down++;
  }
  const [w, h] = size();
  const list: Piece[] = [];
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    const [x, y] = [i * (w - OVERLAP), j * (h - OVERLAP)];
    list.push({ x, y, w: Math.min(w, p.width - x), h: Math.min(h, p.height - y) });
  }
  return { w, h, list };
}

/** The i-th number of the Halton row: fills 0 … 1 evenly, however many are taken. */
export function halton(i: number, base: number): number {
  let [f, r] = [1, 0];
  for (let n = i + 1; n > 0; n = Math.floor(n / base)) {
    f /= base;
    r += f * (n % base);
  }
  return r;
}

export interface Shift {
  /** Part of a drawn pixel, −0.5 … 0.5. */
  x: number;
  y: number;
  /** Whole drawn pixels, 0 … ROAM − 1. */
  roamX: number;
  roamY: number;
  /** A point on a disc of radius 1: where on the sun this picture's light comes from. */
  sunX: number;
  sunY: number;
  /** A point on a disc of radius 1: where on the lens. */
  lensX: number;
  lensY: number;
}

const disc = (a: number, b: number): [number, number] => [Math.sqrt(a) * Math.cos(2 * Math.PI * b), Math.sqrt(a) * Math.sin(2 * Math.PI * b)];

/** How picture number `i` differs from the others. The same number always gives the same shift. */
export function shiftOf(i: number): Shift {
  const [sunX, sunY] = disc(halton(i, 5), halton(i, 7));
  const [lensX, lensY] = disc(halton(i, 11), halton(i, 13));
  return { x: halton(i, 2) - 0.5, y: halton(i, 3) - 0.5, roamX: (i * 5) % ROAM, roamY: (i * 3 + Math.floor(i / ROAM)) % ROAM, sunX, sunY, lensX, lensY };
}
