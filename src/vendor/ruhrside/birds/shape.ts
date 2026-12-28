// The shape of a bird, from ruhrside.com: body, tail and legs, and wings both folded and spread. +z is ahead, y = 0 the ground.
import * as THREE from 'three';

/** Metres from its feet to the middle of its body, at size 1 (a pigeon). */
export const HIP = 0.1;
const PART = { back: 0, belly: 1, neck: 2, head: 3, beak: 4, leg: 5, wing: 6, bar: 7, tip: 8, tail: 9, tailTip: 10 } as const;
export const PARTS = Object.keys(PART).length;
export const PART_AT = PART;
/** Colours in the order of the parts, and how wide its wings are. 0–4 pigeons, 5 crow, 6 gull are theirs; 7 sparrow and 8 blackbird this game's. */
export const LOOKS: readonly (readonly [colours: readonly string[], wide: number])[] = [
  [['8f959c', '8b9199', '46564f', '565e68', '3a3838', 'b0493f', 'a9aeb3', '25272b', '53575d', '8d9399', '2c2e33'], 1],
  [['7a8088', '757b84', '3f4e4a', '4a525c', '3a3838', 'b0493f', '5d626a', '2c2e33', '43474d', '7c828a', '2a2c30'], 1],
  [['3f4247', '3c3f45', '2f3f3a', '33373d', '2c2b2b', 'a0443b', '34373c', '26282c', '2c2e32', '3c3f45', '202226'], 1],
  [['978d88', '9d948f', '6f4b40', '846a61', '4a403d', 'b0493f', 'a79e99', '744a3c', '8f8681', '968c87', '7d726d'], 1],
  [['c9c8c4', 'd2d1cd', 'a3a19b', 'c4c3bf', 'b5a79a', 'b0493f', 'd5d4d0', '8a8c90', 'b9b9b7', 'cfcecb', '9b9c9e'], 1],
  [['17181b', '1b1c1f', '16181c', '141518', '18181a', '1b1b1c', '1a1b20', '17181c', '121317', '17181b', '121316'], 1.12],
  [['d9dadb', 'e8e8e6', 'e9e9e7', 'e6e4df', 'a5402f', 'a5402f', 'a9b0b8', 'b4bac0', '1c1d20', 'e8e8e6', 'deded8'], 1.35],
  [['7b5f43', 'a39a8c', '6d4f3c', '6a625c', '3b342d', '8f6b52', '7a5636', 'd8cfc0', '4b3a2b', '5d4938', '4a3a2d'], 0.9],
  [['1b1a1b', '1d1c1d', '1a191a', '181718', 'd98a1f', '3a2f28', '1e1d1e', '1a191a', '161516', '1a191a', '141314'], 0.92],
];

type P3 = [number, number, number];
type Sheet = (u: number, v: number) => P3;
type Row = readonly number[];

/** Smoothly through the rows of a table. */
const through = (rows: readonly Row[], t: number): number[] => {
  const n = Math.min(rows.length - 2, Math.floor(t));
  const r = t - n;
  const [i, a, o, s] = [rows[Math.max(0, n - 1)]!, rows[n]!, rows[n + 1]!, rows[Math.min(rows.length - 1, n + 2)]!];
  return a.map((e, k) => 0.5 * (2 * e + (o[k]! - i[k]!) * r + (2 * i[k]! - 5 * e + 4 * o[k]! - s[k]!) * r * r + (3 * e - i[k]! - 3 * o[k]! + s[k]!) * r ** 3));
};
const along = (points: readonly (readonly [number, number])[], t: number): number => {
  let n = 0;
  while (n < points.length - 2 && t > points[n + 1]![0]) n++;
  const [[a, from], [b, to]] = [points[n]!, points[n + 1]!];
  return from + (to - from) * Math.min(1, Math.max(0, (t - a) / (b - a)));
};

const BODY: Row[] = [
  [-0.15, 0.012, 0.006, 0.005], [-0.12, 0.008, 0.028, 0.02], [-0.07, 0, 0.048, 0.042], [-0.01, -0.004, 0.058, 0.054], [0.045, 0, 0.056, 0.055], [0.08, 0.014, 0.044, 0.044],
  [0.105, 0.034, 0.03, 0.032], [0.123, 0.05, 0.023, 0.025], [0.14, 0.06, 0.021, 0.022], [0.152, 0.0605, 0.0175, 0.019], [0.16, 0.059, 0.011, 0.0125], [0.1645, 0.0575, 0.0045, 0.006],
];
const BEAK: Row[][] = [
  [[0.154, 0.0605, 0.0062, 0.0052], [0.1605, 0.0605, 0.0062, 0.0058], [0.166, 0.0582, 0.0042, 0.0036], [0.175, 0.0555, 0.0032, 0.0028], [0.183, 0.0515, 0.0022, 0.0026], [0.1865, 0.0475, 6e-4, 8e-4]],
  [[0.154, 0.0545, 0.0052, 0.003], [0.166, 0.0532, 0.0036, 0.002], [0.1815, 0.0495, 8e-4, 8e-4]],
];
const FRONT = [[0, 0.055], [0.38, 0.085], [0.6, 0.062], [0.85, 0.005], [1, -0.05]] as const;
const BACK = [[0, -0.075], [0.3, -0.06], [0.5, -0.055], [0.8, -0.07], [1, -0.07]] as const;

export function birdShape(): THREE.BufferGeometry {
  const at: Record<'position' | 'normal' | 'aSpread' | 'aSpreadN' | 'aInfo' | 'aGrid', number[]> = { position: [], normal: [], aSpread: [], aSpreadN: [], aInfo: [], aGrid: [] };
  /** A sheet of rows × columns, shut and spread; `info`: which part, how far along, which side, which colour. */
  const sheet = (rows: number, columns: number, shut: Sheet, spread: Sheet, info: (u: number, v: number) => readonly [number, number, number, number], turned = false): void => {
    const normal = (s: Sheet) => (u: number, v: number): P3 => {
      const e = 0.001;
      const p = (a: number, b: number): THREE.Vector3 => new THREE.Vector3(...s(a, b));
      const n = p(Math.min(1, u + e), v).sub(p(Math.max(0, u - e), v)).cross(p(u, Math.min(1, v + e)).sub(p(u, Math.max(0, v - e))));
      if (n.lengthSq() < 1e-26) n.set(0, 0, 1);
      n.normalize();
      return (turned ? n.negate() : n).toArray();
    };
    const [n1, n2] = [normal(shut), normal(spread)];
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      const corners = [[r, c], [r + 1, c], [r + 1, c + 1], [r, c + 1]].map(([a, b]) => [a! / rows, b! / columns] as const);
      const middle = info((r + 0.5) / rows, (c + 0.5) / columns);
      for (const k of turned ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
        const [u, v] = corners[k]!;
        const own = info(u, v);
        at.position.push(...shut(u, v));
        at.aSpread.push(...spread(u, v));
        at.normal.push(...n1(u, v));
        at.aSpreadN.push(...n2(u, v));
        at.aInfo.push(middle[0], own[1], middle[2], own[3]);
        at.aGrid.push(u, v);
      }
    }
  };
  const tube = (rows: Row[]): Sheet => (u, v) => {
    const r = through(rows, u * (rows.length - 1));
    const a = v * Math.PI * 2;
    return [Math.sin(a) * Math.max(5e-4, r[2]!), r[1]! + Math.cos(a) * Math.max(5e-4, r[3]!), r[0]!];
  };
  const body = tube(BODY);
  sheet(44, 20, body, body, (u, v) => {
    const a = u * 11;
    return [0, Math.min(1, Math.max(0, (body(u, v)[2] - 0.06) / 0.07)), 0, a > 7 ? PART.head : a > 4.4 ? PART.neck : Math.cos(v * Math.PI * 2) > -0.1 ? PART.back : PART.belly];
  }, true);
  BEAK.forEach((rows, i) => sheet(i ? 4 : 9, 8, tube(rows), tube(rows), () => [0, 1, 0, PART.beak], true));
  for (const side of [1, -1]) {
    const eye: Sheet = (u, v) => {
      const [r, a, big] = [u * 1.9, v * Math.PI * 2, 0.0046];
      return [side * (0.0176 + Math.cos(r) * big * 0.75), 0.0638 + Math.sin(r) * Math.cos(a) * big, 0.1455 + Math.sin(r) * Math.sin(a) * big];
    };
    sheet(4, 10, eye, eye, () => [0, 1, side, PARTS], side < 0);
  }
  const tail = (wide: number): Sheet => (u, v) => [
    (v - 0.5) * (0.035 + u * wide),
    0.016 - u * 0.018 - Math.abs(v - 0.5) * 0.008,
    -0.11 - u * (0.12 - (0.012 * (v - 0.5) ** 2 * 4 + 0.004 * Math.abs(Math.sin(v * Math.PI * 6))) * u),
  ];
  sheet(8, 12, tail(0.03), tail(0.13), (u) => [3, 0, 0, u > 0.66 ? PART.tailTip : PART.tail], true);
  const fingers = (u: number): number => (0.006 + 0.02 * Math.max(0, (u - 0.6) / 0.4)) * Math.abs(Math.sin(u * Math.PI * 17)) ** 0.6;
  for (const side of [1, -1]) {
    sheet(30, 10, (u, v) => {
      const a = 0.45 + v * 1.45 * (1 - u * 0.72);
      const o = (1 + 0.05 * Math.sin(Math.PI * v) * (1 - u)) * (1 - 0.26 * Math.max(0, 1 - u / 0.16) ** 2);
      return [side * Math.sin(a) * (0.061 - 0.04 * u * u) * o, 0.004 + Math.cos(a) * 0.06 * (1 - 0.35 * u) * o, 0.07 - u * 0.275 - v * 0.02 * (1 - u)];
    }, (u, v) => [side * (0.04 + u * 0.285), 0.034 + 0.02 * Math.sin(u * 2.4) - 0.014 * v * v, along(FRONT, u) * (1 - v) + (along(BACK, u) - fingers(u)) * v], (u) => [1, u, side, PART.wing], side < 0);
  }
  for (const side of [1, -1]) {
    const x = side * 0.024;
    /** A thin tube along a line; `lies`: which way it goes, null = upright. */
    const limb = (line: (u: number) => readonly [number, number, number, number], lies: number | null): Sheet => (u, v) => {
      const [a, b, c, r] = line(u);
      const t = v * 6.2832;
      return lies === null ? [a + Math.sin(t) * r, b, c + Math.cos(t) * r] : [a + Math.sin(t) * r * Math.cos(lies), b + Math.cos(t) * r, c - Math.sin(t) * r * Math.sin(lies)];
    };
    const leg = limb((u) => [x, 0.082 * (1 - u) - HIP + 0.004, -0.008 + u * 0.004, 0.0034 + 0.009 * Math.max(0, 1 - u * 2.6) ** 2], null);
    sheet(6, 7, leg, leg, (u) => [2, u, side, u < 0.22 ? PART.belly : PART.leg]);
    for (const [way, long] of [[-0.5, 0.027], [0, 0.034], [0.5, 0.027], [Math.PI, 0.017]] as const) {
      const toe = limb((u) => [x + Math.sin(way) * long * u, -0.0962 + 0.0016 * Math.sin(u * 3.1) - 0.0012 * u, -0.004 + Math.cos(way) * long * u, 0.0031 - 0.0022 * u], way);
      sheet(4, 6, toe, toe, () => [2, 1, side, PART.leg]);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries(at)) g.setAttribute(name, new THREE.Float32BufferAttribute(values, name === 'aInfo' ? 4 : name === 'aGrid' ? 2 : 3));
  return g;
}
