// What the driver gets to see: a short white veil over the picture, and a plate with the speed.
import { h, show } from '../../ui/dom';
import { ALARM, FONT, NUMBER, PLATE, STAR } from '../../ui/look';
import type { Shot } from './rules';

// under the plate of the district, over the place where the flash is seen
const CSS = `
#speed-camera-veil { position: absolute; inset: 0; background: #fff; pointer-events: none; }
#speed-camera-plate { position: absolute; left: 50%; top: max(14%, 122px); translate: -50% 0; min-width: 260px; box-sizing: border-box; padding: 12px 36px 14px; text-align: center; pointer-events: none; white-space: nowrap;
  font: 500 22px/1.2 ${FONT}; ${PLATE} box-shadow: inset 0 0 0 2px ${ALARM}; }
#speed-camera-plate .kmh { ${NUMBER} font-size: 58px; margin: 2px 0 6px; }
#speed-camera-plate .best { margin-top: 4px; font-size: 19px; opacity: .92; }
#speed-camera-plate.record .kmh, #speed-camera-plate.record .best { color: ${STAR}; opacity: 1; }
#ui:has(#pause:not([hidden])) #speed-camera-plate, #ui:has(#map:not([hidden])) #speed-camera-plate { visibility: hidden; }
`;

/** How white the picture gets, and the seconds it takes to clear. */
const VEIL = { most: 0.6, calm: 0.18, seconds: 0.3 };
const SHOWN = 3.5;

export class CameraNote {
  private kmh = h('div', { class: 'kmh' });
  private more = h('div');
  private best = h('div', { class: 'best' });
  private plate = h('div', { id: 'speed-camera-plate' }, h('div', {}, 'Geblitzt!'), this.kmh, this.more, this.best);
  private veil = h('div', { id: 'speed-camera-veil' });
  private white = 0;
  private left = 0;
  private most = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? VEIL.calm : VEIL.most;

  constructor(root: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    show(this.plate, false);
    show(this.veil, false);
    root.prepend(this.veil); // under everything one has to read
    root.append(this.plate);
  }

  /** `best` = the line about the best speeds, `record` = this one is better than an older one. */
  put(s: Shot, best: string, record: boolean): void {
    this.best.textContent = best;
    this.plate.classList.toggle('record', record);
    this.kmh.textContent = `${s.kmh} km/h`;
    this.more.textContent = `${s.kmh - s.limit} zu schnell, erlaubt sind ${s.limit}`;
    show(this.plate, true);
    show(this.veil, true);
    this.veil.style.opacity = String(this.most);
    this.white = VEIL.seconds;
    this.left = SHOWN;
  }

  /** In the time of the game. */
  update(dt: number): void {
    if (this.white > 0) {
      this.white = Math.max(0, this.white - dt);
      this.veil.style.opacity = String(this.most * (this.white / VEIL.seconds));
      if (this.white === 0) show(this.veil, false);
    }
    if (this.left > 0 && (this.left -= dt) <= 0) show(this.plate, false);
  }
}
