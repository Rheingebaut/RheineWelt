// The farm fields of a region: where they are, how their rows run and what stands on them in winter. Made by
// tools/bake/fields.py, format in docs/contracts/fields.md. Pure: no three.js, also used in the workers.

export const KINDS = ['wheat', 'barley', 'rape', 'plough', 'stubble', 'maize_stubble', 'catch_crop', 'greens', 'bare', 'ridges'] as const;
export type Kind = (typeof KINDS)[number];

export interface FieldFile {
  credit: string;
  /** Metres of one step in the outlines. */
  unit: number;
  kinds: string[];
  /** Kind, direction of the rows in degrees from +x towards +z, light of the photo in thousandths, outline, holes. A ring: first corner, then steps. */
  fields: [number, number, number, ...number[][]][];
}

export interface Field {
  /** Place in KINDS. */
  kind: number;
  /** Unit vector along the rows. */
  ux: number;
  uz: number;
  /** 0 to 1, its own; the same in every tile it reaches into. */
  seed: number;
  /** How bright the aerial photo is there on average, 0 to 1 in linear light; 0 = not known. */
  light: number;
  /** World metres x, z, x, z …; the outline, then holes. */
  rings: Float32Array[];
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Fields one tile can tell apart: as many as the ground's shader has room for. */
export const MOST = 96;

/** Cells along one side of a tile's map: those of the ground classes (CLASS_N), whose picture has room for more numbers. */
export const MAP_N = 1024;
/** Metres to the edge of a field are held in steps of STEP, and no further than REACH. */
export const STEP = 0.25;
export const REACH = 1.75;

/** Every `period` metres across the rows a pair of wheel tracks, `half` to each side of `middle`. They lie in the middle of a plant patch. */
export const TRACKS = { period: 24, middle: 11.5, half: 1, wide: 0.42 } as const;
/** Metres at the edge of a field that nobody tills. */
export const MARGIN = 0.9;

const mod = (a: number, b: number): number => ((a % b) + b) % b;
/** Metres from a place across the rows to the middle of the nearest wheel track. */
export const toTrack = (v: number): number => Math.abs(Math.abs(mod(v, TRACKS.period) - TRACKS.middle) - TRACKS.half);
/** Place across the rows; along them it is x · ux + z · uz. Both from the origin of the world, so that tiles agree. */
export const across = (f: Pick<Field, 'ux' | 'uz'>, x: number, z: number): number => z * f.ux - x * f.uz;

export const hash = (a: number, b: number): number => {
  let t = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ 0x5bd1e995) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function readFields(file: FieldFile): Field[] {
  const kindOf = file.kinds.map((k) => (KINDS as readonly string[]).indexOf(k));
  return file.fields.flatMap(([k, degrees, light, ...steps]) => {
    const kind = kindOf[k]!;
    if (kind < 0) return []; // a kind this version does not know stays as it is
    const rings = steps.map((s) => {
      const r = new Float32Array(s.length);
      let [x, z] = [0, 0];
      for (let i = 0; i < s.length; i += 2) {
        r[i] = (x += s[i]!) * file.unit;
        r[i + 1] = (z += s[i + 1]!) * file.unit;
      }
      return r;
    });
    const way = (degrees * Math.PI) / 180;
    const f: Field = { kind, ux: Math.cos(way), uz: Math.sin(way), seed: hash(steps[0]![0]!, steps[0]![1]!), light: light / 1000, rings, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
    for (let i = 0; i < rings[0]!.length; i += 2) {
      f.x0 = Math.min(f.x0, rings[0]![i]!);
      f.x1 = Math.max(f.x1, rings[0]![i]!);
      f.z0 = Math.min(f.z0, rings[0]![i + 1]!);
      f.z1 = Math.max(f.z1, rings[0]![i + 1]!);
    }
    return [f];
  });
}

/** Fields that reach into a square, the large ones first and never more than MOST. */
export function fieldsIn(fields: readonly Field[], x0: number, z0: number, size: number): Field[] {
  const room = (f: Field): number => (Math.min(f.x1, x0 + size) - Math.max(f.x0, x0)) * (Math.min(f.z1, z0 + size) - Math.max(f.z0, z0));
  return fields.filter((f) => f.x1 > x0 && f.x0 < x0 + size && f.z1 > z0 && f.z0 < z0 + size).sort((a, b) => room(b) - room(a)).slice(0, MOST);
}
