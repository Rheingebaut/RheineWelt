// One round in the big wheel: he sits in a gondola and looks about; it goes on by itself, and back at the bottom he gets off.
import { prompt } from '../../../core/actions';
import { formatEuro } from '../../../core/money';
import type { EventContext } from '..';
import { at, EAST, gondola, GROUND, lowest, WHEEL, type Stand } from './plan';
import { SEAT } from './rides';

const TAU = 2 * Math.PI;
/** Metres from the middle of the gondola to the eyes, towards the river. */
const LEANS = 0.15;

export class WheelRide {
  /** The gondola he sits in; −1 = none. */
  car = -1;
  /** How far round, radians. */
  private gone = 0;
  private last = 0;
  private yaw = 0;
  private pitch = 0;
  private off: (() => void)[] = [];

  constructor(private c: EventContext, private q: Stand, private cents: number) {}

  get playing(): boolean {
    return this.car >= 0;
  }

  /** `time`: seconds the wheel has turned (plan.ts). */
  begin(time: number): void {
    const { c } = this;
    if (this.playing) return;
    if (!c.pay(this.cents, this.q.name)) return c.events.emit('toast', { text: `Eine Runde kostet ${formatEuro(this.cents)}. So viel hast du nicht.` });
    this.car = lowest(time);
    this.last = gondola(this.car, time);
    this.gone = 0;
    this.yaw = EAST;
    this.pitch = -0.06;
    c.events.emit('screen.dip', {});
    c.player.setInputMode('arcade');
    c.events.emit('hud.quiet', { on: true });
    c.events.emit('arcade.start', { id: 'riesenrad', name: 'Riesenrad', rule: 'Eine Runde. Drüben liegt die Altstadt.', keys: [`${prompt('look')} – umsehen`, `${prompt('decline')} – aussteigen`], world: true });
    this.off = [
      c.events.on('input.aim', ({ dx, dy }) => {
        this.yaw -= dx;
        this.pitch = Math.max(-1.2, Math.min(0.9, this.pitch - dy));
      }),
      c.player.input.onAction('decline', () => this.stop()),
    ];
    this.update(time);
  }

  update(time: number): void {
    if (!this.playing) return;
    const t = gondola(this.car, time);
    this.gone += (((t - this.last) % TAU) + TAU) % TAU;
    this.last = t;
    if (this.gone >= TAU) {
      this.stop();
      return this.c.events.emit('toast', { text: 'Wieder unten. Die Knie sind noch ein bisschen weich.' });
    }
    const p = at(this.q, Math.sin(t) * WHEEL.r, -WHEEL.back);
    const high = WHEEL.axle + Math.cos(t) * WHEEL.r + SEAT.eye;
    this.c.player.setCamera({ x: p.x - Math.sin(this.yaw) * LEANS, y: GROUND + high, z: p.z - Math.cos(this.yaw) * LEANS, heading: this.yaw, pitch: this.pitch, fov: 62 });
    this.c.events.emit('arcade.state', { countdown: null, score: 0, left: 0, total: 0, crosshair: false, cover: 0, bars: [{ id: 'round', label: 'Runde', value: this.gone / TAU, text: `${Math.round(high)} m hoch` }], note: '' });
  }

  stop(): void {
    if (!this.playing) return;
    this.car = -1;
    for (const off of this.off) off();
    const { player, events } = this.c;
    player.setCamera(null);
    player.setInputMode('normal');
    events.emit('hud.quiet', { on: false });
    events.emit('arcade.close', {});
    events.emit('screen.dip', {});
  }

  state(): Record<string, unknown> {
    return { playing: this.playing, car: this.car, gone: this.gone / TAU };
  }
}
