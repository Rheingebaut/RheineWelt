// What the driver gets to see: a red burst that blinds for a moment, and a plate with the speed.
import { h, show } from '../../ui/dom';
import { ALARM, FONT, NUMBER, PLATE, STAR } from '../../ui/look';
import { BURST, TINT, blinded, type Shot } from './rules';

// under the plate of the district, over the place where the flash is seen
const CSS = `
#speed-camera-veil { position: absolute; z-index: 4; inset: 0; pointer-events: none; background: radial-gradient(circle at var(--x) var(--y), #fff 0, #ffd9d0 9vmax, #ff4a35 26vmax, #e0100c 55vmax, #b80008 100vmax); }
#speed-camera-veil.soft { background: #d0100c; }
#speed-camera-plate { position: absolute; z-index: 4; left: 50%; top: max(14%, 122px); translate: -50% 0; min-width: 260px; box-sizing: border-box; padding: 12px 36px 14px; text-align: center; pointer-events: none; white-space: nowrap;
  font: 500 22px/1.2 ${FONT}; ${PLATE} box-shadow: inset 0 0 0 2px ${ALARM}; }
#speed-camera-plate .kmh { ${NUMBER} font-size: 58px; margin: 2px 0 6px; }
#speed-camera-plate .best { margin-top: 4px; font-size: 19px; opacity: .92; }
#speed-camera-plate.record .kmh, #speed-camera-plate.record .best { color: ${STAR}; opacity: 1; }
#ui:has(#pause:not([hidden])) :is(#speed-camera-plate, #speed-camera-veil), #ui:has(#map:not([hidden])) :is(#speed-camera-plate, #speed-camera-veil) { visibility: hidden; }
`;

/** Where the camera is in the picture: `x`, `y` from 0 to 1, null when it is behind; `facing` as in `blinded`. */
export interface Seen {
  facing: number;
  at: { x: number; y: number } | null;
}
const SHOWN = 3.5;

export class CameraNote {
  private kmh = h('div', { class: 'kmh' });
  private more = h('div');
  private best = h('div', { class: 'best' });
  private plate = h('div', { id: 'speed-camera-plate' }, h('div', {}, 'Geblitzt!'), this.kmh, this.more, this.best);
  private veil = h('div', { id: 'speed-camera-veil' });
  /** Seconds since the burst; Infinity = there is none. */
  private age = Infinity;
  private facing = 1;
  private left = 0;
  private calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(root: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    show(this.plate, false);
    show(this.veil, false);
    root.append(this.veil, this.plate); // over the instruments as well, only the plate stays readable
  }

  /** `best` = the line about the best speeds, `record` = this one is better than an older one. */
  put(s: Shot, best: string, record: boolean, seen: Seen): void {
    this.best.textContent = best;
    this.plate.classList.toggle('record', record);
    this.kmh.textContent = `${s.kmh} km/h`;
    this.more.textContent = `${s.kmh - s.limit} zu schnell, erlaubt sind ${s.limit}`;
    show(this.plate, true);
    show(this.veil, true);
    // out of the picture there is no bright middle, only the red
    this.veil.classList.toggle('soft', this.calm || !seen.at);
    this.veil.style.setProperty('--x', `${(seen.at?.x ?? 0.5) * 100}%`);
    this.veil.style.setProperty('--y', `${(seen.at?.y ?? 0.5) * 100}%`);
    this.facing = seen.facing;
    this.age = 0;
    this.veil.style.opacity = String(blinded(0, this.facing, this.calm));
    this.left = SHOWN;
  }

  /** In the time of the game. */
  update(dt: number): void {
    if (this.age < Infinity) {
      this.age += dt;
      this.veil.style.opacity = String(blinded(this.age, this.facing, this.calm));
      if (this.age >= (this.calm ? TINT.over : BURST.over)) {
        this.age = Infinity;
        show(this.veil, false);
      }
    }
    if (this.left > 0 && (this.left -= dt) <= 0) show(this.plate, false);
  }
}
