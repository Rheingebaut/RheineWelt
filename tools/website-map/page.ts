// The map of the game on the website: drag, zoom, symbols that say what they are. Finds <div data-spielkarte> and
// puts itself over the picture inside; without script, data or a new enough browser the picture stays.
// Ground, colours, symbols and names are the game's own (src/ui/map); docs/website-concept/README.md.
import { FACE, FONT, INK, SHEET } from '../../src/ui/look';
import { toGround, toPicture, type MapView, type Point } from '../../src/ui/map/geometry';
import type { Hand } from '../../src/ui/map/hand';
import type { MapData, MapMark } from '../../src/ui/map/data';
import type { Picture } from '../../src/ui/map/drawing';
import { Painter } from '../../src/ui/map/paint';
import { boxOf, Pictures, type ScreenView } from '../../src/ui/map/pictures';
import { drawStar, drawSymbol, spread, SYMBOLS } from '../../src/ui/map/symbols';
import type { Head } from './format';
import { shownFrom, SIZE, withRoom } from './shown';
import type { Order, Painted } from './worker';
import PaintWorker from './worker?worker&inline';

declare const __FACE__: string;
type Data = { head: Head; far: string; body: string };
declare global {
  interface Window {
    KARTE_DATEN?: Data;
    /** For checks: what the last picture showed. */
    karte?: { view(): { cx: number; cz: number; zoom: number }; go(x: number, z: number, zoom: number): void; missing(): number; firstMs: number };
  }
}

/** The data are thinned for this. */
const MAX_ZOOM = 2.4;
/** Pixels from a symbol that still count as on it. */
const NEAR = 16;
/** Pixels a finger or the mouse may move in a click. */
const STILL = 6;

const STYLE = `
.sk{position:relative;overflow:hidden}
.sk>canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:pan-y;opacity:0;transition:opacity .25s;outline-offset:-4px}
.sk.an>canvas{opacity:1}
.sk>canvas:active{cursor:grabbing}
.sk-knoepfe{position:absolute;right:12px;top:12px;display:grid;gap:6px}
.sk-knoepfe button{width:44px;height:44px;border:0;border-radius:12px;background:${INK}e6;color:${SHEET};font:600 22px/1 ${FONT};cursor:pointer}
.sk-knoepfe button:hover{background:${INK}}
.sk-schild{position:absolute;left:0;top:0;pointer-events:none;background:${SHEET};color:${INK};border-radius:8px;padding:5px 10px;font:600 15px/1.25 ${FONT};white-space:nowrap;box-shadow:0 3px 12px #0006}
.sk-hinweis{position:absolute;left:50%;top:14px;transform:translateX(-50%);pointer-events:none;background:${INK}e6;color:${SHEET};border-radius:8px;padding:6px 12px;font:600 15px/1.25 ${FONT};text-align:center;opacity:0;transition:opacity .2s}
.sk-hinweis.an{opacity:1}
.sk-suche{position:absolute;left:12px;top:12px;width:min(300px,calc(100% - 80px))}
.sk-suche input{width:100%;height:44px;box-sizing:border-box;border:0;border-radius:12px;padding:0 14px;background:${SHEET};color:${INK};font:600 16px/1 ${FONT};box-shadow:0 3px 12px #0006}
.sk-suche ul{list-style:none;margin:6px 0 0;padding:4px;background:${SHEET};border-radius:12px;box-shadow:0 3px 12px #0006}
.sk-suche li{padding:9px 10px;border-radius:8px;color:${INK};font:600 15px/1.2 ${FONT};cursor:pointer}
.sk-suche li.an,.sk-suche li:hover{background:${INK};color:${SHEET}}
.sk-nadel{position:absolute;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:#ff4343;border:3px solid ${SHEET};box-shadow:0 2px 8px #0008;pointer-events:none}
.sk-quelle{position:absolute;left:0;bottom:0;background:${INK}cc;color:${SHEET};padding:3px 9px;font:500 11.5px/1.35 ${FONT};border-top-right-radius:8px}
@media (prefers-reduced-motion:reduce){.sk>canvas,.sk-hinweis{transition:none}}`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}

/** `onFail` = nothing more will come from it. */
function makeHand({ head, far, body }: Data, onFail: () => void): Hand {
  const worker = new PaintWorker();
  const open = new Map<number, { done: (p: Picture) => void; fail: (e: Error) => void }>();
  let ticket = 0;
  const broken = (): void => {
    worker.terminate();
    onFail();
  };
  worker.onerror = broken;
  worker.onmessage = ({ data }: MessageEvent<Painted>) => {
    open.get(data.ticket)?.done(data.picture);
    open.delete(data.ticket);
  };
  const buffer = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;
  const first: Order = { far: buffer(far), farTo: head.farTo, body: buffer(body), face: __FACE__ };
  worker.postMessage(first, [first.far, first.body]);
  return {
    addHouses: () => undefined,
    paint: (job) =>
      new Promise((done, fail) => {
        open.set(++ticket, { done, fail });
        worker.postMessage({ job, ticket } satisfies Order);
      }),
  };
}

/** Where the map opens: Schloss Benrath, with about this many metres across the frame. */
const OPENS_AT = { x: 100, z: -930, across: 1500 };

function start(box: HTMLElement, from: Data): void {
  const { head } = from;
  const began = performance.now();
  const canvas = el('canvas', '');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Karte aus dem Spiel. Pfeiltasten verschieben, Plus und Minus zoomen.');
  const g = canvas.getContext('2d')!;
  const plate = el('div', 'sk-schild');
  plate.hidden = true;
  const hint = el('div', 'sk-hinweis');
  const buttons = el('div', 'sk-knoepfe');
  const search = el('form', 'sk-suche');
  const field = el('input', '');
  const hits = el('ul', '');
  const pin = el('div', 'sk-nadel');
  let found: { x: number; z: number } | null = null;
  field.type = 'search';
  field.placeholder = 'Deine Straße suchen';
  field.autocomplete = 'off';
  field.setAttribute('aria-label', 'Straße suchen');
  hits.hidden = pin.hidden = true;
  search.append(field, hits);
  const credit = el('div', 'sk-quelle', 'Kartendaten © OpenStreetMap-Mitwirkende, Geobasis NRW');

  const b = head.bounds;
  const data: MapData = { bounds: b, explored: head.explored, streets: [], tunnels: [], rails: [], water: [], areas: [], blocks: [], later: [], places: [], marks: [] };
  const beyond = new Painter(data);
  const stars = new Set(head.stars);
  const marks: MapMark[] = head.marks.flatMap(({ kind, at }) =>
    Array.from({ length: at.length / 3 }, (_, i) => {
      const [x, z, label] = [at[3 * i]!, at[3 * i + 1]!, head.labels[at[3 * i + 2]!]!];
      return { id: `${kind} ${x} ${z}`, kind, x, z, label, star: stars.has(`${kind} ${x} ${z}`) };
    }),
  );

  // ---------------------------------------------------------------- view
  let [cx, cz, zoom] = [0, 0, 0];
  let least = 0;
  let frame = 0;
  let missing = 1;
  let shown: (Point & { m: MapMark })[] = [];
  const width = (): number => box.clientWidth;
  const height = (): number => box.clientHeight;
  const view = (): MapView => ({ cx, cz, scale: zoom, up: 0, ox: width() / 2, oy: height() / 2 });

  function home(): void {
    const s = head.start;
    zoom = Math.min(width() / (s.x1 - s.x0), height() / (s.z1 - s.z0)) * 0.96;
    [cx, cz] = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2];
    clamp();
  }
  /** The page opens close to one place, so streets, names and symbols show at once; the home button shows the whole city. */
  function near(): void {
    zoom = Math.min(width(), height()) / OPENS_AT.across;
    [cx, cz] = [OPENS_AT.x, OPENS_AT.z];
    clamp();
  }
  /** The middle never leaves the world, and the world never gets smaller than the frame needs. */
  function clamp(): void {
    least = Math.min(width() / (b.x1 - b.x0), height() / (b.z1 - b.z0));
    zoom = Math.min(MAX_ZOOM, Math.max(least, zoom));
    const keep = (at: number, lo: number, hi: number, half: number): number => (hi - lo < 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, at)));
    cx = keep(cx, b.x0, b.x1, width() / 2 / zoom);
    cz = keep(cz, b.z0, b.z1, height() / 2 / zoom);
    redraw();
  }
  function zoomBy(factor: number, at: Point = { x: width() / 2, y: height() / 2 }): void {
    const fixed = toGround(view(), at.x, at.y);
    zoom = Math.min(MAX_ZOOM, Math.max(least, zoom * factor));
    cx = fixed.x - (at.x - width() / 2) / zoom;
    cz = fixed.z - (at.y - height() / 2) / zoom;
    clamp();
  }
  function moveBy(dx: number, dy: number): void {
    cx -= dx / zoom;
    cz -= dy / zoom;
    clamp();
  }

  function fail(): void {
    if (failed) return;
    failed = true;
    for (const e of [canvas, plate, hint, buttons, credit]) e.remove();
    box.classList.remove('sk', 'an');
  }
  let failed = false;
  const pictures = new Pictures(data, makeHand(from, fail), () => ({ addHouses: () => undefined, paint: () => Promise.reject(new Error('no painter')) }), () => null, redraw);

  // ---------------------------------------------------------------- picture
  function redraw(): void {
    if (!frame && !failed) frame = requestAnimationFrame(draw);
  }
  function draw(): void {
    frame = 0;
    const [w, h, dpr] = [width(), height(), window.devicePixelRatio || 1];
    if (!w || !h || failed) return;
    const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
    if (canvas.width !== pw || canvas.height !== ph) Object.assign(canvas, { width: pw, height: ph });
    const v: ScreenView = { cx, cz, zoom, width: w, height: h, dpr };
    g.setTransform(1, 0, 0, 1, 0, 0);
    beyond.paintHatch(g, pw, ph);
    ({ missing } = pictures.draw(g, v));
    if (!missing && !box.classList.contains('an')) {
      box.classList.add('an');
      if (window.karte) window.karte.firstMs = Math.round(performance.now() - began);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const seen = boxOf(v);
    const reach = 20 / zoom;
    const there = marks.filter((m) => zoom >= shownFrom(m) && m.x > seen.x0 - reach && m.x < seen.x1 + reach && m.z > seen.z0 - reach && m.z < seen.z1 + reach).map((m) => ({ m, ...toPicture(view(), m.x, m.z) }));
    // at the closest view none is left out: they step aside as in the game
    shown = zoom > MAX_ZOOM * 0.8 ? spread(there, SIZE) : withRoom(there, SIZE * 0.8);
    for (const s of [...shown].reverse()) {
      drawSymbol(g, s.m.kind, s.x, s.y, SIZE, dpr);
      if (s.m.star) drawStar(g, s.x, s.y, SIZE);
    }
    pin.hidden = !found;
    if (found) pin.style.transform = `translate(${Math.round(w / 2 + (found.x - cx) * zoom)}px, ${Math.round(h / 2 + (found.z - cz) * zoom)}px)`;
    label();
  }

  // ---------------------------------------------------------------- what the symbol says
  let pointer: Point | null = null;
  function label(): void {
    let best: (typeof shown)[number] | null = null;
    let d = NEAR;
    if (pointer) for (const s of shown) {
      const e = Math.hypot(s.x - pointer.x, s.y - pointer.y);
      if (e < d) [best, d] = [s, e];
    }
    plate.hidden = !best;
    canvas.style.cursor = best ? 'pointer' : '';
    if (!best) return;
    const title = SYMBOLS[best.m.kind].title;
    plate.textContent = best.m.label || title;
    const [w, h] = [plate.offsetWidth, plate.offsetHeight];
    const above = best.y - SIZE / 2 - h - 6;
    plate.style.transform = `translate(${Math.round(Math.min(width() - w - 6, Math.max(6, best.x - w / 2)))}px, ${Math.round(above < 6 ? best.y + SIZE / 2 + 6 : above)}px)`;
  }

  let hintTimer = 0;
  // ---------------------------------------------------------------- search
  const plain = (t: string): string => t.toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/str\.?(?=\s|$)/g, 'strasse').replace(/[^a-z0-9]/g, '');
  const keys = head.streets.map(plain);
  let offered: number[] = [];
  let lit = 0;
  function offer(): void {
    // a house number at the end is left out: the map knows streets, not houses
    const asked = plain(field.value.replace(/\s+\d+\s*[a-z]?\s*$/i, ''));
    offered = [];
    if (asked.length >= 2) {
      for (let i = 0; i < keys.length && offered.length < 6; i++) if (keys[i]!.startsWith(asked)) offered.push(i);
      for (let i = 0; i < keys.length && offered.length < 6; i++) if (!offered.includes(i) && keys[i]!.includes(asked)) offered.push(i);
    }
    lit = 0;
    list();
  }
  function list(): void {
    hits.replaceChildren(
      ...offered.map((i, n) => {
        const li = el('li', n === lit ? 'an' : '', head.streets[i]!);
        li.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          go(i);
        });
        return li;
      }),
    );
    hits.hidden = !offered.length;
  }
  function go(i: number): void {
    found = { x: head.streetAt[2 * i]!, z: head.streetAt[2 * i + 1]! };
    field.value = head.streets[i]!;
    offered = [];
    list();
    touched = true;
    [cx, cz] = [found.x, found.z];
    zoom = Math.min(width(), height()) / 450;
    clamp();
    redraw();
  }
  field.addEventListener('input', offer);
  field.addEventListener('blur', () => (hits.hidden = true));
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (offered.length) lit = (lit + (e.key === 'ArrowDown' ? 1 : offered.length - 1)) % offered.length;
    list();
  });
  search.addEventListener('submit', (e) => {
    e.preventDefault();
    if (offered.length) go(offered[lit]!);
    else if (field.value.trim()) say('Diese Straße kennt die Karte noch nicht');
  });

  function say(text: string): void {
    hint.textContent = text;
    hint.classList.add('an');
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => hint.classList.remove('an'), 1400);
  }

  // ---------------------------------------------------------------- mouse and fingers
  const down = new Map<number, Point>();
  let moved = 0;
  /** Where the view was before the finger came. */
  let before = { cx, cz };
  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const span = (): { middle: Point; wide: number } => {
    const [p, q] = [...down.values()] as [Point, Point];
    return { middle: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, wide: Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    if (!down.size) [moved, before] = [0, { cx, cz }];
    down.set(e.pointerId, at(e));
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = at(e);
    const last = down.get(e.pointerId);
    if (!last) {
      if (e.pointerType === 'mouse') pointer = p;
      return label();
    }
    moved += Math.hypot(p.x - last.x, p.y - last.y);
    if (moved > STILL) pointer = null;
    if (down.size === 1) {
      down.set(e.pointerId, p);
      return moveBy(p.x - last.x, p.y - last.y);
    }
    const earlier = span();
    down.set(e.pointerId, p);
    const now = span();
    moveBy(now.middle.x - earlier.middle.x, now.middle.y - earlier.middle.y);
    zoomBy(now.wide / earlier.wide, now.middle);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (down.delete(e.pointerId) && moved <= STILL) {
      pointer = at(e);
      label();
      const to = toGround(view(), pointer.x, pointer.y);
      if (plate.hidden && !head.explored.some((r) => to.x >= r.x0 && to.x < r.x1 && to.z >= r.z0 && to.z < r.z1)) say('Noch nicht erkundet');
    } else label();
  });
  canvas.addEventListener('pointercancel', (e) => {
    // the browser has taken the finger to scroll the page
    down.delete(e.pointerId);
    if (e.pointerType !== 'touch' || down.size) return;
    ({ cx, cz } = before);
    clamp();
    say('Mit zwei Fingern verschieben und zoomen');
  });
  canvas.addEventListener('pointerleave', () => {
    if (down.size) return;
    pointer = null;
    label();
  });
  canvas.addEventListener('dblclick', (e) => zoomBy(2, at(e)));
  // two fingers belong to the map, one finger up and down to the page
  canvas.addEventListener('touchmove', (e) => e.touches.length > 1 && e.cancelable && e.preventDefault(), { passive: false });
  // a pinch on a touchpad comes as a wheel with ctrl; the plain wheel scrolls the page
  canvas.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return say(/Mac/.test(navigator.platform) ? '⌘ und Mausrad: zoomen' : 'Strg und Mausrad: zoomen');
    e.preventDefault();
    zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 20 : e.deltaY)) * 0.008), at(e));
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const step = 80;
    const does: Record<string, () => void> = {
      ArrowLeft: () => moveBy(step, 0), ArrowRight: () => moveBy(-step, 0), ArrowUp: () => moveBy(0, step), ArrowDown: () => moveBy(0, -step),
      '+': () => zoomBy(1.5), '-': () => zoomBy(1 / 1.5),
    };
    if (!does[e.key] || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    does[e.key]!();
  });

  for (const [text, name, does] of [['+', 'Näher heran', () => zoomBy(1.8)], ['−', 'Weiter weg', () => zoomBy(1 / 1.8)], ['⌂', 'Ganze Stadt', home]] as const) {
    const button = el('button', '', text);
    button.type = 'button';
    button.title = name;
    button.setAttribute('aria-label', name);
    button.addEventListener('click', does);
    buttons.append(button);
  }
  box.classList.add('sk');
  box.append(canvas, pin, search, buttons, credit, hint, plate);
  window.karte = {
    view: () => ({ cx, cz, zoom }),
    go: (x, z, to) => {
      [cx, cz, zoom] = [x, z, to];
      clamp();
    },
    missing: () => missing,
    firstMs: 0,
  };
  let touched = false;
  canvas.addEventListener('pointerdown', () => (touched = true));
  buttons.addEventListener('click', () => (touched = true));
  new ResizeObserver(() => (touched ? clamp() : near())).observe(box);
  near();
}

const box = document.querySelector<HTMLElement>('[data-spielkarte]');
const from = window.KARTE_DATEN;
if (box && from && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof DecompressionStream !== 'undefined') {
  document.head.append(Object.assign(document.createElement('style'), { textContent: STYLE }));
  // the page has the same typeface as the squares
  void new FontFace(FACE.replaceAll("'", ''), `url(${__FACE__}) format('woff2')`, { weight: '500 900' }).load().then((f) => document.fonts.add(f), () => undefined);
  try {
    start(box, from);
  } catch (e) {
    console.warn('Karte:', e);
    box.classList.remove('sk', 'an');
    box.querySelectorAll('.sk-suche, .sk-nadel, .sk-knoepfe, .sk-quelle, .sk-hinweis, .sk-schild, canvas').forEach((x) => x.remove());
  }
}
