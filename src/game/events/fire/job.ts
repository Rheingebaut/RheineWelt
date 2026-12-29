// The call to the burning church as a job (src/game/street/jobs/): the pump engine from the station to the square, the hose on the
// hydrant, up into the basket, and the water. The rules only: what stands and flies there is drawn by index.ts. Pure.
import { toCents } from '../../../core/money';
import type { JobKind, JobPlace } from '../../street/jobs/kind';
import { payFactor } from '../../street/jobs/pay';
import { clock, standsAt, type End, type Goal, type Me, type Out, type Work } from '../../street/jobs/work';
import { SECTORS } from './place';
import type { RoofFire } from './spread';

export const JOB = 'feuerwehr';
/** Seconds the fire has had when the alarm comes, and how far it gets at most before there is water: who takes his time still has something to save. */
export const ALARM = 25;
export const LATEST = 175;
/** Seconds to put the hose on the hydrant. */
const COUPLING = 3;
/** Metres to a place at which the key does something. */
const ARM = 3;
/** Seconds of water after which the other crews can do it alone. */
const LONGEST = 480;
/** Every so many seconds of water another crew opens its valve: for how long the pressure is down, and how far. */
const DIP = { every: 55, first: 30, lasts: 11, to: 0.62 };
/** Less of the roof than this and there is nothing left to put out. */
const LOST = 0.2;

export type Phase = 'drive' | 'hydrant' | 'ladder' | 'water';

export interface Spot {
  x: number;
  z: number;
}

/** What the job needs of the world. */
export interface FireSite {
  readonly fire: RoofFire;
  /** It is still that evening. */
  readonly stands: boolean;
  readonly spots: { pump: Spot; hydrant: Spot; ladder: Spot };
  /** He sits in the pump engine. */
  inside(): boolean;
  /** The hoses lie: from the hydrant to the pump, and on to the ladder. */
  hoses(on: boolean): void;
  /** He has the nozzle, or gives it back. */
  nozzle(on: boolean): void;
  readonly manned: boolean;
  /** Share of the full pressure at the nozzle. */
  pressure(share: number): void;
  /** What the water does right now, in a few words. */
  note(): string;
  /** The job is over, for whatever reason. */
  over(): void;
}

const away = (me: Spot, at: Spot): number => Math.hypot(me.x - at.x, me.z - at.z);
export const pressureAt = (seconds: number): number => {
  const t = seconds - DIP.first;
  if (t < 0) return 1;
  const into = t % DIP.every;
  // down in a second, up in two
  const down = Math.min(1, into, Math.max(0, (DIP.lasts - into) / 2));
  return 1 - (1 - DIP.to) * down;
};
/** Cents, by the points out of 100. */
export const firePay = (points: number): number => toCents(Math.round((80 + points * 2.2) * payFactor()));

export class FireJob implements Work {
  readonly rule = 'Mit dem Löschfahrzeug zum Kirchplatz. Je länger du brauchst, desto mehr brennt.';
  end: End | null = null;
  earned = 0;
  phase: Phase = 'drive';
  private time = 0;
  private wet = 0;
  private coupling = -1;
  private me: Me | null = null;
  private weak = false;
  private arrived = 0;

  constructor(readonly name: string, private site: FireSite, private out: Out) {
    while (site.fire.time < ALARM) site.fire.step(0.25);
    out.police?.({ excused: (deed) => deed === 'auffaellig' });
    out.say('Dachstuhlbrand, St. Peter, Kirchplatz. Alle sind draußen, die Drehleiter ist unterwegs.', 6);
  }

  goal(): Goal | null {
    const { pump, hydrant, ladder } = this.site.spots;
    if (this.end) return null;
    if (this.phase === 'drive') return { ...pump, radius: 4.5 };
    if (this.phase === 'hydrant') return { ...hydrant, radius: 1.5 };
    return this.site.manned ? null : { ...ladder, radius: 2.5 };
  }

  update(dt: number, me: Me): void {
    if (this.end) return;
    if (!this.site.stands) return this.quit('Der Abend ist vorbei.');
    this.me = me;
    this.time += dt;
    const { site } = this;
    if (this.phase !== 'water') {
      if (site.fire.time < LATEST) site.fire.step(dt);
    } else this.fight(dt);
    if (this.phase === 'drive') {
      if (me.riding && site.inside() && standsAt(me, this.goal()!)) {
        this.phase = 'hydrant';
        this.arrived = this.time;
        this.out.say('Steht gut. Aussteigen, Schlauch an den Hydranten!', 5);
      }
    } else if (this.phase === 'hydrant' && this.coupling >= 0) {
      // whoever walks away lets go
      this.coupling = me.riding || away(me, site.spots.hydrant) > ARM + 0.5 ? -1 : this.coupling + dt;
      if (this.coupling < COUPLING) return;
      this.phase = 'ladder';
      site.hoses(true);
      this.out.say('Wasser marsch! Jetzt in den Korb der Drehleiter.', 5);
    }
  }

  private fight(dt: number): void {
    const { fire } = this.site;
    this.wet += dt;
    // the far end of the choir is out of reach of this ladder: that is the crew on the east side's work, which also helps where it
    // burns worst over there; others keep the houses wet
    fire.step(dt, [{ on: { sector: SECTORS - 1 }, power: 0.4 }, { on: { sector: fire.hottest(true) }, power: 0.2 }, { on: { row: 0 }, power: 0.12 }, { on: { row: 1 }, power: 0.12 }]);
    const p = pressureAt(this.wet);
    this.site.pressure(p);
    if (p < 0.9 !== this.weak) {
      this.weak = !this.weak;
      this.out.say(this.weak ? 'Der Druck fällt, die anderen ziehen Wasser. Höher halten!' : 'Der Druck ist wieder da.', 3);
    }
    if (fire.out) this.finish(true);
    else if (fire.saved().roof < LOST) this.finish(false);
    else if (this.wet > LONGEST) this.finish(true, 'Die anderen Züge machen den Rest.');
  }

  private finish(won: boolean, more = ''): void {
    const s = this.site.fire.saved();
    const points = this.site.fire.points();
    const pct = (v: number): string => `${Math.round(v * 100)} %`;
    if (won) {
      this.earned = firePay(points);
      this.out.pay(this.earned, 'Einsatz');
    }
    this.end = {
      title: !won ? 'Der Dachstuhl ist verloren' : points >= 80 ? 'Feuer aus' : points >= 60 ? 'Feuer aus, Dach halb weg' : 'Am Ende gelöscht',
      text: `${won ? 'Verletzt ist niemand' : 'Die Mauern stehen noch, und verletzt ist niemand'}. ${points} von 100 Punkten.${more && ` ${more}`}`,
      won, time: null, ...(won && { points }),
      lines: [`Anfahrt  ${clock(this.arrived)}`, `Am Strahlrohr  ${clock(this.wet)}`, `Dach gerettet  ${pct(s.roof)}`, `Turm gerettet  ${pct(s.tower)}`, `Gewölbe heil  ${pct(s.vaults)}`, `Nachbarhäuser heil  ${pct(s.rows)}`],
    };
  }

  action(): { hint: string; run: () => void } | null {
    const { me, site } = this;
    if (this.end || !me || me.riding || site.manned) return null;
    if (this.phase === 'hydrant' && this.coupling < 0 && away(me, site.spots.hydrant) < ARM) return { hint: 'Schlauch anschließen', run: () => (this.coupling = 0) };
    if ((this.phase === 'ladder' || this.phase === 'water') && away(me, site.spots.ladder) < ARM + 1.5) {
      return {
        hint: 'in den Korb',
        run: () => {
          this.phase = 'water';
          site.nozzle(true);
        },
      };
    }
    return null;
  }

  quit(why: string): void {
    this.end ??= { title: 'Abgebrochen', text: why, lines: [], won: false, time: null };
  }

  dispose(): void {
    this.out.police?.(null);
    this.site.nozzle(false);
    this.site.over();
  }

  board(): ReturnType<Work['board']> {
    const { fire } = this.site;
    const s = fire.saved();
    const heat = fire.heat.reduce((a, b) => a + b, 0) / SECTORS;
    const bar = (id: string, label: string, value: number, alarm: boolean) => ({ id, label, value, text: `${Math.round(value * 100)} %`, alarm });
    const bars = [bar('fire-heat', 'Feuer', heat, heat > 0.6), bar('fire-roof', 'Dach', s.roof, s.roof < 0.4), bar('fire-tower', 'Turm', s.tower, s.tower < 0.6)];
    if (this.phase === 'water') {
      const p = pressureAt(this.wet);
      return { bars: [...bars, bar('fire-press', 'Druck', p, p < 0.9)], note: this.site.manned ? this.site.note() : 'Niemand am Strahlrohr: zurück in den Korb!' };
    }
    if (this.phase === 'hydrant' && this.coupling >= 0) return { bars: [...bars, bar('fire-hose', 'Schlauch', this.coupling / COUPLING, false)], note: 'Kupplung zudrehen …' };
    return { bars, note: { drive: 'Zum Kirchplatz, neben die Kirche', hydrant: 'Schlauch an den Hydranten', ladder: 'In den Korb der Drehleiter' }[this.phase] };
  }
}

export interface Station {
  place: JobPlace;
  /** Today is the day, and the fire burns. */
  burns(): boolean;
  /** Offers the jump to that day; what the key does until then. */
  ask(): void;
  near(): boolean;
  /** The pump engine to the station's mark and him into it; false = no room. */
  board(): boolean;
  site(): FireSite;
}

export const fireJobs = (s: Station): JobKind => ({
  id: JOB,
  map: 'fire',
  colour: 0xff3b24,
  word: 'Feuerwehr',
  verb: 'Einsatz fahren',
  onFoot: null, // the engine stands there
  none: '„Gerade ist alles ruhig. Zum Glück.“',
  again: 'Noch einmal ausrücken',
  excuses: ['auffaellig'],
  siren: true,
  places: [s.place],
  grab: (e) => (!s.burns() && s.near() ? { hint: `${e} – ${s.place.name}: Einsatz fahren`, run: () => s.ask() } : null),
  offer: (_place, { best }) =>
    s.burns()
      ? {
          note: `„St. Peter brennt, und uns fehlt wer am Steuer. Kannst du?“${best[1] ? ` · Bisher: ${best[1]} von 100 Punkten` : ''}`,
          rows: [{
            id: 'start', label: 'Löschfahrzeug übernehmen', step: 1, detail: 'zum Kirchplatz, Schlauch anschließen, löschen · mehr Geld, je mehr stehen bleibt',
            make: (out) => (s.board() ? new FireJob('St. Peter brennt', s.site(), out) : null),
          }],
        }
      : null,
});
