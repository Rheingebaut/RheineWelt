// How the broadleaf trees turn, tree by tree. A tree's autumn is one number, its "leaf code": whole part = the kind of colour
// (KINDS), fraction = its own pace. It stands in the lists the shaders read, so near trees, far cards and the leaves on the
// ground agree, and another day changes only the shared values of season.ts.

type Rgb = readonly [number, number, number];
interface Kind {
  /** Days after 20 September on which a tree of middle pace begins, and how many it takes. */
  start: number;
  days: number;
  /** Colour at first and in the end, as factors on the brightness of the leaf. */
  first: Rgb;
  late: Rgb;
}

export const LIME = 0, BIRCH = 1, MAPLE = 2, OAK = 3, BEECH = 4, PLANE = 5, CHESTNUT = 6, FRUIT = 7;
export const KINDS: readonly Kind[] = [
  { start: 17, days: 20, first: [2.1, 1.75, 0.2], late: [2.35, 1.5, 0.2] }, // lime: clear yellow
  { start: 14, days: 22, first: [2.3, 1.85, 0.16], late: [2.55, 1.65, 0.16] }, // birch, poplar, ginkgo: bright yellow
  { start: 16, days: 20, first: [2.7, 1.35, 0.14], late: [2.9, 0.68, 0.16] }, // maple: orange to red
  { start: 21, days: 22, first: [1.9, 1.2, 0.26], late: [1.75, 0.86, 0.3] }, // oak: copper-brown, late
  { start: 19, days: 22, first: [2.3, 1.25, 0.2], late: [2.15, 0.82, 0.2] }, // beech: gold, then copper
  { start: 19, days: 24, first: [1.8, 1.45, 0.28], late: [1.9, 1.12, 0.28] }, // plane: ochre
  { start: 2, days: 20, first: [1.75, 1.1, 0.26], late: [1.5, 0.78, 0.28] }, // horse chestnut: early and brown
  { start: 11, days: 20, first: [2.5, 1.2, 0.18], late: [2.4, 0.7, 0.24] }, // cherry, apple, rowan
];
/** Days from the first tree to the end; season.ts counts them as 0 … 1. */
export const AUTUMN_DAYS = 61;
/** The trees of a kind begin within so many days of each other. */
const SPREAD = 14;
/** Leaves fall when so much of the turning is over, and go in so many days, down to the few that hang on. */
const FALL = { from: 0.75, days: 14, left: 0.26 };

const KIND_OF: Readonly<Record<string, number>> = {
  Tilia: LIME, Fraxinus: LIME, Ulmus: LIME, Corylus: LIME, Morus: LIME, Catalpa: LIME, Paulownia: LIME, Styphnolobium: LIME,
  Betula: BIRCH, Populus: BIRCH, Ginkgo: BIRCH, Robinia: BIRCH, Gleditsia: BIRCH, Salix: BIRCH, Juglans: BIRCH, Larix: BIRCH,
  Acer: MAPLE, Liquidambar: MAPLE, Quercus: OAK, Castanea: OAK, Alnus: OAK, Fagus: BEECH, Carpinus: BEECH, Platanus: PLANE,
  Aesculus: CHESTNUT, Prunus: FRUIT, Malus: FRUIT, Pyrus: FRUIT, Sorbus: FRUIT, Crataegus: FRUIT, Cornus: FRUIT, Amelanchier: FRUIT,
};
/** What a tree of unknown kind may be, by the model it is drawn with: kinds that could have that shape and bark. */
const GUESS: Readonly<Record<string, readonly number[]>> = {
  lime: [LIME, LIME, MAPLE, LIME, MAPLE, BEECH], lime_box: [LIME], beech: [BEECH], plane: [PLANE, PLANE, MAPLE], oak: [OAK], chestnut: [CHESTNUT], birch: [BIRCH], maple: [MAPLE], fruit: [FRUIT],
};
/** Metres of a street that was planted at one time with one kind. */
const PLANTED = 160;

/** 0 … 1 for a place, always the same. */
const chance = (x: number, z: number, k: number): number => {
  let h = (Math.imul(Math.round(x * 10), 374761393) ^ Math.imul(Math.round(z * 10), 668265263) ^ Math.imul(k, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** The code of a tree. `latin`: its name, if the world knows it. `planted`: it stands in a street or a row, where neighbours are mostly alike. */
export function leafCode(model: string, x: number, z: number, latin?: string, planted = false): number {
  const known = latin === undefined ? undefined : KIND_OF[latin.split(' ')[0]!];
  const may = GUESS[model] ?? [LIME];
  const alike = planted && chance(x, z, 1) < 0.88;
  const dice = alike ? chance(Math.floor(x / PLANTED), Math.floor(z / PLANTED), 2) : chance(x, z, 3);
  return (known ?? may[Math.floor(dice * may.length)]!) + 0.98 * chance(x, z, 4);
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const startOf = (code: number): number => KINDS[Math.floor(code)]!.start + ((code % 1) / 0.98 - 0.5) * SPREAD;
/** How far a tree has turned, 0 … 1. `autumn` = the first value of `leaf` (season.ts). The same as in the shader below. */
export const turnOf = (code: number, autumn: number): number => clamp((autumn * AUTUMN_DAYS - startOf(code)) / KINDS[Math.floor(code)]!.days);
/** Share of its leaves that still hang. */
export const hangOf = (code: number, autumn: number): number =>
  1 - (1 - FALL.left) * clamp((autumn * AUTUMN_DAYS - startOf(code) - KINDS[Math.floor(code)]!.days * FALL.from) / FALL.days);

/** Colour of its leaves once they have dropped, as a factor on the brown picture of the litter. */
export function fallenColour(code: number, fresh: number): [number, number, number] {
  const { first, late } = KINDS[Math.floor(code)]!;
  const own = (code * 7.3) % 1;
  const picture = [0.133, 0.065, 0.026];
  const old = [0.72, 0.72, 0.78];
  return [0, 1, 2].map((c) => old[c]! + (((first[c]! * (1 - own) + late[c]! * own) * 0.13) / picture[c]! - old[c]!) * fresh) as [number, number, number];
}

/** Codes of hedges are below zero: −1 stays green; −2 … −3 is hornbeam or beech, brown from October until the new leaves of April (fraction = its pace). */
export const HEDGE_GREEN = -1;
export const hedgeBrown = (pace: number): number => -2 - 0.98 * pace;
/** Days after 20 September on which the first hedge begins, how many later the last does, and how many each takes. */
const HEDGE = { start: 12, spread: 12, days: 24 };
/** How brown a hedge is, 0 … 1. `year` = `leaf`, `bare` = `winter` of season.ts. The same as in the shader below. */
export function hedgeTurn(code: number, year: readonly number[], bare: number): number {
  if (code > -1.5) return 0;
  const autumn = clamp((year[0]! * AUTUMN_DAYS - HEDGE.start - ((-code % 1) / 0.98) * HEDGE.spread) / HEDGE.days);
  return Math.max(autumn, bare, 1 - clamp((year[2]! - 0.35) / 0.6));
}

const f = (v: number): string => v.toFixed(3);
const list = (type: string, of: (k: Kind) => string): string => `${type}[${KINDS.length}](${KINDS.map(of).join(', ')})`;
const rgb = (c: Rgb): string => `vec3(${c.map(f).join(', ')})`;
/**
 * GLSL. `leafYear`: the colour of a leaf in autumn and spring; `outer` = 1 at the outside and top of the crown, 0 inside: the tips
 * turn first, green is left within. `leafHangs`: share of the leaves that hang. `year` = `leaf` of season.ts.
 */
export const LEAF_YEAR = /* glsl */ `
const vec2 LEAF_WHEN[${KINDS.length}] = ${list('vec2', (k) => `vec2(${f(k.start)}, ${f(k.days)})`)};
const vec3 LEAF_FIRST[${KINDS.length}] = ${list('vec3', (k) => rgb(k.first))};
const vec3 LEAF_LATE[${KINDS.length}] = ${list('vec3', (k) => rgb(k.late))};
float leafDay( float code, float autumn ) { return autumn * ${f(AUTUMN_DAYS)} - LEAF_WHEN[ int( code ) ].x - ( fract( code ) / 0.98 - 0.5 ) * ${f(SPREAD)}; }
vec3 leafYear( vec3 c, float code, float outer, vec3 year ) {
  int kind = int( code );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  float turn = clamp( leafDay( code, year.x ) / LEAF_WHEN[ kind ].y, 0.0, 1.0 );
  float own = fract( code * 7.3 );
  vec3 turned = mix( LEAF_FIRST[ kind ], LEAF_LATE[ kind ], clamp( smoothstep( 0.45, 1.0, turn ) + ( own - 0.5 ) * 0.5, 0.0, 1.0 ) ) * l;
  c = mix( c, turned, smoothstep( 0.0, 1.0, turn * 1.8 - ( 1.0 - clamp( outer, 0.0, 1.0 ) ) * 0.8 ) );
  return mix( c, vec3( 1.25, 1.55, 0.35 ) * l, year.y * 0.6 );
}
float leafHangs( float code, vec3 year ) {
  return year.z * ( 1.0 - ${f(1 - FALL.left)} * clamp( ( leafDay( code, year.x ) - LEAF_WHEN[ int( code ) ].y * ${f(FALL.from)} ) / ${f(FALL.days)}, 0.0, 1.0 ) );
}`;
/** GLSL: a hedge through the year; its summer shade is in the picture's factor (vegetation/hedges.ts). `outer` as above. */
export const HEDGE_YEAR = /* glsl */ `
vec3 hedgeYear( vec3 c, float code, float outer, vec3 year, float bare ) {
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  float grown = clamp( ( year.z - 0.35 ) / 0.6, 0.0, 1.0 ); // year.y rises from New Year on, the new leaves come in April
  c = mix( c, vec3( 1.35, 1.7, 0.4 ) * l, year.y * grown * 0.65 );
  if ( code > -1.5 ) return c;
  float turn = clamp( ( year.x * ${f(AUTUMN_DAYS)} - ${f(HEDGE.start)} - fract( -code ) / 0.98 * ${f(HEDGE.spread)} ) / ${f(HEDGE.days)}, 0.0, 1.0 );
  turn = max( max( turn, bare ), 1.0 - grown );
  vec3 brown = mix( vec3( 2.5, 1.3, 0.25 ), vec3( 2.5, 0.95, 0.36 ), turn ) * l;
  return mix( c, brown, smoothstep( 0.0, 1.0, turn * 1.8 - ( 1.0 - clamp( outer, 0.0, 1.0 ) ) * 0.8 ) );
}`;
