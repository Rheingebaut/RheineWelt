// Driving a tram or the S-Bahn: gets the player into the cab and out again, hands his keys to the lever (lever.ts, cab.ts), moves
// him and the camera along, and shows what a driver has to know. For the player it is a `Mover`.
import { LABEL, LOSS, PLATE, SHEET } from '../../ui/look';
import type * as THREE from 'three';
import { duck } from './low';
import type { ArcadeState, Events } from '../../core/events';
import { wrapAngle } from '../../people/gait';
import type { Mover, Player } from '../../player/player';
import { prompt } from '../../core/actions';
import { Cab, type CabGauge, type CabWorld, type Guard } from './cab';
import { Lever } from './lever';
import type { Cabins } from './cabin';
import { FIXED_DT } from '../../player/physics';
import type { Train } from './train';

/** Metres of the camera behind the front body, and the height of what it looks at above the rail. */
const BEHIND = 15;
const ABOVE = 2.9;
/** The player's own eyes are so far above his feet. */
const EYE = 1.58;
/** Metres before the front end where he looks out: no pillar, no roof in the picture. */
const BEFORE = 1.8;
/** What the dial calls full, km/h. */
const DIAL = { tram: 80, sbahn: 140 } as const;
/** The plate at the right edge, above the dial. */
const PANEL = `position:absolute;right:16px;bottom:196px;display:flex;align-items:center;gap:14px;padding:6px 10px 6px 18px;${LABEL}${PLATE}font-size:20px;white-space:nowrap;pointer-events:none`;
/** In the driver's seat: one slim line at the lower edge, beside the map; the glass and the desk stay free. */
const STRIP = `position:absolute;left:236px;right:16px;bottom:8px;width:fit-content;max-width:calc(100% - 252px);margin:0 auto;box-sizing:border-box;display:flex;align-items:center;gap:12px;padding:3px 16px 3px 18px;${LABEL}${PLATE}font-size:18px;white-space:nowrap;pointer-events:none`;
const SIGN = 'order:2;flex:none;box-sizing:border-box;border-radius:50%;background:#fff;color:#111;text-align:center;font-variant-numeric:tabular-nums;';

type Action = { hint: string; run: () => void };
type Host = Pick<Player, 'mover' | 'mode' | 'cam' | 'walker' | 'input' | 'frozen' | 'carried'>;

const WHY: Record<Guard, string> = { speed: 'Zu schnell, sie bremst von selbst', signal: 'Zwangsbremsung: Das Signal war rot', end: 'Zwangsbremsung: Hier endet das Gleis' };
const COLOURS = { green: 'grün', yellow: 'gelb', red: 'rot' } as const;

/** One line under the sign: what comes next. */
export function news(g: CabGauge, light = 'Ampel', doors = 'Türen offen'): string {
  const m = (v: number): string => `${Math.round(v / 10) * 10} m`;
  if (g.guard) return WHY[g.guard];
  return [
    g.light && `${light} ${COLOURS[g.light.colour]} ${m(g.light.metres)}`,
    g.next && `${g.next.kmh} in ${m(g.next.metres)}`,
    g.doors !== 'closed' ? doors : g.stop && `${g.stop.name} ${m(g.stop.metres)}`,
  ].filter(Boolean).join(' · ');
}

/** What the job's bars say, in a few words for the strip in the cab, and whether one of them is an alarm. */
export function jobLine(bars: ArcadeState['bars']): { text: string; alarm: boolean } {
  const of = (id: string): string | undefined => bars.find((b) => b.id === id)?.text;
  const [time, mood, load] = [of('job-time'), of('job-care'), of('job-load')];
  return { text: [time && `Fahrplan ${time}`, mood && `Stimmung ${mood}`, load && (load === '1' ? '1 Fahrgast' : `${load} Fahrgäste`)].filter(Boolean).join(' · '), alarm: bars.some((b) => b.alarm) };
}

export class TramDriver implements Mover {
  readonly rides = true;
  readonly drives = true;
  readonly cab: Cab;
  private lever = new Lever();
  private want = { drive: 0, hard: false };
  private heading = 0;
  /** Seconds since the last picture; and whether he looked through his own eyes in it. */
  private since = 0;
  private inside = false;
  private panel: { el: HTMLElement; sign: HTMLElement; text: HTMLElement; job: HTMLElement; seat: boolean | null } | null = null;
  /** What the job of his line says now; null = he only drives. */
  private job: { text: string; alarm: boolean; note: string | undefined } | null = null;

  constructor(private player: Host, private events: Events, world: CabWorld, private root: HTMLElement | null = null, private cabins: Cabins | null = null) {
    this.cab = new Cab(world);
    events.on('arcade.state', (s) => (this.job = { ...jobLine(s.bars), note: /Tür|wechsel/.test(s.note) ? s.note : undefined }));
    events.on('arcade.close', () => (this.job = null));
    const { input } = player;
    const before = input.padContext;
    input.padContext = () => {
      const c = before();
      return c === 'foot' && this.driven() ? 'car' : c; // the triggers are power and brake, as in a car
    };
  }

  driven(): boolean {
    return this.cab.driven();
  }
  what(): string | null {
    return this.cab.train?.kind.id ?? null;
  }

  where(): { train: Train; body: number; cab: boolean } | null {
    const { train } = this.cab;
    return train && { train, body: 0, cab: true };
  }

  /** The corners of his windscreen, for the rain on it; null = he does not sit behind it now. */
  glass(): readonly THREE.Vector3[] | null {
    return this.inside ? (this.cabins?.glass() ?? null) : null;
  }

  /** What the key does here: into the cab of a tram that stands, or out of it. */
  action(e: string): Action | null {
    if (this.driven()) return this.cab.speed() < 0.3 ? { hint: `${e} – aussteigen`, run: () => this.land() } : null;
    const { walker, mover, mode } = this.player;
    if (!walker || mover || mode !== 'foot') return null;
    const train = this.cab.offer(walker.curr.x, walker.curr.z, walker.curr.y);
    if (!train) return null;
    return {
      hint: `${e} – Bahn nehmen`,
      run: () => this.take(train),
    };
  }

  /** Into the driver's seat of this tram. */
  take(train: Train): void {
    const { walker, cam } = this.player;
    this.cab.enter(train);
    this.player.mover = this;
    walker!.setEnabled(false);
    this.heading = train.heading;
    cam.yaw = train.heading;
    cam.pitch = 0.2;
    this.want = { drive: 0, hard: false };
    this.lever.rest();
    this.events.emit('toast', { text: `${prompt('accelerate')} – mehr Kraft · ${prompt('brake')} – bremsen · ${prompt('handbrake')} – Notbremse`, seconds: 7 });
    this.after();
  }

  // ---- as the player's mover
  fixedUpdate(still: boolean): void {
    const c = this.player.input.controls();
    if (still || c.handbrake) this.lever.brake();
    // with open doors, or held at a stop, it must not go off by itself afterwards
    else if (this.lever.notch > 0 && !this.lever.pressed && this.cab.waits()) this.lever.rest();
    this.want = { drive: still || c.handbrake ? -1 : this.lever.update(FIXED_DT, c.forward), hard: c.handbrake && !still };
  }

  render(figure: THREE.Group): void {
    const { cam } = this.player;
    figure.visible = false; // he sits inside
    if (!cam.firstPerson()) cam.distance = BEHIND;
  }

  speed(): number {
    return this.cab.speed();
  }

  pace(): number {
    return Math.min(1, this.cab.speed() / 60);
  }

  land(): void {
    if (this.cab.speed() < 0.3) this.out();
    else this.events.emit('toast', { text: 'Erst anhalten.', seconds: 2 });
  }

  stop(): void {
    this.out();
  }

  saveSpot(): { x: number; z: number } {
    return this.cab.beside() ?? this.player.walker!.curr;
  }

  landingSpot(): { x: number; y: number; z: number } {
    return this.cab.beside() ?? { ...this.player.walker!.curr };
  }

  private out(): void {
    const { player } = this;
    if (player.mover !== this) return;
    const spot = this.cab.leave(true);
    player.mover = null;
    const { walker } = player;
    walker!.setEnabled(true);
    if (spot) {
      walker!.place(spot.x, spot.z, this.heading, spot.y);
      walker!.safe = { x: spot.x, z: spot.z };
    }
    if (!player.cam.firstPerson()) player.cam.distance = 5.5;
    this.cabins?.hide();
    this.inside = false;
    this.show(null);
  }

  // ---- around the step of the traffic
  drive(dt: number): void {
    this.since += dt;
    if (this.driven()) return this.cab.update(dt, this.want.drive, this.want.hard);
    const { walker, mover, mode } = this.player;
    if (walker && !mover && mode === 'foot') this.cab.wait(dt, walker.curr.x, walker.curr.z, walker.curr.y);
  }

  after(): void {
    if (this.player.mover !== this) return;
    if (!this.cab.there()) return this.out(); // the traffic was cleared
    const seat = this.cab.seat()!;
    const { walker, cam } = this.player;
    const gauge = this.cab.gauge()!;
    const own = cam.firstPerson();
    const train = this.cab.train!;
    const eyes = own ? (this.cabins?.show(train, { kind: train.kind.id, v: train.v, a: train.a, lever: this.want.drive, hard: this.want.hard, gauge }, this.since, wrapAngle(cam.yaw - seat.heading)) ?? null) : null;
    this.since = 0;
    if (!own) this.cabins?.hide();
    // he sits down with his eyes on the track and the desk
    if (eyes && !this.inside) [cam.yaw, cam.pitch] = [seat.heading, this.cabins!.down()];
    this.inside = eyes !== null;
    const on = own ? BEFORE : 0;
    const turn = wrapAngle(seat.heading - this.heading);
    this.heading = seat.heading;
    cam.yaw += turn;
    const y = cam.firstPerson() ? seat.eye - EYE : seat.y + ABOVE - duck(this.cab.train!, seat, cam, seat.heading, BEHIND);
    walker!.curr = eyes ? { x: eyes.x, y: eyes.y - EYE, z: eyes.z } : { x: seat.x - Math.sin(seat.heading) * on, y, z: seat.z - Math.cos(seat.heading) * on };
    walker!.prev = { ...walker!.curr };
    walker!.heading = seat.heading;
    this.player.carried(turn);
    this.show(gauge);
  }

  private show(g: CabGauge | null): void {
    this.events.emit('arcade.gauge', { gauge: g && { kmh: g.kmh, reversing: false, handbrake: g.doors !== 'closed', scaleKmh: DIAL[this.cab.train?.line.kind ?? 'tram'], sign: this.cab.train?.line.ref ?? '', dash: this.inside } });
    if (!this.root) return;
    if (!this.panel) {
      const [el, sign, text, job] = ['div', 'b', 'span', 'span'].map((t) => document.createElement(t)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
      el.id = 'tram-panel';
      el.append(sign, text, job);
      this.root.append(el);
      this.panel = { el, sign, text, job, seat: null };
    }
    const { el, sign, text, job } = this.panel;
    const seat = this.inside;
    if (this.panel.seat !== seat) {
      this.panel.seat = seat;
      el.style.cssText = seat ? STRIP : PANEL;
      sign.style.cssText = seat ? `${SIGN}width:32px;height:32px;border:4px solid #c1121f;font-size:15px;line-height:24px` : `${SIGN}width:46px;height:46px;border:6px solid #c1121f;font-size:21px;line-height:34px`;
      job.style.cssText = `order:3;font-size:16px;overflow:hidden;text-overflow:ellipsis;${seat ? '' : 'display:none'}`;
    }
    el.style.display = g ? 'flex' : 'none';
    if (!g) return;
    if (sign.textContent !== String(g.limit)) sign.textContent = String(g.limit);
    el.style.color = g.kmh > g.limit + 5 || g.guard || g.light?.colour === 'red' ? LOSS : SHEET;
    const ahead = news(g, this.cab.train?.line.kind === 'sbahn' ? 'Signal' : 'Ampel', seat ? this.job?.note : undefined);
    const t = seat ? ahead : `${this.lever.words()} · ${ahead}`; // in the cab the lever itself shows it
    if (text.textContent !== t) text.textContent = t;
    if (!seat) return;
    const said = this.job?.text ?? '';
    if (job.textContent !== said) job.textContent = said;
    job.style.color = this.job?.alarm ? LOSS : SHEET;
  }
}
