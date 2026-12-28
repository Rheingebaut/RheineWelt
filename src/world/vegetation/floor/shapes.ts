// The shapes of the forest floor, made in code: two small painted pictures (leaves, wood) and a few meshes. They are drawn with
// the materials of the ground plants and of the bark (../foliage.ts), so there is no new shader program. No files.
import * as THREE from 'three';
import { barkMaterial, foliageMaterial, type Part } from '../foliage';
import { STOUT } from './rules';

type V3 = readonly [number, number, number];
/** Picture: 4 × 4 cells. */
const N = 512;
const CELL = N / 4;
const cells = { bramble: 0, sorrel: 1, twig: 2, spruce: 3, needles: 4, sedge: 5, sorrelB: 6 } as const;
const woods = { bark: 0, cut: 1, moss: 2, cap: 3, stem: 4, red: 5 } as const;

const noise = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Soft noise that closes at the edge of a cell. */
const soft = (x: number, y: number, step: number): number => {
  const n = CELL / step;
  const [i, j] = [Math.floor(x / step), Math.floor(y / step)];
  const [f, g] = [x / step - i, y / step - j];
  const at = (a: number, b: number): number => noise(((a % n) + n) % n, (((b % n) + n) % n) + step);
  const top = at(i, j) * (1 - f) + at(i + 1, j) * f;
  return top * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
};

class Picture {
  readonly data = new Uint8Array(N * N * 4);
  /** `ground`: colour under the gaps, so that small mip levels do not get dark rims. */
  constructor(ground: (cell: number) => V3) {
    for (let i = 0; i < N * N; i++) {
      const cell = Math.floor((i % N) / CELL) + 4 * Math.floor(i / N / CELL);
      this.data.set(ground(cell), i * 4);
    }
  }
  put(cell: number, x: number, y: number, c: V3, light: number): void {
    if (x < 1 || y < 1 || x >= CELL - 1 || y >= CELL - 1) return;
    const i = ((Math.floor(cell / 4) * CELL + Math.floor(y)) * N + (cell % 4) * CELL + Math.floor(x)) * 4;
    for (let k = 0; k < 3; k++) this.data[i + k] = Math.min(255, Math.max(0, c[k]! * light));
    this.data[i + 3] = 255;
  }
  fill(cell: number, paint: (x: number, y: number) => readonly [V3, number]): void {
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const [c, light] = paint(x, y);
      const i = ((Math.floor(cell / 4) * CELL + y) * N + (cell % 4) * CELL + x) * 4;
      for (let k = 0; k < 3; k++) this.data[i + k] = Math.min(255, Math.max(0, c[k]! * light));
      this.data[i + 3] = 255;
    }
  }
  /** One leaf from its foot; `notch` > 0: the heart shape of wood sorrel, `teeth`: a sawn edge. */
  leaf(cell: number, x0: number, y0: number, angle: number, length: number, width: number, c: V3, o: { teeth?: number; notch?: number } = {}): void {
    const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
    const own = 0.85 + 0.3 * noise(x0, y0 + angle);
    const r = Math.ceil(length + width);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const t = (x * ux + y * uy) / length;
      const s = (-x * uy + y * ux) / width;
      if (t < 0 || t > 1) continue;
      let edge = o.notch ? Math.min(1, t * 1.25) : Math.sin(Math.PI * t ** 0.75) ** 0.8;
      if (o.teeth) edge *= 0.88 + 0.12 * Math.abs(Math.sin(t * o.teeth));
      const a = Math.abs(s);
      if (a > edge || (o.notch && t > 1 - o.notch * (1 - Math.min(1, a * 2.4)) - 0.25 * a * a)) continue;
      const vein = a < 0.06 ? 1.3 : Math.abs(((t * 7 - a * 1.6) % 1) + 1) % 1 < 0.13 ? 1.13 : 1;
      this.put(cell, x0 + x, y0 + y, c, own * vein * (0.88 + 0.2 * noise(x0 + x, y0 + y)) * (s > 0 ? 1.06 : 0.94));
    }
  }
  line(cell: number, x0: number, y0: number, x1: number, y1: number, w: number, c: V3): void {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
    for (let i = 0; i <= n; i++) for (let a = -w; a <= w; a += 0.5) for (let b = -w; b <= w; b += 0.5) if (a * a + b * b <= w * w) this.put(cell, x0 + ((x1 - x0) * i) / n + a, y0 + ((y1 - y0) * i) / n + b, c, 0.85 + 0.3 * noise(i, a));
  }
  texture(name: string, srgb: boolean): THREE.DataTexture {
    const t = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat);
    t.name = name;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }
}

/** Leaves; in the picture y goes up, a plant grows from the lower edge. */
export function leafPicture(): Picture {
  const [green, fresh, wood] = [[62, 92, 38], [80, 116, 48], [56, 66, 40]] as [V3, V3, V3];
  const p = new Picture((cell) => (cell === cells.needles ? [104, 70, 42] : cell === cells.spruce ? [38, 62, 34] : cell === cells.sorrel || cell === cells.sorrelB ? fresh : green));
  const M = CELL / 2;
  // bramble: three (five) toothed leaves on a stalk
  p.line(cells.bramble, M, 2, M, 60, 1.2, [92, 62, 44]);
  for (const [a, l] of [[0.15, 50], [Math.PI - 0.15, 50], [Math.PI / 2, 62]] as const) p.leaf(cells.bramble, M, 56, a, l, l * 0.42, green, { teeth: 26 });
  // wood sorrel from above: many small leaves of three hearts
  for (const cell of [cells.sorrel, cells.sorrelB]) for (let i = 0; i < 78; i++) {
    const [r, a] = [54 * Math.sqrt((i + 0.5) / 78), i * 2.4 + cell];
    const [x, y, turn, size] = [M + r * Math.cos(a), M + r * Math.sin(a), noise(i, cell) * 6.28, 5.5 + 3 * noise(i, cell + 9)];
    for (let k = 0; k < 3; k++) p.leaf(cell, x, y, turn + (k * 2 * Math.PI) / 3, size, size * 0.62, fresh, { notch: 0.3 });
  }
  // a twig of a young tree, leaves in two rows
  p.line(cells.twig, M, 1, M, 104, 1.1, wood);
  for (let i = 0; i < 9; i++) p.leaf(cells.twig, M, 14 + i * 11, i % 2 ? 0.55 : Math.PI - 0.55, 45 - i * 2.4, 14 - i * 0.6, green, { teeth: 9 });
  p.leaf(cells.twig, M, 96, Math.PI / 2, 29, 9, green);
  // a twig of a spruce
  p.line(cells.spruce, M, 1, M, 118, 1.6, wood);
  for (let i = 0; i < 88; i++) {
    const [y, side] = [4 + i * 1.3, i % 2 ? 1 : -1];
    const l = (26 + 10 * noise(i, 1)) * (1 - (0.7 * y) / 124);
    p.line(cells.spruce, M, y, M + side * l, y + l * 0.62, 0.9, [44, 74, 40]);
  }
  // fallen needles, thinner to the rim
  for (let i = 0; i < 420; i++) {
    const [r, a, t] = [56 * noise(i, 3) ** 0.6, noise(i, 4) * 6.28, noise(i, 5) * 6.28];
    const [x, y, l] = [M + r * Math.cos(a), M + r * Math.sin(a), 5 + 6 * noise(i, 6)];
    const own = 0.7 + 0.6 * noise(i, 7);
    p.line(cells.needles, x, y, x + l * Math.cos(t), y + l * Math.sin(t), 0.7, [118 * own, 78 * own, 46 * own]);
  }
  // sedge: blades that hang over
  for (let i = 0; i < 34; i++) {
    const [lean, high] = [(noise(i, 11) - 0.5) * 1.9, 70 + 50 * noise(i, 12)];
    const own = 0.75 + 0.5 * noise(i, 13);
    let [x, y] = [M + (noise(i, 14) - 0.5) * 26, 1];
    for (let k = 1; k <= 10; k++) {
      const [t, x0, y0] = [k / 10, x, y];
      x = x0 + lean * 9 * t * t + lean * 1.5;
      y = y0 + (high / 10) * (1 - Math.abs(lean) * 0.75 * t * t);
      p.line(cells.sedge, x0, y0, x, y, 1.7 * (1 - t * 0.75), [84 * own, 112 * own, 48 * own]);
    }
  }
  return p;
}

export function woodPicture(): Picture {
  const p = new Picture(() => [90, 74, 58]);
  p.fill(woods.bark, (x, y) => {
    const ridge = soft(x * 1, y * 0.25 + soft(x, y, 16) * 6, 4);
    return [[92, 76, 60], 0.55 + 0.75 * ridge + 0.15 * noise(x, y)];
  });
  p.fill(woods.cut, (x, y) => {
    const r = Math.hypot(x - CELL / 2, y - CELL / 2);
    const ring = 0.5 + 0.5 * Math.sin(r * 1.15 + 2 * soft(x, y, 16));
    return [r > CELL * 0.45 ? [84, 68, 52] : [158, 128, 92], 0.72 + 0.22 * ring + 0.14 * noise(x, y) - 0.12 * soft(x, y, 32)];
  });
  p.fill(woods.moss, (x, y) => [[66, 82, 38], 0.42 + 0.4 * soft(x, y, 4) + 0.35 * soft(x, y, 16) + 0.2 * noise(x, y)]);
  p.fill(woods.cap, (x, y) => [[146, 98, 58], 0.8 + 0.25 * soft(x, y, 16) + 0.1 * noise(x, y)]);
  p.fill(woods.stem, (x, y) => [[214, 200, 174], 0.85 + 0.12 * noise(x >> 2, y >> 3)]);
  p.fill(woods.red, (x, y) => {
    // a white fleck here and there
    const [i, j] = [Math.floor(x / 16), Math.floor(y / 16)];
    const d = Math.hypot((x % 16) - 5 - 6 * noise(i, j), (y % 16) - 5 - 6 * noise(j, i + 7));
    return d < 2.6 ? [[232, 222, 204], 1] : [[176, 38, 22], 0.9 + 0.15 * soft(x, y, 16)];
  });
  return p;
}

/** Collects triangles with everything the plant materials read. */
class Mesh {
  private p: number[] = [];
  private n: number[] = [];
  private t: number[] = [];
  private c: number[] = [];
  private w: number[] = [];
  private i: number[] = [];
  point(p: THREE.Vector3, n: THREE.Vector3, cell: number, u: number, v: number, light = 1, sway = 0): number {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    // half a pixel of room to the next cell, more for the small mip levels
    const [a, b] = [0.03 + 0.94 * u, 0.03 + 0.94 * v];
    this.t.push(((cell % 4) + a) / 4, (Math.floor(cell / 4) + b) / 4);
    this.c.push(light, light, light);
    this.w.push(0, sway, (Math.sin(p.x * 12.9 + p.z * 78.2) * 43758.5) % 1);
    return this.p.length / 3 - 1;
  }
  face(...i: number[]): void {
    this.i.push(...i);
  }
  /** A card with its picture from `foot` along `up`; `across` its half width; the light falls on it from above. */
  card(cell: number, foot: THREE.Vector3, up: THREE.Vector3, across: THREE.Vector3, sway = 0, low = 0.6): void {
    const n = new THREE.Vector3(foot.x + up.x, 0, foot.z + up.z).multiplyScalar(0.6).add(new THREE.Vector3(0, 1, 0)).normalize();
    const q = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => this.point(foot.clone().addScaledVector(across, a!).addScaledVector(up, b!), n, cell, (a! + 1) / 2, b!, b ? 1 : low, b ? sway : 0));
    this.face(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!);
  }
  /** A round body along a line of [point, radius], closed at the end with a cut face when `ends`. */
  tube(line: readonly (readonly [THREE.Vector3, number])[], sides: number, cell: number, o: { ends?: number; repeat?: number; light?: (n: THREE.Vector3, k: number) => number; cellAt?: (n: THREE.Vector3) => number; lobes?: number } = {}): void {
    const along = line[line.length - 1]![0].clone().sub(line[0]![0]).normalize();
    const side = new THREE.Vector3(Math.abs(along.y) > 0.9 ? 1 : 0, Math.abs(along.y) > 0.9 ? 0 : 1, 0).cross(along).normalize();
    const other = along.clone().cross(side);
    const ring = (k: number, cellOf: number): number[] =>
      Array.from({ length: sides + 1 }, (_, s) => {
        const a = ((s % sides) / sides) * Math.PI * 2;
        const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
        const [at, r] = line[k]!;
        const wide = r * (1 + (o.lobes && k === 0 ? o.lobes * Math.sin(a * 4 + 1) : 0));
        return this.point(at.clone().addScaledVector(n, wide), n, cellOf, ((s / sides) * (o.repeat ?? 1)) % 1.0001, k / (line.length - 1), o.light?.(n, k) ?? 1);
      });
    const rings = line.map((_, k) => ring(k, cell));
    for (let k = 0; k + 1 < rings.length; k++) for (let s = 0; s < sides; s++) {
      const [a, b, c, d] = [rings[k]![s]!, rings[k]![s + 1]!, rings[k + 1]![s]!, rings[k + 1]![s + 1]!];
      this.face(a, b, c, b, d, c);
    }
    if (o.ends === undefined) return;
    for (const k of [0, line.length - 1]) {
      const [at, r] = line[k]!;
      const n = along.clone().multiplyScalar(k ? 1 : -1);
      const mid = this.point(at, n, o.ends, 0.5, 0.5);
      const rim = Array.from({ length: sides + 1 }, (_, s) => {
        const a = (s / sides) * Math.PI * 2;
        return this.point(at.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r), n, o.ends!, 0.5 + 0.48 * Math.cos(a), 0.5 + 0.48 * Math.sin(a), 0.9);
      });
      for (let s = 0; s < sides; s++) this.face(...(k ? [mid, rim[s]!, rim[s + 1]!] : [mid, rim[s + 1]!, rim[s]!]));
    }
  }
  /** A cushion or cap: rows from the rim to the top. */
  dome(at: THREE.Vector3, r: number, high: number, sides: number, rows: number, cell: number, wobble = 0, rim = 0.6): void {
    const all = Array.from({ length: rows + 1 }, (_, k) => {
      const e = (k / rows) * (Math.PI / 2);
      return Array.from({ length: sides + 1 }, (_, s) => {
        const a = ((s % sides) / sides) * Math.PI * 2;
        const wide = r * Math.cos(e) * (1 + wobble * Math.sin(a * 3 + r * 40) + wobble * 0.6 * Math.sin(a * 5 + 1));
        const n = new THREE.Vector3(Math.cos(a) * Math.cos(e) * high, Math.sin(e) * r + 0.001, Math.sin(a) * Math.cos(e) * high).normalize();
        const [x, z] = [Math.cos(a) * wide, Math.sin(a) * wide];
        return this.point(new THREE.Vector3(at.x + x, at.y + high * Math.sin(e), at.z + z), n, cell, 0.5 + (0.48 * x) / (r * (1 + 1.6 * wobble)), 0.5 + (0.48 * z) / (r * (1 + 1.6 * wobble)), rim + (1 - rim) * Math.sin(e));
      });
    });
    for (let k = 0; k < rows; k++) for (let s = 0; s < sides; s++) {
      const [a, b, c, d] = [all[k]![s]!, all[k]![s + 1]!, all[k + 1]![s]!, all[k + 1]![s + 1]!];
      this.face(a, c, b);
      if (k + 1 < rows) this.face(b, c, d);
    }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3], ['_wind', this.w, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const round = (a: number, r: number, y = 0): THREE.Vector3 => v(Math.cos(a) * r, y, Math.sin(a) * r);

const LEAFY: Readonly<Record<string, (g: Mesh) => void>> = {
  needles: (g) => g.card(cells.needles, v(0, 0.03, -0.6), v(0, 0.012, 1.2), v(-0.6, 0, 0), 0, 1),
  sorrel(g) {
    for (const [cell, x, z, y, r] of [[cells.sorrel, 0, 0, 0.07, 0.34], [cells.sorrelB, 0.2, 0.14, 0.05, 0.27], [cells.sorrelB, -0.21, 0.1, 0.055, 0.26], [cells.sorrel, 0.02, -0.22, 0.045, 0.26]] as const) g.card(cell, v(x, y, z - r), v(0, 0.012, 2 * r), v(-r, 0.01, 0), 0.05, 0.95);
  },
  bramble(g) {
    // canes that rise, bend over and touch the ground again, with leaves all along
    for (let c = 0; c < 6; c++) {
      const a = c * 1.047 + 0.5 * Math.sin(c * 5);
      const [far, high] = [0.75 + 0.3 * noise(c, 1), 0.4 + 0.25 * noise(c, 2)];
      for (let k = 1; k <= 6; k++) {
        const t = k / 6.4;
        const at = round(a, far * t, high * Math.sin(Math.PI * Math.min(1, t * 0.98)) + 0.02);
        for (const s of [-1, 1]) {
          const out = a + s * (0.9 + 0.5 * noise(k, c));
          g.card(cells.bramble, at, round(out, 0.21, 0.05 - 0.05 * t), round(out + Math.PI / 2, 0.1, 0.03 * s), 0.25, 0.7);
        }
      }
    }
  },
  sedge(g) {
    for (let c = 0; c < 4; c++) g.card(cells.sedge, round(c * 2.1, 0.04), round(c * 2.1, 0.06, 0.42), round(c * 0.785, 0.24), 0.5, 0.5);
  },
  sapling(g) {
    const stem = (t: number): THREE.Vector3 => v(0.08 * Math.sin(t * 3), 1.15 * t, 0.06 * t);
    g.card(cells.twig, stem(0.55), v(0.03, 0.5, 0.03), v(0.16, 0, 0.05), 0.5, 0.9);
    for (let k = 0; k < 9; k++) {
      const [t, a] = [0.28 + k * 0.075, k * 2.4];
      const l = 0.46 * (1.1 - 0.6 * t);
      g.card(cells.twig, stem(t), round(a, l, 0.12), round(a + Math.PI / 2, l * 0.42, 0.02), 0.5, 0.85);
    }
    // the little stem is two narrow strips of the twig's middle
    for (const a of [0, Math.PI / 2]) {
      const q = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([s, b]) => g.point(stem(b! * 0.95).add(round(a, 0.009 * s!)), v(0, 1, 0), cells.twig, 0.5 + 0.006 * s!, 0.02 + 0.06 * b!, 0.6));
      g.face(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!);
    }
  },
  spruceling(g) {
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      const [a, l] = [k * 2.4, 0.52 * (1 - t) + 0.08];
      g.card(cells.spruce, v(0, 0.08 + 1.05 * t, 0), round(a, l, 0.1 - 0.12 * (1 - t)), round(a + Math.PI / 2, 0.13 + 0.1 * (1 - t)), 0.12, 0.55);
    }
    for (const a of [0, 1.57]) g.card(cells.spruce, v(0, 0.95, 0), v(0, 0.36, 0), round(a, 0.08), 0.12, 0.8);
  },
};

const mossy = (n: THREE.Vector3): number => 0.55 + 0.45 * Math.max(0, n.y);
const WOODY: Readonly<Record<string, (g: Mesh) => void>> = {
  moss(g) {
    g.dome(v(0, -0.03, 0), 0.34, 0.1, 12, 3, woods.moss, 0.16);
    g.dome(v(0.3, -0.03, 0.12), 0.2, 0.075, 9, 2, woods.moss, 0.14);
    g.dome(v(-0.2, -0.03, 0.29), 0.17, 0.07, 9, 2, woods.moss, 0.14);
  },
  // it lies along x; ../scatter.ts tilts it with the ground
  log(g) {
    g.tube([[v(-1.6, 0.13, 0), 0.19], [v(-0.5, 0.14, 0.04), 0.175], [v(0.7, 0.13, -0.02), 0.16], [v(1.5, 0.11, 0.05), 0.14]], 10, woods.bark, { ends: woods.cut, light: mossy });
    for (const [x, r, z] of [[-1.05, 0.3, 0.02], [0.15, 0.24, 0], [0.62, 0.17, -0.03]] as const) g.dome(v(x, 0.25, z), r, 0.085, 10, 2, woods.moss, 0.14, 0.8);
    g.tube([[v(0.5, 0.2, 0.05), 0.045], [v(0.72, 0.42, 0.22), 0.028], [v(0.8, 0.6, 0.3), 0.015]], 5, woods.bark);
  },
  stump(g) {
    g.tube([[v(0, -0.15, 0), 0.4], [v(0, 0.06, 0), 0.3], [v(0, 0.2, 0), 0.25], [v(0.01, 0.38, 0), 0.24]], 12, woods.bark, { ends: woods.cut, lobes: 0.18, light: (_, k) => 0.6 + 0.12 * k });
    g.dome(v(0.27, -0.03, 0.08), 0.24, 0.14, 9, 2, woods.moss, 0.14);
    g.dome(v(-0.16, -0.03, -0.25), 0.22, 0.17, 9, 2, woods.moss, 0.14);
  },
  twigs(g) {
    for (const [a, x, z, l] of [[0.3, 0, 0, 0.55], [1.5, 0.25, 0.2, 0.38], [2.6, -0.2, 0.25, 0.45], [4.1, 0.1, -0.3, 0.3]] as const) {
      const mid = v(x, 0.02, z);
      g.tube([[mid.clone().add(round(a, -l)), 0.014], [mid.clone().add(round(a + 0.12, l * 0.1, 0.018)), 0.011], [mid.clone().add(round(a, l)), 0.005]], 4, woods.bark, { light: mossy });
    }
  },
  mushrooms: (g) => caps(g, woods.cap, 7, 0.036, 0.075, 0.55),
  agarics: (g) => caps(g, woods.red, 3, 0.06, 0.13, 0.42),
};

function caps(g: Mesh, cell: number, n: number, r: number, high: number, flat: number): void {
  for (let i = 0; i < n; i++) {
    const own = 0.65 + 0.6 * noise(i, cell);
    const at = round(i * 2.4, 0.055 * Math.sqrt(i) * (r / 0.036));
    const top = at.clone().add(v(0.01 * Math.sin(i * 3), high * own, 0.01 * Math.cos(i * 3)));
    g.tube([[at.clone().setY(-0.02), r * 0.3 * own], [top, r * 0.22 * own]], 5, woods.stem);
    // from below as well: a flat cone closes the cap
    const under = g.point(top.clone().add(v(0, 0.002, 0)), v(0, -1, 0), woods.stem, 0.5, 0.5, 0.6);
    const rim = Array.from({ length: 9 }, (_, s) => g.point(top.clone().add(round((s / 8) * Math.PI * 2, r * own, -0.006)), v(0, -1, 0), woods.stem, 0.5 + 0.4 * Math.cos(s), 0.5, 0.5));
    for (let s = 0; s < 8; s++) g.face(under, rim[s]!, rim[s + 1]!);
    g.dome(top.clone().add(v(0, -0.006, 0)), r * own, r * own * 2 * flat, 8, 3, cell, 0, 0.75);
  }
}

const flatNormal = (): THREE.DataTexture => {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
};

/** All meshes of the forest floor by the kinds of rules.ts. */
export function floorParts(): Map<string, Part[]> {
  const normalMap = flatNormal();
  const src = new THREE.MeshStandardMaterial({ name: 'forest floor leaves', map: leafPicture().texture('forest floor leaves', true), normalMap });
  src.userData.translucency = 0.35; // little light comes through a plant this low
  const leaves = foliageMaterial(src);
  const wood = barkMaterial(new THREE.MeshStandardMaterial({ name: 'forest floor wood', map: woodPicture().texture('forest floor wood', true), normalMap }));
  const out = new Map<string, Part[]>();
  for (const [list, material] of [[LEAFY, leaves], [WOODY, wood]] as const) for (const [name, shape] of Object.entries(list)) {
    const g = new Mesh();
    shape(g);
    const geometry = g.done();
    const stout = STOUT[name];
    if (stout) geometry.scale(...stout);
    out.set(name, [{ geometry, material }]);
  }
  return out;
}
