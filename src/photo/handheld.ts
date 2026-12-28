// The camera in the player's hand (stage two of the photo mode, docs/dev/photo-mode.md): the game stands still, the display
// goes away, he moves the camera about himself, and the release takes a photo that is saved as a file.
import type * as THREE from 'three';
import { KEY_LABELS } from '../core/actions';
import type { PadSymbol } from '../core/controller';
import type { Events } from '../core/events';
import { h, show } from '../ui/dom';
import { FONT, INK, KEY, LAND, PILL_PLATE } from '../ui/look';
import type { Prompts } from '../ui/prompts';
import { symbol } from '../ui/symbols';
import { moved, photoName, photoSizes, turned, watchMoments, zoomed, type CameraPose } from './camera';
import { hideGuides, type PhotoMode } from './index';

const CSS = `
#ui.photographing > :not(#photo-camera) { opacity: 0 !important; pointer-events: none !important; }
#photo-camera { position: absolute; inset: 0; z-index: 6; font: 500 17px/1.3 ${FONT}; pointer-events: none; }
#photo-camera .foot { position: absolute; left: 0; right: 0; bottom: 22px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
#photo-keys, #photo-note { ${PILL_PLATE} box-sizing: border-box; max-width: 94vw; padding: 6px 18px 7px; }
#photo-keys { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 18px; }
#photo-keys kbd { ${KEY} margin-right: 7px; padding: 0 8px 1px; line-height: 1.25; font-family: inherit; }
#photo-keys .pad-key { margin-right: 7px; }
#photo-dark { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: ${INK}; color: ${LAND}; font-size: 30px; }
#photo-camera [hidden] { display: none; }
`;

export interface HandheldOptions {
  events: Events;
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  prompts: Prompts;
  photo: PhotoMode;
  player: {
    readonly frozen: boolean;
    readonly taken: boolean;
    getPosition(): { x: number; y: number; z: number };
    fromOutside(on: boolean): void;
    input: { onAction(name: 'photo', run: () => void): unknown };
  };
  standAt(x: number, z: number, from?: number): number | null;
}

export interface Handheld {
  /** Once per picture, after everybody else has set the camera. */
  update(dt: number): void;
  /** For the debug hook. */
  state(): { open: boolean; developing: boolean; pose: CameraPose | null; saved: string | null; size: { width: number; height: number } | null };
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export function createHandheld(o: HandheldOptions): Handheld {
  const { events, camera, canvas, prompts } = o;
  const moments = watchMoments(events, o.player);
  let pose: CameraPose | null = null;
  let developing = false;
  let leaving = false;
  let saved: string | null = null;
  let size: { width: number; height: number } | null = null;
  let before = { fov: camera.fov, guides: (): void => {} };
  /** The mouse was captured while the camera was out: losing it is the Escape key. */
  let mine = false;
  let dragging = false;
  let openedAt = -Infinity;
  let closedAt = -Infinity;
  const down = new Set<string>();

  // ---- what stands on the screen
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const keys = h('div', { id: 'photo-keys' });
  const note = h('div', { id: 'photo-note' });
  const dark = h('div', { id: 'photo-dark' }, 'Foto wird entwickelt …');
  const foot = h('div', { class: 'foot' }, note, keys);
  const el = h('div', { id: 'photo-camera' }, foot, dark);
  for (const e of [el, note, dark]) show(e, false);
  o.root.append(el);
  prompts.follow(() => {
    const pad = prompts.device === 'pad';
    const item = (key: string, sign: PadSymbol[], text: string): HTMLElement => h('span', {}, ...(pad ? sign.map((s) => symbol(s, prompts.settings.labels)) : [h('kbd', {}, key)]), text);
    keys.replaceChildren(
      item(KEY_LABELS.move, ['LS'], 'bewegen'),
      item(KEY_LABELS.look, ['RS'], 'umsehen'),
      ...(pad ? [] : [item(`${KEY_LABELS.jump} / ${KEY_LABELS.sprint}`, [], 'hoch / runter')]),
      item('Mausrad', ['L2', 'R2'], 'Zoom'),
      item('Klick / Enter', ['cross'], 'auslösen'),
      item('Esc', ['circle'], 'zurück'),
    );
  });
  let noteTimer = 0;
  const say = (text: string): void => {
    note.textContent = text;
    show(note, true);
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => show(note, false), 7000);
  };

  // ---- out and away
  const lock = (): void => {
    try {
      const p = canvas.requestPointerLock() as unknown;
      if (p instanceof Promise) p.catch(() => {});
    } catch {
      /* looking works by dragging as well */
    }
  };

  function open(): void {
    if (pose || o.photo.busy || !moments.free()) return;
    openedAt = performance.now();
    before = { fov: camera.fov, guides: hideGuides(o.scene) };
    events.emit('photo.camera', { on: true });
    events.emit('game.paused', { paused: true });
    o.player.fromOutside(true);
    const { x, y, z } = camera.position;
    const e = camera.rotation.clone().reorder('YXZ');
    pose = { x, y, z, heading: e.y, pitch: e.x, fov: camera.fov };
    show(note, false);
    show(el, true);
    o.root.classList.add('photographing');
    setTimeout(() => pose && document.pointerLockElement !== canvas && lock(), 60); // the pause has just let go of the mouse
  }

  function tidy(): void {
    if (!pose) return;
    pose = null;
    mine = dragging = leaving = false;
    down.clear();
    closedAt = performance.now();
    before.guides();
    camera.fov = before.fov;
    camera.updateProjectionMatrix();
    o.player.fromOutside(false);
    show(el, false);
    o.root.classList.remove('photographing');
    events.emit('photo.camera', { on: false });
  }

  /** The mouse is let go first: the Interface takes a mouse that is lost while playing for the pause key. */
  async function leave(): Promise<void> {
    if (!pose || developing || leaving) return;
    leaving = true;
    mine = false;
    if (document.pointerLockElement === canvas) {
      const gone = new Promise<void>((r) => document.addEventListener('pointerlockchange', () => r(), { once: true }));
      document.exitPointerLock();
      await Promise.race([gone, wait(200)]);
    }
    if (!pose) return;
    tidy();
    events.emit('game.paused', { paused: false });
  }

  // ---- the photo
  async function release(): Promise<void> {
    if (!pose || developing || leaving || performance.now() - openedAt < 300) return; // the press that opened it is no release
    developing = true;
    show(dark, true);
    show(foot, false);
    await wait(80); // so that the words are on the screen before the graphics card is busy
    try {
      const photo = await take();
      const name = photoName(new Date());
      const a = document.createElement('a');
      a.href = URL.createObjectURL(photo.blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      [saved, size] = [name, { width: photo.width, height: photo.height }];
      say(`Gespeichert: ${name}`);
    } catch (e) {
      console.warn('photo: none came out,', e);
      say('Das Foto hat nicht geklappt. Probier es noch mal.');
    } finally {
      developing = false;
      show(dark, false);
      show(foot, true);
    }
  }
  async function take(): Promise<Awaited<ReturnType<PhotoMode['take']>>> {
    const sizes = photoSizes(window.innerWidth, window.innerHeight);
    for (const [i, s] of sizes.entries()) {
      try {
        return await o.photo.take(s);
      } catch (e) {
        if (i === sizes.length - 1) throw e;
        console.warn(`photo: ${s.width} × ${s.height} is too much here,`, e);
      }
    }
    throw new Error('photo: no size to take');
  }

  // ---- keys and mouse: while it is out nobody else hears them
  const swallow = (e: Event): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const listen = <K extends keyof WindowEventMap>(name: K, run: (e: WindowEventMap[K]) => void): void =>
    window.addEventListener(name, run, { capture: true, passive: false });
  listen('keydown', (e) => {
    // one press of Escape puts the camera away and must not open the pause menu as well
    if (!pose) return void (e.code === 'Escape' && performance.now() - closedAt < 300 && swallow(e));
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    swallow(e);
    down.add(e.code);
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyK') void leave();
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') void release();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());
  listen('mousedown', (e) => {
    if (!pose) return;
    swallow(e);
    if (e.button !== 0) return;
    if (document.pointerLockElement === canvas) return void release();
    dragging = true;
    if (!developing) lock();
  });
  window.addEventListener('mouseup', () => (dragging = false));
  listen('mousemove', (e) => {
    if (!pose) return;
    swallow(e);
    if (!developing && (dragging || document.pointerLockElement === canvas)) pose = turned(pose, e.movementX * 0.0022, e.movementY * 0.0022);
  });
  listen('wheel', (e) => {
    if (!pose) return;
    swallow(e);
    if (!developing && e.deltaY) pose = zoomed(pose, -Math.sign(e.deltaY));
  });
  document.addEventListener('pointerlockchange', () => {
    if (!pose) return;
    if (document.pointerLockElement === canvas) return void (mine = true);
    if (!mine) return;
    mine = false;
    // Escape let go of the mouse; another window in front did not mean to end it
    setTimeout(() => document.hasFocus() && void leave(), 60);
  });

  // ---- controller, and whoever else asks
  o.player.input.onAction('photo', open);
  events.on('photo.open', open);
  events.on('input.action', ({ action }) => {
    if (action === 'menuConfirm') void release();
    else if (action === 'menuBack') void leave();
  });
  events.on('input.menu_sticks', ({ left, right, triggers, dt }) => {
    if (!pose || developing) return;
    pose = zoomed(turned(pose, right.x * 1.8 * dt, right.y * 1.3 * dt), triggers * 8 * dt);
    pose = moved(pose, { forward: -left.y, right: left.x, up: 0 }, dt, o.player.getPosition(), o.standAt);
  });
  // the pause button of the controller, a jump on the map: the game goes on, so the camera goes away
  events.on('game.paused', ({ paused }) => !paused && tidy());

  const held = (...codes: string[]): number => (codes.some((c) => down.has(c)) ? 1 : 0);
  return {
    update(dt) {
      if (!pose) return;
      if (!developing && dt > 0) {
        const go = { forward: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'), right: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), up: held('Space') - held('ShiftLeft', 'ShiftRight') };
        pose = moved(pose, go, dt, o.player.getPosition(), o.standAt);
      }
      camera.position.set(pose.x, pose.y, pose.z);
      camera.rotation.set(pose.pitch, pose.heading, 0, 'YXZ');
      if (camera.fov === pose.fov) return;
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    },
    state: () => ({ open: pose !== null, developing, pose, saved, size }),
  };
}
