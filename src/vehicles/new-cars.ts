// Cars and lorries that came with the finer bodies (switch `ruhrsideCars`) and that the game did not have before: how they
// drive, what they cost, where one meets them. Sizes, axles and hulls are measured (bodies/new-cars.json, made by
// tools/vendor/new_cars.py). kinds.ts, the dealers, the traffic and the parked cars read this one list. docs/dev/car-bodies.md
import { isOn } from '../core/switches';
import type { CarProfile } from '../player/profiles';
import type { CarModel } from '../world/dressing/catalogue';
import { steeringOf } from './bodies';
import MEASURED from './bodies/new-cars.json';
import { heavy } from './profiles';

type Hull = readonly (readonly [number, number, number, number, number])[];
interface Measured {
  /** Width without mirrors, height, length. */
  size: [number, number, number];
  /** Middle of its length behind the middle of the car. */
  middle: number;
  axles: [number, number];
  half: number;
  radius: number;
  solid: Hull[];
}
export const measured = MEASURED as unknown as Readonly<Record<string, Measured>>;

/** Among the parked cars: at the size they have. */
export function withNewCars<C extends { models: Record<string, CarModel> }>(book: C): C {
  const models = { ...book.models };
  for (const c of newCars()) {
    const old = c.parked && book.models[c.parked.for];
    if (!old) continue;
    const { size: [w, h, l], middle, axles, half } = measured[c.id]!;
    const [x, z] = [w / 2 + 0.45, l / 2 + 0.38];
    models[c.id] = {
      size: [w, h, l], box: { centre: [0, (h + 0.18) / 2, middle], halfExtents: [w / 2, (h - 0.18) / 2, l / 2] },
      wheels: axles.flatMap((at): [number, number][] => [[-half, at], [half, at]]), share: 0, mass: c.mass, instead: { of: c.parked!.for, share: c.parked!.share },
      shadow: [-x, middle - z, x, middle + z], tris: old.tris,
    };
  }
  return { ...book, models };
}

type Drive = 'car' | 'van' | 'truck';
interface NewCar {
  id: string;
  name: string;
  maker: string;
  drive: Drive;
  /** Kilogrammes, watts at the wheels, km/h. */
  mass: number;
  power: number;
  top: number;
  /** First colour. */
  colour: string;
  /** Euros. */
  price: number;
  /** One line for the dealer's list. */
  words: string;
  engine: 'engine_small_petrol' | 'engine_large_petrol' | 'engine_diesel_van' | 'engine_bus' | null;
  pitch?: number;
  horn: 'horn_twin' | 'horn_thin' | 'horn_full' | 'horn_van' | 'horn_air';
  driven?: 'front' | 'rear';
  /** In the traffic: share among the cars, or among the lorries; and the colours there. */
  share?: number;
  colours?: readonly string[];
  /** Stands parked in the place of this car of the pack, that often. It is no longer and no wider than that one. */
  parked?: { for: string; share: number };
}

const WHITE = '#e4e4de';
const LIST: readonly NewCar[] = [
  { id: 'crossover', name: 'Hochbein', maker: 'Karo', drive: 'car', mass: 1420, power: 82_000, top: 195, colour: '#8f1016', price: 24_900, words: 'Klein, aber hochgebockt. Kommt jeden Bordstein hoch', engine: 'engine_small_petrol', pitch: 1.02, horn: 'horn_twin', share: 0.05, parked: { for: 'car_estate_a', share: 0.22 } },
  { id: 'electric_car', name: 'Stille', maker: 'Donau', drive: 'car', mass: 1750, power: 112_000, top: 160, colour: '#9fb0bd', price: 36_900, words: 'Frag nicht, woher der Strom kommt. Hörst du was? Eben', engine: null, horn: 'horn_twin', driven: 'rear', share: 0.03, parked: { for: 'car_estate_a', share: 0.12 } },
  { id: 'family_van', name: 'Sippe', maker: 'Donau', drive: 'car', mass: 1680, power: 88_000, top: 190, colour: '#1f4a55', price: 21_900, words: 'Sieben Sitze, null Eile', engine: 'engine_diesel_van', pitch: 1.05, horn: 'horn_twin', share: 0.05, parked: { for: 'car_van_a', share: 0.3 } },
  { id: 'high_roof', name: 'Hochdach', maker: 'Karo', drive: 'car', mass: 1450, power: 62_000, top: 165, colour: '#d8ad1c', price: 11_900, words: 'Kiste auf Rädern. Da passt alles rein', engine: 'engine_diesel_van', pitch: 1.08, horn: 'horn_van', share: 0.05, colours: [WHITE, '#d8ad1c', '#1d4a86', '#8f1016', '#a4a9ad'], parked: { for: 'car_van_a', share: 0.2 } },
  { id: 'small_oldtimer', name: 'Murmel', maker: 'Winkel', drive: 'car', mass: 520, power: 13_500, top: 95, colour: '#7fb6e6', price: 12_900, words: '500 Kilo, 18 PS, passt quer in die Lücke', engine: 'engine_small_petrol', pitch: 0.84, horn: 'horn_thin', driven: 'rear', share: 0.006, parked: { for: 'car_small_b', share: 0.02 } },
  { id: 'old_bus', name: 'Bulle', maker: 'Karo', drive: 'van', mass: 1500, power: 48_000, top: 125, colour: '#c2541a', price: 13_900, words: 'Der alte Bus mit dem Motor hinten. Bergauf Geduld', engine: 'engine_small_petrol', pitch: 0.8, horn: 'horn_van', driven: 'rear', share: 0.012, parked: { for: 'car_van_a', share: 0.08 } },
  { id: 'camper_bus', name: 'Bulle Camping', maker: 'Karo', drive: 'van', mass: 1750, power: 48_000, top: 120, colour: '#3f6b52', price: 24_900, words: 'Derselbe Bus mit Bett. Zu Hause ist, wo er stehen bleibt', engine: 'engine_small_petrol', pitch: 0.78, horn: 'horn_van', driven: 'rear', parked: { for: 'car_van_a', share: 0.05 } },
  { id: 'crew_van', name: 'Kolonne', maker: 'Karo', drive: 'van', mass: 2350, power: 80_000, top: 155, colour: WHITE, price: 19_900, words: 'Neun Mann, ein Radio', engine: 'engine_diesel_van', horn: 'horn_van', share: 0.02, colours: [WHITE, '#a4a9ad', '#1d4a86'] },
  { id: 'panel_van', name: 'Umzug', maker: 'Karo', drive: 'van', mass: 2500, power: 84_000, top: 150, colour: WHITE, price: 17_900, words: 'Hoch, lang, weiß. Fährt immer, als wäre er zu spät', engine: 'engine_diesel_van', pitch: 0.97, horn: 'horn_van', share: 0.03, colours: [WHITE, WHITE, '#a4a9ad', '#d8ad1c'] },
  { id: 'parcel_van', name: 'Paketwagen', maker: 'Lademann', drive: 'van', mass: 3100, power: 82_000, top: 120, colour: '#5a3d25', price: 21_900, words: 'Hält überall, auch in zweiter Reihe', engine: 'engine_diesel_van', pitch: 0.94, horn: 'horn_van', share: 0.02, colours: [WHITE, '#5a3d25', '#1d4a86'] },
  { id: 'motorhome', name: 'Weltreise', maker: 'Karo', drive: 'van', mass: 3400, power: 92_000, top: 130, colour: WHITE, price: 58_900, words: 'Küche, Bad, Bett. Und 7 Meter bis zur Stoßstange', engine: 'engine_diesel_van', pitch: 0.95, horn: 'horn_van', share: 0.006, colours: [WHITE] },
  { id: 'motorhome_alcove', name: 'Weltreise Alkoven', maker: 'Karo', drive: 'van', mass: 3500, power: 92_000, top: 120, colour: WHITE, price: 46_900, words: 'Mit Schlafnase über dem Fahrer. Vorsicht unter Brücken', engine: 'engine_diesel_van', pitch: 0.95, horn: 'horn_van' },
  { id: 'sausage_van', name: 'Wurstwagen', maker: 'Lademann', drive: 'van', mass: 3000, power: 70_000, top: 110, colour: '#8f1016', price: 18_900, words: 'Einmal mit Senf. Läuft auch ohne Kundschaft', engine: 'engine_diesel_van', pitch: 0.96, horn: 'horn_van' },
  { id: 'beer_bike', name: 'Bierbike', maker: 'Eigenbau', drive: 'van', mass: 1100, power: 5_200, top: 16, colour: '#2f6b45', price: 9_900, words: 'Zwölf treten, einer lenkt. Schnell ist anders', engine: null, horn: 'horn_thin', driven: 'rear' },
  { id: 'tow_truck', name: 'Abschlepper', maker: 'Lademann', drive: 'truck', mass: 7200, power: 135_000, top: 105, colour: '#d8ad1c', price: 44_900, words: 'Kommt immer dann, wenn man nur kurz weg war', engine: 'engine_bus', pitch: 1.06, horn: 'horn_air', share: 0.16, colours: ['#d8ad1c', WHITE, '#c2541a'] },
  { id: 'tanker', name: 'Tanklaster', maker: 'Lademann', drive: 'truck', mass: 10_500, power: 150_000, top: 95, colour: WHITE, price: 62_000, words: 'Bitte nicht rauchen', engine: 'engine_bus', horn: 'horn_air', share: 0.1, colours: [WHITE, '#8f2a22', '#1d4a86'] },
  { id: 'sweeper', name: 'Kehrmaschine', maker: 'Lademann', drive: 'truck', mass: 5200, power: 72_000, top: 60, colour: '#c2541a', price: 39_900, words: 'Zwei Besen, 60 Spitze. Danach ist die Straße sauber', engine: 'engine_diesel_van', pitch: 0.85, horn: 'horn_van', share: 0.07, colours: ['#c2541a'] },
  { id: 'dump_truck', name: 'Muldenkipper', maker: 'Lademann', drive: 'truck', mass: 32_000, power: 420_000, top: 55, colour: '#d8ad1c', price: 210_000, words: 'Fast vier Meter breit. Der Rest der Straße macht Platz', engine: 'engine_bus', pitch: 0.72, horn: 'horn_air', driven: 'rear' },
];

/** All of them while the switch is on. */
export const newCars = (): readonly NewCar[] => (isOn('ruhrsideCars') ? LIST : []);
export const newCar = (id: string): NewCar | undefined => newCars().find((c) => c.id === id);

const WAYS: Readonly<Record<Drive, { clear: number; com: number; grip: number; stops: number; lock: number; force: number; lean: { roll: number; pitch: number }; rest: number; stiffness: number }>> = {
  car: { clear: 0.3, com: 0.54, grip: 1.1, stops: 9, lock: 0.72, force: 6, lean: { roll: 0.095, pitch: 0.05 }, rest: 0.35, stiffness: 24 },
  van: { clear: 0.32, com: 0.62, grip: 0.98, stops: 7.8, lock: 0.68, force: 3.5, lean: { roll: 0.13, pitch: 0.06 }, rest: 0.37, stiffness: 20 },
  truck: { clear: 0.5, com: 0.85, grip: 0.85, stops: 5.4, lock: 0.72, force: 2.6, lean: { roll: 0.12, pitch: 0.05 }, rest: 0.42, stiffness: 20 },
};

export function profileOf(c: NewCar): CarProfile {
  const m = measured[c.id]!;
  const way = WAYS[c.drive];
  const wheel = steeringOf(c.id) ?? [-0.38, 1, -0.4];
  const p = heavy({
    id: c.id, name: c.name, mass: c.mass, size: [m.size[0], m.size[1] - way.clear, m.size[2]], clear: way.clear, com: Math.max(way.com, m.radius), radius: m.radius, track: 2 * m.half, axles: m.axles,
    suspension: { rest: way.rest, stiffness: way.stiffness, compression: 2.8, relaxation: 4.7, maxForce: 13 * c.mass },
    grip: way.grip, pull: Math.min(way.force * c.mass, 0.55 * 9.81 * c.mass), power: c.power, top: c.top, stops: way.stops, lock: way.lock, lean: way.lean, scaleKmh: c.drive === 'truck' ? 120 : c.top > 170 ? 220 : c.top > 100 ? 180 : 100,
    steeringWheel: [wheel[0]!, wheel[1]!, wheel[2]!], bonnet: { x: 0, y: wheel[1]! + 0.4, z: wheel[2]! - 0.5 }, driven: c.driven ?? (c.drive === 'truck' ? 'rear' : 'front'),
  });
  return c.drive === 'car' ? { ...p, noDonut: false, maxReverse: 6, handbrakeGrip: 0.3, powerSlide: p.driven === 'rear' ? 0.4 : 0, slideLimit: 0.26 } : p;
}

/** Metres from the middle of a new car to its rear end; null for the others. */
export const rearOf = (id: string): number | null => (measured[id] ? measured[id].middle + measured[id].size[2] / 2 : null);
