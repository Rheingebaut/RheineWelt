// The parts that show dated events of a town: one line each (docs/contracts/calendar.md).
// A part is engine code: it knows a stage, a crowd, a parade. What the town is called, where things stand, who plays and
// what is written on a float comes from the region's content.
import type * as THREE from 'three';
import type { Events, GameEvents } from '../../core/events';
import type { Models } from '../../core/models';
import type { SwitchName } from '../../core/switches';
import type { Walkers } from '../../people/walkers';
import type { Player } from '../../player/player';
import type { Quality } from '../../world/look';
import type { World } from '../../world/world';
import type { SaveService } from '../../core/save';
import type { Markets } from '../../world/market';
import type { Jobs } from '../street/jobs';
import { ChurchFire } from './fire';
import type { EventPart } from '../calendar';
import { Carnival } from './carnival';
import type { CalendarControl } from '../calendar/calendar';
import { Fair } from './feasts/fair';
import { Martin } from './feasts/martin';
import { evening } from './pubs/evening';
import type { MenuItem, MenuSpec } from '../menu';
import { CartwheelContest } from './cartwheel';
import { FishMarket } from './fishmarket';
import { FunFair } from './funfair';
import { Ghost } from './ghost';
import type { Closures } from './closures';
import { ConcertEvening } from './concert/evening';
import { SkiRace } from './ski';
import { Drums } from './japan-day/drums';
import { Fireworks } from './japan-day/night';

/** What E would do right now. */
export interface Action {
  hint: string;
  run: () => void;
}

export interface EventContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  events: Events;
  world: World;
  player: Player;
  models: Models;
  quality(): Quality;
  /** A deeper night than usual while the event wants it (src/world/look.ts, `askNight`): 1 = the usual one, lower = darker, null = done with it. */
  askNight(who: string, level: number | null): void;
  save: SaveService;
  /** Asked before each picture what E does; the key's name goes into the hint. Null = nothing of this part here. */
  actions: ((key: string) => Action | null)[];
  /** Takes money and saves; false = he has not enough, and nothing was taken. */
  pay(cents: number, label: string): boolean;
  /** Rows for `openList`: things from content/items/ at their price, paid and put in the bag. */
  goods(ids: readonly string[], label: string): MenuItem[];
  openList(spec: MenuSpec): boolean;
  closeList(): void;
  /** The people on the pavements (switch `walkers`), or null. */
  walkers(): Walkers | null;
  /** The wooden stalls (switch `xmas`), or null. */
  markets(): Markets | null;
  /** More marks for the maps, for a place one can also go to outside its days. */
  marks: (() => GameEvents['map.marks']['marks'])[];
  calendar(): CalendarControl | null;
  /** The one line why nothing can begin now, or null. */
  bound(): string | null;
  /** To close streets that the event's file does not name in `closed`, or not all the time (a parade that moves on). */
  streets: Closures;
  /** Jobs for money: a part may register a kind of its own. */
  jobs(): Jobs | null;
  /** Something with a siren drives there: the traffic makes way for it. Null = nobody does. */
  giveWay(siren: (() => { x: number; z: number; heading: number } | null) | null): void;
  /** The river wall's own guests and strollers stay out of these outlines (x, z, x, z …) until `who` says null; with `things` its lamps, benches and tables too. Without the switch `riverside` nothing happens. */
  keepOff(who: string, rings: readonly number[][] | null, more?: { things?: boolean }): void;
  /** Gives money and saves. */
  earn(cents: number, label: string): void;
  desk(): { ctx: BaseAudioContext; effects: AudioNode } | null;
}

/** By the name the event's file gives in `part`. `make` runs once while the game loads, and only when the switch is on. */
export const EVENT_PARTS: Readonly<Record<string, { switch: SwitchName; make(c: EventContext): EventPart }>> = {
  martin: { switch: 'martin', make: (c) => new Martin(c) },
  fair: { switch: 'fair', make: (c) => new Fair(c) },
  carnival: { switch: 'carnival', make: (c) => new Carnival(c) },
  cartwheel: { switch: 'cartwheel', make: (c) => new CartwheelContest(c) },
  fishmarket: { switch: 'fishmarket', make: (c) => new FishMarket(c) },
  funfair: { switch: 'funfair', make: (c) => new FunFair(c) },
  ghost: { switch: 'ghost', make: (c) => new Ghost(c) },
  pubs: { switch: 'pubs', make: () => evening },
  concert: { switch: 'concert', make: (c) => new ConcertEvening(c) },
  churchFire: { switch: 'churchFire', make: (c) => new ChurchFire(c) },
  ski: { switch: 'skiRace', make: (c) => new SkiRace(c, 'boulevard') },
  skiRiver: { switch: 'skiRace', make: (c) => new SkiRace(c, 'rhine') },
  japanDrums: { switch: 'japanDay', make: (c) => new Drums(c) },
  japanFireworks: { switch: 'japanDay', make: (c) => new Fireworks(c) },
  // nothing of its own: the river follows the calendar by itself (src/water/level/), the event only names the days
  river: { switch: 'riverLevel', make: () => ({ begin() {}, end() {} }) },
};
