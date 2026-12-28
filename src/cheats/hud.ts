// What the cheats show in the picture: the frame time.
import { h, show } from '../ui/dom';

const CSS = `
#frame-time { position: absolute; left: 18px; bottom: 236px; font-size: 13px; font-variant-numeric: tabular-nums; pointer-events: none; }
`;

export type CheatHud = ReturnType<typeof createCheatHud>;

export function createCheatHud(root: HTMLElement) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const hud = root.querySelector<HTMLElement>('#hud') ?? root;

  const write = (el: HTMLElement, text: string): void => {
    if (el.textContent !== text) el.textContent = text;
  };

  const frames = h('div', { id: 'frame-time', class: 'panel' });
  show(frames, false);
  hud.append(frames);
  let loop = 0;
  const measure = (): void => {
    let last = performance.now();
    let from = last;
    let times: number[] = [];
    const tick = (now: number): void => {
      times.push(now - last);
      last = now;
      if (now - from > 500) {
        const mean = times.reduce((a, b) => a + b, 0) / times.length;
        write(frames, `${mean.toFixed(1)} ms je Bild · ${Math.round(1000 / mean)} Bilder/s · längstes ${Math.max(...times).toFixed(0)} ms`);
        times = [];
        from = now;
      }
      loop = requestAnimationFrame(tick);
    };
    loop = requestAnimationFrame(tick);
  };

  return {
    showFrames(on: boolean): boolean {
      cancelAnimationFrame(loop);
      show(frames, on);
      if (on) {
        frames.textContent = 'misst …';
        measure();
      }
      return on;
    },
    framesShown: (): boolean => !frames.hidden,
  };
}
