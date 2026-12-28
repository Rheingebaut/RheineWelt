// What the police say of somebody they have seen: the kind of his vehicle and its colour, in German, as on the note
// ("Kombi, dunkelblau"). The colour is read off the vehicle as it is drawn, so it holds for every paint there is.
import * as THREE from 'three';
import type { VehicleModel } from '../../core/models';
import { kindOf } from '../../vehicles/kinds';

/** Sorts of cars whose own name is that of a model: the name (src/core/names.ts) follows. */
const SORT: Readonly<Record<string, string>> = {
  suv_turbo: 'Geländewagen', gt_track: 'Sportwagen', saloon_80s: 'Limousine', saloon_diesel: 'Limousine', mini_retro: 'Kleinwagen', hatch_turbo: 'Kompaktwagen',
  roadster: 'Roadster', rally_awd: 'Limousine', coupe_v6: 'Coupé', muscle_v8: 'Coupé', coupe_six: 'Coupé', coupe_biturbo: 'Coupé', saloon_v8: 'Limousine',
  wedge_v10: 'Sportwagen', hatch_2000: 'Kompaktwagen', saloon_1997: 'Limousine', hatch_gti: 'Kompaktwagen', hatch_small: 'Kleinwagen', saloon_90s: 'Limousine',
  estate_w8: 'Kombi', coupe_70s: 'Coupé', sport_italian: 'Sportwagen', gullwing: 'Sportwagen', small_sixties: 'Kleinwagen', patrol_70s: 'Limousine',
  proto_silver: 'Rennwagen', flat_twelve: 'Rennwagen', gt_sixties: 'Rennwagen', proto_hybrid_v4: 'Rennwagen', proto_hybrid_v6: 'Rennwagen', proto_hybrid_v8: 'Rennwagen',
  amphibian: 'Schwimmwagen',
};
/** What is fitted inside is not seen from outside. */
const SEEN_AS: Readonly<Record<string, string>> = { moped_tuned: 'moped' };
/** Everybody knows what these look like. */
const KNOWN = new Set(['streifenwagen', 'rettungswagen']);

/** What he sits in as a driver or passenger of the public transport, by the kind of the traffic; anything else there is a bus. */
const LINES: Readonly<Record<string, string>> = {
  tram_low: 'Straßenbahn, silber und rot', tram_old: 'Straßenbahn, cremeweiß', tram_new: 'Straßenbahn, silber und rot', tram_pair: 'Stadtbahn, dunkelrot', sbahn: 'S-Bahn, rot',
};
export const describeRide = (kind: string): string => LINES[kind] ?? 'Linienbus, silber';

const WORDS: Readonly<Record<string, readonly string[]>> = {
  schwarz: ['#0e0f11', '#111214', '#1b1d20', '#10151f'],
  anthrazit: ['#2b2e31', '#3d4145', '#4a4d45'],
  grau: ['#6f7377', '#8b9094'],
  silber: ['#a4a9ad', '#a9adb0', '#b4b8bb'],
  weiß: ['#dddeda', '#ecebe4', '#ffffff'],
  cremeweiß: ['#e4dcc6', '#e2d8b8', '#e6dbb9'],
  beige: ['#c2b797', '#b3a487'],
  braun: ['#5a3d25', '#7a5230'],
  rot: ['#a3171b', '#a3150f', '#c0141a', '#8f1016', '#ff0000'],
  dunkelrot: ['#4e1220', '#5b1020', '#4a0f18'],
  weinrot: ['#7d2a4d'],
  pink: ['#e0408a'],
  violett: ['#4a1d7a'],
  orange: ['#c2541a', '#e2560c', '#e87a08', '#c9741a'],
  gelb: ['#d8ad1c', '#dba50f', '#f0c40a'],
  hellgrün: ['#6cc417'],
  olivgrün: ['#5b7f1f'],
  grün: ['#3f6b52', '#2f6b52', '#2f5b46'],
  dunkelgrün: ['#12382a', '#1b3a2d', '#0e2f2b', '#1d4633'],
  petrol: ['#0e4a55', '#1f4a55'],
  türkis: ['#2f8f9a'],
  hellblau: ['#6d8ba6', '#7fb6e6', '#86bcd8', '#9fb0bd'],
  blau: ['#1238b8', '#1f4fa8', '#1d4a86', '#3f6ea8', '#1d6fae', '#2f5f86'],
  dunkelblau: ['#18294a', '#1b2c50', '#131f42', '#14233f', '#233f7d', '#16324f'],
};

/** CIE Lab of an sRGB colour: distances there are what the eye sees. */
function lab(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * c.r + 0.3576 * c.g + 0.1805 * c.b) / 0.9505);
  const y = f(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
  const z = f((0.0193 * c.r + 0.1192 * c.g + 0.9505 * c.b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const ANCHORS = Object.entries(WORDS).flatMap(([word, list]) => list.map((hex) => ({ word, at: lab(hex) })));

/** The German word for any colour. */
export function colourWord(hex: string): string {
  const [l, a, b] = lab(hex);
  let best = ANCHORS[0]!;
  let least = Infinity;
  for (const k of ANCHORS) {
    const d = Math.hypot(l - k.at[0], a - k.at[1], b - k.at[2]);
    if (d < least) [best, least] = [k, d];
  }
  return best.word;
}

/** The colour most of the body has, sRGB: the paint, or the livery where there is no paint. Null while its file is not there. */
export function bodyColour(view: Pick<VehicleModel, 'root'>): string | null {
  const paint = new Map<string, number>();
  const livery = new Map<string, number>();
  view.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    const list = m.name === 'livery' ? livery : m.name === 'paint' || m.userData['paint'] || m.userData['ownPaint'] ? paint : null;
    if (!list || !m.color) return;
    const hex = `#${m.color.getHexString()}`;
    list.set(hex, (list.get(hex) ?? 0) + (mesh.geometry.getAttribute('position')?.count ?? 0));
  });
  const [most] = [...(paint.size ? paint : livery)].sort((p, q) => q[1] - p[1]);
  return most?.[0] ?? null;
}

/** "Kombi, dunkelblau". */
export function describeVehicle(kind: string, hex: string | null): string {
  const k = kindOf(SEEN_AS[kind] ?? kind);
  const name = SORT[k.id] ? `${SORT[k.id]} ${k.name}` : k.name;
  return hex && !KNOWN.has(k.id) ? `${name}, ${colourWord(hex)}` : name;
}

/** Bicycles, boats and aircraft carry no number a patrol could read. */
export const hasPlate = (kind: string): boolean => !['cycle', 'boat', 'air'].includes(kindOf(kind).group);

/** The number of a vehicle nobody has changed: always the same for the same one. */
export function plateOf(id: string): string {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  const letter = (n: number): string => 'ABCEFGHKLMNPRSTUVW'[n % 18]!;
  return `D-${letter(h)}${letter(h >>> 5)} ${1000 + ((h >>> 10) % 9000)}`;
}
