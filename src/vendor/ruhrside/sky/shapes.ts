// The shapes clouds are made of: soft noise in space, soft noise on a plane, and a piece of sky with heaps of cloud in it,
// worked out from the file `cumulus.bin`. Pure numbers, for a worker and for tests. See ../README.md.
import { between, clamp, mix } from '../sums';

/** The piece of sky, metres: how wide, how high, how many places across and up; how steeply far distances are pressed together. */
export const PIECE = { W: 14400, H: 1600, N: 160, M: 32, K: 300 } as const;
/** Places across in the file, metres for each step of its numbers, and how far below the clouds' base it begins. */
const FILE = 160;
const STEP = 6;
const BELOW = 95;
/** Bytes of the unpacked file: two fields of distances, many clouds and few, and how much water they hold. */
export const FILE_BYTES = 2 * FILE * PIECE.M * FILE + (FILE / 2) * (PIECE.M / 2) * (FILE / 2);

export function mulberry(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 1831565813) >>> 0;
    let e = t;
    e = Math.imul(e ^ (e >>> 15), e | 1);
    e ^= e + Math.imul(e ^ (e >>> 7), e | 61);
    return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
  };
}

/** 64³ places of two numbers: heaps and wisps. It goes on without a seam on all sides. */
export function puffs(): Uint8Array<ArrayBuffer> {
  const rnd = mulberry(815);
  const total = 64 ** 3;
  const out = new Uint8Array(total * 2);
  const heaps = new Float32Array(total);
  const wisps = new Float32Array(total);
  const at = (x: number, y: number, z: number): number => ((z & 63) * 64 + (y & 63)) * 64 + (x & 63);
  for (const [n, share] of [[4, 0.64], [12, 0.36]] as const) {
    const wide = 64 / n;
    const top = new Float32Array(total);
    for (let t = 0; t < n ** 3; t++) {
      const x0 = ((t % n) + rnd()) * wide;
      const y0 = ((Math.floor(t / n) % n) + rnd()) * wide;
      const z0 = (Math.floor(t / n ** 2) + rnd()) * wide;
      const high = 0.55 + 0.95 * rnd();
      const r = 0.75 * wide * high;
      for (let z = Math.ceil(z0 - r); z <= z0 + r; z++) {
        for (let y = Math.ceil(y0 - r); y <= y0 + r; y++) {
          const left = 1 - ((z - z0) ** 2 + (y - y0) ** 2) / r ** 2;
          if (left <= 0) continue;
          const row = at(0, y, z);
          for (let x = Math.ceil(x0 - r); x <= x0 + r; x++) {
            const v = high * (left - ((x - x0) / r) ** 2);
            const i = row + (x & 63);
            if (v > top[i]!) top[i] = v;
          }
        }
      }
    }
    for (let i = 0; i < total; i++) heaps[i]! += share * top[i]!;
  }
  /** Even noise with `t` cells across. */
  const cells = (t: number): Float32Array => {
    let n: Float32Array = Float32Array.from({ length: t ** 3 }, rnd);
    for (let turn = 0; turn < 3; turn++) {
      const e = n.length / t;
      const r = new Float32Array(e * 64);
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * t;
        const o = Math.floor(a);
        const s = (a - o) ** 2 * (3 - 2 * (a - o));
        const [c, l] = [o * e, ((o + 1) % t) * e];
        for (let k = 0; k < e; k++) r[k * 64 + i] = n[c + k]! * (1 - s) + n[l + k]! * s;
      }
      n = r;
    }
    return n;
  };
  const bend = cells(4);
  for (const [e, n] of [[4, 1], [8, 0.62], [16, 0.38], [32, 0.2]] as const) {
    const r = cells(e);
    for (let i = 0; i < total; i++) wisps[i]! += n * (2 * r[i]! - 1);
  }
  const drawn = wisps.map((_, i) => {
    const [x, y, z] = [i % 64, Math.floor(i / 64) % 64, Math.floor(i / 4096)];
    const off = (a: number, b: number, c: number): number => ((bend[at(x + a, y + b, z + c)]! - 0.5) * 64) / 4;
    const [l, u, d] = [x + off(0, 0, 0), y + off(21, 9, 40), z + off(47, 33, 14)];
    const [f, p, m] = [Math.floor(l), Math.floor(u), Math.floor(d)];
    const [h, g, k] = [l - f, u - p, d - m];
    const v = (e: number, t: number): number => wisps[at(f, p + e, m + t)]! * (1 - h) + wisps[at(f + 1, p + e, m + t)]! * h;
    return (v(0, 0) * (1 - g) + v(1, 0) * g) * (1 - k) + (v(0, 1) * (1 - g) + v(1, 1) * g) * k;
  });
  [heaps, drawn].forEach((e, r) => {
    const mean = e.reduce((a, b) => a + b, 0) / total;
    const wide = Math.sqrt(e.reduce((a, b) => a + (b - mean) ** 2, 0) / total);
    for (let i = 0; i < total; i++) out[i * 2 + r] = clamp(Math.round(255 * (0.5 + (0.15 * (e[i]! - mean)) / wide)), 0, 255);
  });
  return out;
}

/** 256² places: soft noise, and the same moved elsewhere in green. */
export function flatNoise(): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(256 * 256 * 4);
  const sum = new Float32Array(256 * 256);
  const rnd = mulberry(4711);
  for (let e = 8, r = 0.5; e <= 64; e *= 2, r *= 0.55) {
    const grid = Array.from({ length: e * e }, () => rnd());
    const g = (t: number, n: number): number => grid[(n % e) * e + (t % e)]!;
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const [o, s] = [(x / 256) * e, (y / 256) * e];
        const [c, l] = [Math.floor(o), Math.floor(s)];
        const u = (o - c) ** 2 * (3 - 2 * (o - c));
        const d = (s - l) ** 2 * (3 - 2 * (s - l));
        sum[y * 256 + x]! += r * ((g(c, l) * (1 - u) + g(c + 1, l) * u) * (1 - d) + (g(c, l + 1) * (1 - u) + g(c + 1, l + 1) * u) * d);
      }
    }
  }
  let [lo, hi] = [Infinity, -Infinity];
  for (const v of sum) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
  sum.forEach((v, i) => out.fill(Math.round(((v - lo) / (hi - lo)) * 255), i * 4, i * 4 + 4));
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) out[(y * 256 + x) * 4 + 1] = out[(((y + 93) % 256) * 256 + ((x + 141) % 256)) * 4]!;
  return out;
}

/** Carries distances on from place to place, sideways without an end, up and down to the rim. `t`: 1 = free of cloud, -1 = in it. */
function spreadOut(e: Float32Array, t: number, n: number, r: number, i: number, a: number): void {
  const o = i * Math.SQRT2;
  const s = new Int32Array(4);
  const c = [o, Math.hypot(o, a), Math.hypot(o, a), Math.hypot(i, a)];
  const l = [i, c[3]!, c[3]!, a];
  for (let turn = 0; turn < 4; turn++) {
    const u = turn % 2 ? -1 : 1;
    for (let q = 0; q < n; q++) {
      const z = u > 0 ? q : n - 1 - q;
      const d = ((z - u + n) % n) * r;
      for (let w = 0; w < r; w++) {
        const f = u > 0 ? w : r - 1 - w;
        const p = (z * r + f) * n;
        const out = (h: number): boolean => h < 0 || h >= r;
        s[0] = (d + f) * n;
        s[1] = out(f - 1) ? -1 : s[0]! - n;
        s[2] = out(f + 1) ? -1 : s[0]! + n;
        s[3] = out(f - u) ? -1 : p - u * n;
        for (let k = 0; k < n; k++) {
          const x = u > 0 ? k : n - 1 - k;
          const left = x ? x - 1 : n - 1;
          const right = x < n - 1 ? x + 1 : 0;
          const was = t * e[p + x]!;
          if (was <= 0) continue;
          let m = Math.min(was, t * e[p + (u > 0 ? left : right)]! + i);
          for (let g = 0; g < 4; g++) if (s[g]! >= 0) m = Math.min(m, t * e[s[g]! + left]! + c[g]!, t * e[s[g]! + x]! + l[g]!, t * e[s[g]! + right]! + c[g]!);
          if (m < was) e[p + x] = t * m;
        }
      }
    }
  }
}

/** An empty piece: no cloud anywhere, for the time until the file is there. */
export function emptyPiece(): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(PIECE.N * PIECE.M * PIECE.N * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = out[i + 1] = 1;
    out[i + 3] = 255;
  }
  return out;
}

/** The piece from the unpacked file. x, y: how far inside a cloud a place is where there are few and many, z: water, w: how open it lies. */
export function pieceOf(e: Uint8Array): Uint8Array<ArrayBuffer> {
  if (e.length !== FILE_BYTES) throw new Error(`the clouds' file has ${e.length} bytes instead of ${FILE_BYTES}`);
  const { W, H, N: r, M: i, K } = PIECE;
  const [o, s] = [W / r, H / i];
  const c = r * i * r;
  const out = new Uint8Array(c * 4);
  const [d, f] = [r / 2, i / 2];
  const heightOf = (n: number): number => ((Math.floor(n / r) % i) + 0.5) * s - BELOW;
  const [few, many] = [0, 1].map((k) => Float32Array.from({ length: c }, (_, n) => (e[k * c + n]! - 128) * STEP)) as [Float32Array, Float32Array];
  /** Close to a rim the file knows how far it is; farther off that is worked out here, on a grid half as fine. */
  const farther = (v: Float32Array, most: number): void => {
    const [inside, outside] = [new Float32Array(d * f * d), new Float32Array(d * f * d)];
    const near = new Int32Array(2 * r);
    const part = (n: number): number => (n & 1 ? 0.25 : 0.75);
    for (let n = 0; n < r; n++) {
      near[2 * n] = (((n - 1) >> 1) + d) % d;
      near[2 * n + 1] = (near[2 * n]! + 1) % d;
    }
    for (let z = 0, at = 0; z < d; z++) {
      for (let y = 0; y < f; y++) {
        for (let x = 0; x < d; x++, at++) {
          let [l, u] = [-1e4, 1e4];
          for (let n = 0; n < 8; n++) {
            const a = v[((2 * z + (n >> 2)) * i + 2 * y + ((n >> 1) & 1)) * r + 2 * x + (n & 1)]!;
            if (a > l) l = a;
            if (a < u) u = a;
          }
          inside[at] = l < -110 ? -1e4 : l;
          outside[at] = u > 110 ? 1e4 : u;
        }
      }
    }
    spreadOut(inside, -1, d, f, 2 * o, 2 * s);
    spreadOut(outside, 1, d, f, 2 * o, 2 * s);
    for (let z = 0, at = 0; z < r; z++) {
      for (let y = 0; y < i; y++) {
        const [lo, hi] = [Math.max((y - 1) >> 1, 0), Math.min((y + 1) >> 1, f - 1)];
        const [m, h] = [part(z), part(y)];
        const [g, k] = [near[2 * z]! * f, near[2 * z + 1]! * f];
        const [A, B, C, D] = [(g + lo) * d, (g + hi) * d, (k + lo) * d, (k + hi) * d];
        for (let x = 0; x < r; x++, at++) {
          const was = v[at]!;
          if (was > -90 && was < 90) continue;
          const src = was > 0 ? outside : inside;
          const [p, q, w] = [near[2 * x]!, near[2 * x + 1]!, part(x)];
          const line = (row: number): number => mix(src[row + p]!, src[row + q]!, w);
          const far = mix(mix(line(A), line(B), h), mix(line(C), line(D), h), m);
          v[at] = was > 0 ? Math.min(Math.max(was, far - 40), most) : Math.min(was, far);
        }
      }
    }
  };
  farther(few, 260);
  farther(many, 260);
  const full = new Float32Array(c);
  for (let n = 0; n < c; n++) if (heightOf(n) > -10) full[n] = mix(clamp(0.5 + many[n]! / 90, 0, 1), clamp(0.5 + few[n]! / 90, 0, 1), between(-250, -50, few[n]!));
  /** Softens `times` over; upwards it looks `up` places far, so that what lies under much cloud is shut in. */
  const soften = (from: Float32Array, times: number, up: number): Float32Array => {
    let [v, a]: Float32Array[] = [from, new Float32Array(c)] as [Float32Array, Float32Array];
    for (let t = 0; t < times; t++) {
      for (let row = 0; row < c; row += r) for (let n = 0; n < r; n++) a[row + n] = (v[row + (n ? n - 1 : r - 1)]! + v[row + n]! + v[row + (n < r - 1 ? n + 1 : 0)]!) / 3;
      for (let z = 0; z < r; z++) {
        const [x, y, w] = [((z + r - 1) % r) * i * r, z * i * r, ((z + 1) % r) * i * r];
        for (let n = 0; n < i * r; n++) v[y + n] = (a[x + n]! + a[y + n]! + a[w + n]!) / 3;
      }
      for (let z = 0, at = 0; z < r; z++) {
        for (let y = 0; y < i; y++) {
          for (let x = 0; x < r; x++, at++) {
            let sum = 0;
            for (let k = y ? -1 : 0, end = Math.min(up, i - 1 - y); k <= end; k++) sum += v[at + k * r]!;
            a[at] = (y ? sum : sum + v[at]!) / (up + 2);
          }
        }
      }
      [v, a] = [a, v];
    }
    return v;
  };
  const wet = soften(Float32Array.from({ length: c }, (_, n) => e[2 * c + ((Math.floor(n / r / i) >> 1) * f + ((Math.floor(n / r) % i) >> 1)) * d + ((n % r) >> 1)]! / 16), 1, 1);
  const shut = soften(full, 2, 3);
  for (let n = 0; n < c; n++) {
    const t = heightOf(n);
    for (const [k, v] of [few, many].entries()) {
      const m = v[n]!;
      const apart = Math.abs(m - t);
      const rim = Math.min(m, t) - (apart < 140 ? (140 - apart) ** 2 / 560 : 0);
      out[n * 4 + k] = clamp(Math.round(127.5 + (127.5 * rim) / (Math.abs(rim) + K)), 1, 254);
    }
    out[n * 4 + 2] = Math.round(255 * clamp(wet[n]!, 0, 1));
    out[n * 4 + 3] = Math.round(255 * clamp(1.12 * (1 - shut[n]!), 0, 1));
  }
  return out;
}

/** The same, half as fine, for weak graphics cards. */
export function coarser(e: Uint8Array): Uint8Array<ArrayBuffer> {
  const { N, M } = PIECE;
  const out = new Uint8Array(e.length / 4);
  const next = N * M * 4;
  for (let z = 0, o = 0; z < N; z += 2) {
    for (let y = 0; y < M; y++) {
      for (let x = 0; x < N; x += 2) for (let k = 0, u = ((z * M + y) * N + x) * 4; k < 4; k++, u++) out[o++] = (e[u]! + e[u + 4]! + e[u + next]! + e[u + next + 4]! + 2) >> 2;
    }
  }
  return out;
}
