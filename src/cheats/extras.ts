// Everything but the vehicles: repair, money, Ärger, day and night, weather, frame time, and the jump to the place marked on the map.
// Each is one entry in the list `Cheats` keeps (src/cheats/index.ts).
import { explored, uncoverAll } from '../core/explored';
import { isOn } from '../core/switches';
import type { Vec3 } from '../core/types';
import { TOP_LEVEL, type CareerLevel } from '../game/street/career/rules';
import type { Car } from '../player/car';
import { Aircraft } from '../vehicles/air/aircraft';
import { TwoWheeler } from '../vehicles/two-wheeler';
import { createCheatHud, type CheatHud } from './hud';
import type { Cheats } from './index';
import { kindOf } from '../vehicles/kinds';
import { jumpSpot, type VehicleSpot } from './spots';
import { roomOf } from './vehicles';
import { nextWeather, type WeatherPort } from './weather';

/** Cents. */
const MONEY = 10_000;

export class Extras {
  private hud: CheatHud;
  private weather: WeatherPort | null = null;
  private night = false;
  /** Counts the map jumps: a later one ends the wait of an earlier one for its bridge deck. */
  private jumps = 0;
  /** The way-point on the map. */
  private marked: { x: number; z: number } | null = null;

  constructor(private cheats: Cheats) {
    const { events, root } = cheats.ctx;
    this.hud = createCheatHud(root);
    cheats.add(
      { id: 'mend', name: 'Fahrzeug reparieren', info: 'Blech, Reifen und Motor wie neu, und wieder auf die Räder', word: 'flickflack', pad: ['up', 'down', 'square'], stay: true, run: () => this.mend() },
      { id: 'jump', name: 'Zur Markierung springen', info: 'zum Wegpunkt auf der Karte; das Fahrzeug kommt mit', word: 'huschhusch', pad: ['up', 'right', 'triangle'], run: () => this.jumpToMark() },
      { id: 'money', name: '100 € auf die Hand', info: 'fragt keiner nach', word: 'zuschuss', pad: ['down', 'right', 'circle'], stay: true, run: () => this.money() },
      { id: 'calm', name: 'Ärger weg', info: 'keiner war’s', word: 'schuldlos', pad: ['down', 'down', 'circle'], stay: true, run: () => this.calm() },
      { id: 'career', name: 'Karriere: ein Level weiter', info: 'die Rennen der nächsten Stufe, ohne die Siege', word: 'aufstieg', pad: ['up', 'right', 'circle'], stay: true, run: () => this.levelUp() },
      { id: 'time', name: 'Nacht', info: 'Tag oder Nacht', word: 'schlafsack', pad: ['left', 'down', 'triangle'], stay: true, on: () => this.night, run: () => this.setNight(!this.night) },
      { id: 'weather', name: 'Anderes Wetter', info: 'das nächste in der Reihe', word: 'wischiwaschi', pad: ['right', 'down', 'triangle'], stay: true, run: () => this.changeWeather() },
      { id: 'frames', name: 'Bildzeit', info: 'wie flüssig es läuft', word: 'guckuck', pad: ['down', 'up', 'cross'], stay: true, on: () => this.hud.framesShown(), run: () => (this.hud.showFrames(!this.hud.framesShown()) ? 'Bildzeit an' : 'Bildzeit aus') },
    );
    if (isOn('mapFog')) {
      cheats.add({
        id: 'uncover', name: 'Karte aufdecken', info: 'auch, wo du noch nie warst; nochmal: wieder zu', word: 'landkarte', pad: ['left', 'up', 'cross'], stay: true,
        on: () => explored()?.all ?? false,
        run: () => (uncoverAll(!explored()?.all, cheats.ctx.save), explored()?.all ? 'Karte aufgedeckt' : 'Karte wieder wie gefahren'),
      });
    }
    events.on('look.preset', ({ preset }) => (this.night = preset === 'night'));
    events.on('waypoint.changed', ({ target }) => (this.marked = target));
    events.on('map.jump', (at) => void this.jumpPrepared(at));
  }

  // ---------------------------------------------------------------- the car
  private nearest(): Car | undefined {
    const { player } = this.cheats.ctx;
    const at = player.getPosition();
    const cars = player.cars().map(({ car }) => ({ car, p: car.position() }));
    const far = ({ p }: { p: Vec3 }): number => Math.hypot(p.x - at.x, p.z - at.z);
    return cars.sort((a, b) => far(a) - far(b))[0]?.car;
  }

  /** The vehicle he sits in, else the nearest of his: dents, tyres and engine as new. One that lies or hangs is put on its
   * wheels; one that drives goes on driving. */
  private mend(): string | null {
    const { player } = this.cheats.ctx;
    const car = player.mode === 'car' ? player.cars()[0]?.car : this.nearest();
    if (!car) {
      this.cheats.say('Hier steht keins von deinen Fahrzeugen');
      return null;
    }
    const lying = car instanceof TwoWheeler && car.lying;
    const hangs = car.speed() < 1 && car.wheelsOnGround() === 0;
    if (!(car instanceof Aircraft && car.airborne()) && (lying || hangs || car.upY() < 0.8)) {
      const p = car.position();
      car.placeUpright(p.x, p.z, car.heading(), p.y - car.rideHeight);
    }
    if (car instanceof TwoWheeler) car.pickUp();
    car.damage = null;
    player.mendVehicle(player.vehicleDamage()); // changes nothing on the one driven last, but saves all of them
    return `${kindOf(car.profile.id).name}: wie neu`;
  }

  // ---------------------------------------------------------------- money, Ärger, day, weather
  private money(): string {
    this.cheats.ctx.game.cheat.money(MONEY, 'Zuschuss');
    return `Zuschuss: ${MONEY / 100} €`;
  }

  private calm(): string {
    this.cheats.ctx.game.cheat.calm();
    return 'Kein Ärger mehr. Du warst das nicht.';
  }

  private levelUp(): string {
    const career = this.cheats.ctx.game.street?.career;
    if (!career) return 'Die Karriere ist abgeschaltet';
    const { level } = career.stand();
    if (level >= TOP_LEVEL) return 'Höher geht es nicht';
    career.setLevel((level + 1) as CareerLevel);
    return `Level ${level + 1} ist offen`;
  }

  setNight(on: boolean): string {
    this.cheats.ctx.events.emit('look.preset', { preset: on ? 'night' : 'day' });
    return on ? 'Es ist Nacht' : 'Es ist Tag';
  }

  /** The weather is there: src/cheats/weather.ts. */
  connectWeather(port: WeatherPort): void {
    this.weather = port;
  }

  private changeWeather(): string | null {
    if (!this.weather) {
      this.cheats.say('Das Wetter hört noch auf keinen.');
      return null;
    }
    const next = nextWeather(this.weather);
    this.weather.set(next.id);
    return `Wetter: ${next.name}`;
  }

  // ---------------------------------------------------------------- jumping
  /** Null in any case: it counts, and says so, once he has landed (`jumpAnywhere`). */
  private jumpToMark(): null {
    if (this.marked) void this.jumpPrepared(this.marked);
    else this.cheats.say('Setz erst einen Wegpunkt auf der Karte');
    return null;
  }

  /** To the way-point or the point picked on the map: the place is made ready over several pictures first, instead of in one that lasts seconds. */
  private async jumpPrepared(at: { x: number; z: number }): Promise<void> {
    const { player, world } = this.cheats.ctx;
    const jump = ++this.jumps;
    // a vehicle lands on the nearest street, which may lie in the square next to it
    const street = player.mode === 'car' ? world.roadSpots(at.x, at.z, { for: 'car', maxDistance: 200, set: true })[0] : undefined;
    const far = !(world.isSolid?.(at.x, at.z) ?? true);
    const letGo = await world.prepare?.(street ? [at, street] : [at]);
    if (jump === this.jumps) this.jumpAnywhere(at, far); // not if he has picked another place meanwhile
    letGo?.();
  }

  /** To any point of the map, with the vehicle if he sits in one. Returns false when there is no room near it.
   * `far`: the place was not in the physics when he picked it; then no room at the first look is not the last word. */
  jumpAnywhere(at: { x: number; z: number }, far = !(this.cheats.ctx.world.isSolid?.(at.x, at.z) ?? true)): boolean {
    const { player, world, game } = this.cheats.ctx;
    const spotNow = (): VehicleSpot | null => {
      const k = player.mode === 'car' ? kindOf(player.cars()[0]!.kind) : null;
      const boat = k?.group === 'boat';
      const ride = k && { room: roomOf(k), paths: k.group === 'cycle', ...(boat && { water: player.waters() }) };
      return jumpSpot(this.cheats.land, world, at, player.getHeading(), ride, game.cheat.people());
    };
    const jump = ++this.jumps;
    const spot = spotNow();
    const deck = world.deckPoint(at.x, at.z);
    // A place far away is not in the physics yet at the moment of the jump. On foot he lands on the terrain, under or
    // beside a bridge he picked; a car finds no floor at all. So a car is set on the street the road net names (the
    // fleet holds it until the ground is in), and in both cases the place is looked for again once the solids are there.
    const road = spot || player.mode !== 'car' || !far ? null : (deck ?? world.roadSpots(at.x, at.z, { for: 'car', maxDistance: 200, set: true })[0] ?? null);
    if (!spot && !road) {
      this.cheats.say(player.mode === 'car' && kindOf(player.cars()[0]!.kind).group === 'boat' ? 'Da ist weit und breit kein Wasser' : 'Da ist kein Platz');
      return false;
    }
    const back = { ...player.getPosition(), heading: player.getHeading() };
    const first: { x: number; z: number; heading: number; y?: number } = spot ?? { x: road!.x, z: road!.z, heading: road!.heading, ...(deck && { y: deck.y }) };
    player.teleport(first.x, first.z, first.heading, first.y);
    this.cheats.done('jump', 'Schwupp, da bist du');
    const onIt = (s: VehicleSpot | null): boolean => !!s && (!deck || (s.y ?? -Infinity) >= deck.y - 1.5);
    if (!onIt(spot)) {
      let tries = 0;
      const again = (): void => {
        const here = player.getPosition();
        if (jump !== this.jumps || Math.hypot(here.x - first.x, here.z - first.z) > 60) return;
        // his own car stands on the deck: the search would only find that its place is taken
        // (the player's own position names the ground under the bridge, so the car is asked)
        const car = deck && player.mode === 'car' ? player.car?.position() : null;
        if (deck && car && Math.abs(car.y - deck.y) < 1.6 && (world.isSolid?.(car.x, car.z) ?? true)) return;
        const now = spotNow();
        if (now && onIt(now)) return player.teleport(now.x, now.z, now.heading, now.y);
        if (++tries <= 60) return void setTimeout(again, 250);
        if (spot) return; // on foot beside the bridge: he stays where he landed
        if (now) return player.teleport(now.x, now.z, now.heading, now.y); // the car: under the bridge is the best there is
        player.teleport(back.x, back.z, back.heading);
        this.cheats.say('Da ist kein Platz');
      };
      setTimeout(again, 250);
    }
    return true;
  }

  state(): Record<string, unknown> {
    return { night: this.night, frames: this.hud.framesShown(), weather: this.weather?.current() ?? null };
  }
}
