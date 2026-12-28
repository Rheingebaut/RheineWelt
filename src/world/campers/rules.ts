// The long-term campers at the lake, without a picture: which caravan and which garden a pitch has, where things and people
// are on it, and how many are out by month, hour and weather. Pitches: content/camp/pitches.json of the region (laid out
// by its tools/camp/pitches.py), names and gate: content/camp/residents.json.
import plan from '@region/content/camp/pitches.json';
import hand from '@region/content/camp/residents.json';
import type { BoxCollision } from '../../core/types';
import type { Reveller } from '../../game/events/shared/crowd';

export type Spot = readonly [x: number, z: number, compass: number];
export interface Pitch {
  id: string;
  /** The middle of its front edge. */
  x: number;
  z: number;
  /** Radians; its own −z looks to the lane it opens to, +z away from it. */
  heading: number;
  home: number;
  garden: number;
  /** 0 … 1: who is there first when the season begins, and how old and grey the paint is. */
  chance: number;
}
export interface Site {
  id: string;
  map: string;
  name: string;
  real: string;
  line: string;
  board: Spot;
  flags: readonly (readonly [number, number])[];
  kiosk: Spot | null;
  wash: Spot | null;
  strollers: number;
  lamps: readonly (readonly [number, number])[];
  ways: readonly (readonly (readonly [number, number])[])[];
  pitches: readonly Pitch[];
}

export const TEXT = hand.text;
/** Kinds of caravans with their porch, kinds of gardens. */
export const HOMES = 6;
export const GARDENS = 6;
/** Width and depth of a pitch. */
export const [WIDE, DEEP] = plan.size as [number, number];

export const dice = (i: number, k: number): number => {
  const v = Math.sin(i * 113.3 + k * 217.9) * 43758.5453;
  return v - Math.floor(v);
};
const numberOf = (id: string): number => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7);
const rad = (compass: number): number => (-compass * Math.PI) / 180;

export const SITES: readonly Site[] = plan.sites.map((p) => {
  const h = hand.sites.find((o) => o.id === p.id)!;
  return {
    id: p.id, map: h.map, name: h.name, real: h.real, line: h.line, strollers: h.strollers,
    board: h.board as unknown as Spot, flags: h.flags as unknown as [number, number][],
    kiosk: (h.kiosk ?? null) as unknown as Spot | null, wash: (h.wash ?? null) as unknown as Spot | null,
    lamps: p.lamps as [number, number][], ways: p.ways as [number, number][][],
    pitches: (p.pitches as [string, number, number, number][]).map(([id, x, z, to]) => {
      const n = numberOf(id);
      return { id, x, z, heading: rad(to), home: Math.floor(dice(n, 1) * HOMES), garden: Math.floor(dice(n, 2) * GARDENS), chance: dice(n, 3) };
    }),
  };
});

/** From the frame of something that stands at (x, z) to the world. */
export function placed(at: { x: number; z: number; heading: number }, u: number, w: number): { x: number; z: number } {
  const [s, c] = [Math.sin(at.heading), Math.cos(at.heading)];
  return { x: at.x + c * u + s * w, z: at.z - s * u + c * w };
}

// ---------------------------------------------------------------- what stands where on a pitch

/** The caravan, its porch before it, both by their middle and half sizes. */
export const CARAVAN = { x: 0.3, z: 8.3, hx: 2.75, hz: 1.08 };
export const PORCH = { z0: 4.6, z1: 7.24 };
/** Porch per home: from, to (x), and what it is made of. */
export const PORCHES: readonly { x0: number; x1: number; kind: 'cloth' | 'boards' | 'roof'; cloth: readonly [string, string] }[] = [
  { x0: -2.2, x1: 2.2, kind: 'cloth', cloth: ['#2f6b45', '#ece6d2'] },
  { x0: -1.9, x1: 2.3, kind: 'boards', cloth: ['#7a5232', '#e9e2d0'] },
  { x0: -2.2, x1: 2.0, kind: 'cloth', cloth: ['#28548c', '#e6e4dc'] },
  { x0: -2.3, x1: 2.6, kind: 'roof', cloth: ['#d9a63a', '#f0ead8'] },
  { x0: -1.6, x1: 2.4, kind: 'boards', cloth: ['#e8e4da', '#7f8f96'] },
  { x0: -2.0, x1: 2.4, kind: 'cloth', cloth: ['#8f4a26', '#e6cf9a'] },
];

type Fence = 'pickets' | 'hedge' | 'rails' | 'none';
export interface Garden {
  fence: Fence;
  /** The side towards the left neighbour. */
  side: Fence;
  /** Middle of the gap in the front fence, and of the paved way to the porch. */
  gate: number;
  table: readonly [number, number];
  /** x, z, and where the sitter looks (radians in the pitch's frame, 0 = −z). */
  chairs: readonly (readonly [number, number, number])[];
  parasol: readonly [string, string] | null;
  grill: readonly [number, number] | null;
  /** Somebody waters the flowers here, looking so. */
  bed: readonly [number, number, number];
  gnomes: readonly (readonly [number, number])[];
  shed: readonly [number, number] | null;
  dryer: readonly [number, number] | null;
  flag: readonly [number, number] | null;
  bikes: boolean;
  /** Two children play here, across. */
  lawn: readonly [number, number] | null;
}
/** Everything lies between the front edge (z = 0) and the porch; the shed is at the back, beside the caravan. */
export const GARDEN: readonly Garden[] = [
  { fence: 'pickets', side: 'hedge', gate: 1.2, table: [-1.9, 2.9], chairs: [[-2.75, 2.9, -Math.PI / 2], [-1.05, 2.9, Math.PI / 2], [-1.9, 3.75, 0]], parasol: ['#c8372c', '#f2ead6'], grill: [-3.7, 1.5], bed: [3.0, 1.35, 0], gnomes: [[3.8, 0.95], [2.4, 0.9], [-4.1, 0.9]], shed: [4.0, 8.9], dryer: null, flag: [4.2, 3.8], bikes: false, lawn: null },
  { fence: 'hedge', side: 'pickets', gate: -1.0, table: [2.3, 2.7], chairs: [[1.45, 2.7, -Math.PI / 2], [3.15, 2.7, Math.PI / 2]], parasol: ['#e2b23a', '#f5efdc'], grill: null, bed: [-3.2, 1.6, 0], gnomes: [[-3.9, 1.2]], shed: null, dryer: [-3.6, 5.6], flag: null, bikes: true, lawn: null },
  { fence: 'rails', side: 'hedge', gate: 0.4, table: [-2.6, 3.3], chairs: [[-3.45, 3.3, -Math.PI / 2], [-1.75, 3.3, Math.PI / 2], [-2.6, 4.15, 0], [-2.6, 2.45, Math.PI]], parasol: null, grill: [-3.9, 5.9], bed: [3.4, 1.4, 0], gnomes: [], shed: [4.0, 8.9], dryer: null, flag: null, bikes: false, lawn: [2.7, 2.9] },
  { fence: 'none', side: 'hedge', gate: 0.2, table: [2.6, 3.2], chairs: [[1.75, 3.2, -Math.PI / 2], [3.45, 3.2, Math.PI / 2], [2.6, 4.05, 0]], parasol: ['#3c7d55', '#efe8d2'], grill: [3.9, 5.6], bed: [-2.4, 1.4, 0], gnomes: [[-3.4, 1.0], [-2.9, 0.8]], shed: null, dryer: null, flag: null, bikes: true, lawn: null },
  { fence: 'pickets', side: 'rails', gate: -0.6, table: [2.4, 2.6], chairs: [[1.55, 2.6, -Math.PI / 2], [3.25, 2.6, Math.PI / 2]], parasol: ['#2d6394', '#f0ede2'], grill: [3.8, 4.4], bed: [-3.1, 1.5, 0], gnomes: [[-3.8, 1.0], [-2.3, 0.9], [-3.1, 0.75], [1.3, 0.9]], shed: [-4.0, 8.9], dryer: [-3.5, 5.4], flag: null, bikes: false, lawn: null },
  { fence: 'hedge', side: 'none', gate: 0.8, table: [-2.2, 2.8], chairs: [[-3.05, 2.8, -Math.PI / 2], [-1.35, 2.8, Math.PI / 2]], parasol: ['#cf6a2c', '#f3e6c8'], grill: null, bed: [3.2, 1.5, 0], gnomes: [[2.5, 1.05]], shed: [-4.0, 8.9], dryer: null, flag: null, bikes: true, lawn: [3.0, 3.6] },
];
/** Height of fences. */
export const FENCE = 0.78;
/** Free width of a gate. */
export const GATE = 1.3;
export const SLAB = 0.05;

/** Walls and fences of a pitch as solids; `y` = the ground there. Tables, chairs and pots give way: nobody gets stuck between them. */
export function solidsOf(p: Pitch, y: number): BoxCollision[] {
  const g = GARDEN[p.garden]!;
  const box = (u: number, w: number, hx: number, hz: number, high: number): BoxCollision => ({ ...placed(p, u, w), y0: y - 0.4, y1: y + high, hx, hz, rotation: p.heading });
  const porch = PORCHES[p.home]!;
  const out = [box(CARAVAN.x, CARAVAN.z, CARAVAN.hx, CARAVAN.hz, 2.6)];
  if (porch.kind !== 'roof') out.push(box((porch.x0 + porch.x1) / 2, (PORCH.z0 + PORCH.z1) / 2, (porch.x1 - porch.x0) / 2, (PORCH.z1 - PORCH.z0) / 2, 2.3));
  if (g.shed) out.push(box(g.shed[0], g.shed[1], 0.62, 0.85, 2));
  if (g.fence !== 'none') for (const [a, b] of [[-WIDE / 2 + 0.1, g.gate - GATE / 2], [g.gate + GATE / 2, WIDE / 2 - 0.1]] as const) if (b - a > 0.2) out.push(box((a + b) / 2, 0.25, (b - a) / 2, g.fence === 'hedge' ? 0.22 : 0.05, FENCE));
  if (g.side !== 'none') out.push(box(-WIDE / 2 + 0.2, DEEP / 2, g.side === 'hedge' ? 0.2 : 0.05, DEEP / 2 - 0.3, FENCE));
  return out;
}

/** Circles without grass: under caravan, porch and paving. */
export function bareOf(p: Pitch): { x: number; z: number; r: number }[] {
  const g = GARDEN[p.garden]!;
  const at = (u: number, w: number, r: number) => ({ ...placed(p, u, w), r });
  return [...[-1.6, 0.3, 2.2].map((u) => at(u, CARAVAN.z, 1.35)), ...[-1, 1.3].map((u) => at(u, 5.9, 1.6)), at(g.gate, 0.7, 0.7), at(g.gate, 1.9, 0.7), at(g.gate, 3.1, 0.7), at(g.gate, 4.2, 0.7), at(...g.table, 1.6)];
}

/** Nothing of the town's (benches, posts, parked cars, weeds) comes onto a pitch or to the gate. */
export const keepFree = (): { ax: number; az: number; bx: number; bz: number; r: number }[] => {
  const spot = (x: number, z: number, r: number) => ({ ax: x, az: z, bx: x, bz: z, r });
  return SITES.flatMap((s) => [
    ...s.pitches.map((p) => ({ ...placed(p, 0, DEEP / 2), r: 6.4 })).map((q) => spot(q.x, q.z, q.r)),
    ...s.lamps.map(([x, z]) => spot(x, z, 0.8)), ...s.flags.map(([x, z]) => spot(x, z, 1)), spot(s.board[0], s.board[1], 2.6),
    ...(s.kiosk ? [spot(s.kiosk[0], s.kiosk[1], 4)] : []), ...(s.wash ? [spot(s.wash[0], s.wash[1], 6)] : []),
  ]);
};
/** Strips the plants of the map keep out of (../clearings.ts); the edge of a pitch keeps its hedges. */
export const cleared = (): { line: [number, number][]; half: number }[] => SITES.flatMap((s) => [
  ...s.pitches.map((p) => ({ line: [1.2 + 3.6, DEEP - 3.9].map((w): [number, number] => { const q = placed(p, 0, w); return [q.x, q.z]; }), half: 4.3 })),
  ...[s.kiosk, s.wash].filter((o) => o !== null).map((o) => ({ line: [[o[0], o[1]], [o[0] + 0.1, o[1]]] as [number, number][], half: 5.4 })),
]);

// ---------------------------------------------------------------- season and hour

export interface Now {
  /** 1 … 12. */
  month: number;
  /** 0 … 24. */
  hour: number;
  rain: boolean;
}

/** Share of the pitches that are open: porch up, chairs out. In winter most are shut, a few hardy ones stay. */
export const openShare = (month: number): number => [0.05, 0.05, 0.2, 0.7, 0.95, 1, 1, 1, 0.9, 0.55, 0.08, 0.08][month - 1] ?? 1;
/** A pitch opens early in the year and shuts late, or the other way round; the same ones every year. */
export const isOpen = (p: Pitch, month: number): boolean => p.chance < openShare(month);

/** Share of the open pitches with somebody outside. Quiet at noon, the most in the evening, nobody in the night. */
export function outside({ month, hour, rain }: Now): number {
  const day: readonly (readonly [number, number])[] = [[0, 0.12], [1, 0], [6.5, 0], [8, 0.3], [10, 0.6], [12.5, 0.6], [13.5, 0.35], [15, 0.55], [17, 0.8], [19, 0.95], [21.5, 0.85], [23, 0.35], [24, 0.12]];
  const i = Math.max(1, day.findIndex(([h]) => h >= Math.min(24, Math.max(0, hour))));
  const [[a, u], [b, v]] = [day[i - 1]!, day[i]!];
  const share = u + ((v - u) * (Math.min(24, Math.max(0, hour)) - a)) / (b - a);
  const mild = month >= 5 && month <= 9 ? 1 : month === 4 || month === 10 ? 0.6 : 0.4;
  // in the cold nobody sits out after dark
  const late = month >= 5 && month <= 9 ? 1 : hour > 18 || hour < 8 ? 0.15 : 1;
  return share * mild * late * (rain ? 0.08 : 1);
}
/** Sausages at noon and in the evening. */
export const grillTime = ({ month, hour, rain }: Now): boolean => !rain && month >= 4 && month <= 10 && ((hour >= 11.5 && hour < 13.5) || (hour >= 17 && hour < 21.5));

export const KINDS = ['man_red', 'man_senior', 'man_sweater', 'man_vest', 'woman_pink', 'woman_cardigan', 'woman_senior', 'woman_skirt'] as const;
export const CHILDREN = ['teen_fips', 'teen_kira'] as const;
/** Height of the hips over the figure's own ground in the sitting movement, and of a garden chair. */
const HIPS = 0.47;
export const SEAT = 0.43;
/** No more people than this on one site. */
export const MOST = 150;

/** A grill that is lit: its coals, in the world. */
export interface Smoke {
  x: number;
  y: number;
  z: number;
}

/** Everybody who is out on these pitches now, and the grills that burn. `ground` = height of a pitch, null = not there yet. */
export function campers(pitches: readonly Pitch[], now: Now, ground: (p: Pitch) => number | null): { people: Reveller[]; smoke: Smoke[] } {
  const people: Reveller[] = [];
  const smoke: Smoke[] = [];
  const share = outside(now);
  const cold = now.month < 5 || now.month > 9;
  // who comes out first is chance and not the row he lives in: where the number is full, the whole site is thinner
  const order = pitches.map((p) => ({ p, n: numberOf(p.id) })).sort((a, b) => dice(a.n, 11) - dice(b.n, 11));
  order.forEach(({ p, n }) => {
    if (people.length > MOST - 6 || !isOpen(p, now.month) || dice(n, 11) >= share) return;
    const y = ground(p);
    if (y === null) return;
    const g = GARDEN[p.garden]!;
    if (now.rain && !g.parasol) return;
    const somebody = (k: number, list: readonly string[] = KINDS): Pick<Reveller, 'kind' | 'costume' | 'size' | 'pace' | 'chance'> => ({
      kind: list[Math.floor(dice(n, k) * list.length)]!, costume: cold || dice(n, k + 1) < 0.3 ? 'own' : dice(n, k + 1) < 0.45 ? 'sunhat' : 'summer', size: 0.95 + dice(n, k + 2) * 0.08, pace: 0.8 + dice(n, k + 3) * 0.4, chance: dice(n, k + 4),
    });
    const add = (u: number, w: number, face: number, up: number, who: Reveller | Omit<Reveller, 'x' | 'y' | 'z' | 'heading'>): void => void people.push({ ...who, ...placed(p, u, w), y: y + up, heading: p.heading + face });
    // chairs: one, or company
    const sitting = Math.min(g.chairs.length, now.rain ? 1 : dice(n, 12) < 0.5 ? 1 : dice(n, 12) < 0.92 ? 2 : 4);
    for (let k = 0; k < sitting; k++) {
      const [u, w, face] = g.chairs[k]!;
      const drinks = dice(n, 20 + k) < 0.35;
      const who = somebody(30 + k * 7);
      add(u, w, face, SLAB + SEAT - HIPS, { ...who, costume: `${who.costume}${drinks ? 'Glass' : ''}`, move: drinks ? 'drinks' : (['atTable', 'tells', 'sit'] as const)[Math.floor(dice(n, 24 + k) * 3)]! });
    }
    if (g.grill && grillTime(now) && dice(n, 13) < 0.75) {
      // stands before it, looks at it with the lane behind the smoke
      add(g.grill[0], g.grill[1] + 0.62, 0, 0, { ...somebody(60, ['man_red', 'man_vest', 'man_senior', 'woman_pink']), costume: 'griller', move: 'grills' });
      const c = placed(p, ...g.grill);
      smoke.push({ x: c.x, y: y + 0.85, z: c.z });
    } else if (!cold && !now.rain && (now.hour < 11 || now.hour > 17) && dice(n, 14) < 0.4) add(g.bed[0], g.bed[1], g.bed[2], 0, { ...somebody(67), costume: 'waterer', move: 'waters' });
    if (g.lawn && !now.rain && now.hour > 9 && now.hour < 21 && dice(n, 15) < 0.7) for (const e of [-1, 1]) {
      const who = somebody(74 + e, CHILDREN);
      add(g.lawn[0], g.lawn[1] + e * 1.35, e > 0 ? 0 : Math.PI, 0, { ...who, costume: 'racket', move: 'plays', size: 0.68 + dice(n, 16 + e) * 0.12, pace: 1, chance: (dice(n, 17) + (e > 0 ? 0.5 : 0)) % 1 });
    }
  });
  return { people, smoke };
}
/** Is the kiosk open? */
export const kioskOpen = ({ month, hour }: Now): boolean => month >= 4 && month <= 10 && hour >= 7.5 && hour < 20;
