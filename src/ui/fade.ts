// A short dip to black when the player gets into or out of a vehicle: the change of place and
// camera is instant, the dip hides the jump. (Until there are clips for opening the door.)
import type { Events } from '../core/events';
import { FONT, LAND } from './look';
import { Prompts } from './prompts';

export function createFade(events: Events, root: HTMLElement): void {
  const el = document.createElement('div');
  el.id = 'fade';
  el.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:5;';
  root.append(el);
  const dip = (): void => {
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ opacity: 0.92 }, { opacity: 0.92, offset: 0.25 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
  };
  events.on('player.entered_vehicle', dip);
  events.on('player.left_vehicle', dip);
  events.on('screen.dip', dip);

  const night = document.createElement('div');
  night.id = 'night';
  night.style.cssText = `position:absolute;inset:0;background:#000;opacity:0;visibility:hidden;pointer-events:none;z-index:5;display:flex;align-items:center;justify-content:center;color:${LAND};font:600 96px ${FONT};font-variant-numeric:tabular-nums;transition:opacity .45s,visibility .45s;`;
  root.append(night);
  const prompts = new Prompts(events);
  let more = '';
  events.on('screen.black', ({ on, text, lines }) => {
    night.style.opacity = on ? '1' : '0';
    night.style.visibility = on ? 'visible' : 'hidden';
    if (text === undefined || (night.firstChild?.textContent ?? '') + more === text + (lines ?? []).join()) return;
    more = (lines ?? []).join();
    night.style.flexDirection = 'column';
    night.replaceChildren(document.createTextNode(text), ...(lines ?? []).map((l) => {
      const p = document.createElement('p');
      p.style.cssText = `margin:18px 0 0;font:500 26px/1.4 ${FONT};max-width:36em;text-align:center;`;
      p.append(...prompts.nodes(l, 'foot'));
      return p;
    }));
  });
}
