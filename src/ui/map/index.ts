// The map screen (M, touchpad or Share): the whole area, north up. The ground with its names
// comes as squares painted beside the game (pictures.ts, docs/dev/map.md); routes and symbols are drawn on
// top of it in every picture. Names of businesses come from src/core/names.ts only.
import type { PadSymbol } from '../../core/controller';
import { explored, uncovered } from '../../core/explored';
import { isOn } from '../../core/switches';
import type { Events } from '../../core/events';
import type { WorldApi } from '../../core/types';
import { h, show } from '../dom';
import type { Prompts } from '../prompts';
import { symbol } from '../symbols';
import { Cover } from './cover';
import type { MapMark } from './data';
import { toGround, toPicture, type Ground, type MapView, type Point } from './geometry';
import { FONT, INK, SHEET, ink, land } from '../look';
import { MAX_ZOOM, START_ZOOM } from './levels';
import { LAND, Painter } from './paint';
import type { ScreenView } from './pictures';
import { createRadar, type Radar } from './radar';
import { MapState, metres, strokeRoute } from './state';
import { COURSE, MANY_KINDS, RACE_KINDS, TOWN_KINDS, drawPlayer, drawStar, drawSymbol, KINDS, spread, sprite, SYMBOLS, type SymbolKind } from './symbols';

export interface MapScreen {
  el: HTMLElement;
  radar: Radar;
  readonly isOpen: boolean;
  /** `jump` = opened to pick a place to jump to: click, Space or cross jump instead of setting the way-point. */
  open(): void;
  close(): void;
  /** Controller: moves the view by screen pixels, zooms around the middle. */
  pan(right: number, down: number): void;
  zoomBy(factor: number): void;
  /** Controller: the next or previous kind of the legend, the next or previous symbol of that kind. */
  kind(step: 1 | -1): void;
  jump(step: 1 | -1): void;
  /** Controller: sets the way-point at the crosshair, or clears it when it lies there. */
  mark(): void;
  /** Controller: closes the map and jumps to the crosshair. */
  jumpHere(): void;
  debugState(): Record<string, unknown>;
}

const JUMP_ZOOM = 2.4;
/** Hatched land shown around the area when zoomed out, metres. */
const BORDER = 130;
/** A click this close to a symbol means the symbol, pixels. */
const SNAP = 15;
/** Businesses of the map data show from here on; before that they would cover the streets. */
const BUSINESS_ZOOM = 1.25;
/** … and the many places of jobs from here on. */
const JOBS_ZOOM = 0.35;
const ALWAYS: SymbolKind[] = ['way', 'goal', 'car', 'race', 'circuit', 'checkpoint', 'speedtrap', 'duel', 'drift', 'garage', 'dealer', 'tuner', 'delivery', 'taxi', 'ambulance', 'fire', 'line', 'flucht', 'air', 'camp', 'amphibian', 'jump', 'trail', 'event', 'history', 'camera', 'shop', 'stop'];
/** Beyond the world. With the cover "not explored" would promise that one can go there. */
const BEYOND = isOn('mapFog') ? { edge: 'hier endet die Karte', click: 'Hier endet die Karte.' } : { edge: 'noch nicht erkundet', click: 'Dieses Gebiet ist noch nicht erkundet.' };

type LegendKind = SymbolKind | 'me';
/** A symbol on the picture: `x, y` pixels, `ground` where it stands in the world. */
type Shown = Omit<MapMark, 'x' | 'z'> & Point & { ground: Ground };

export function createMap(events: Events, world: WorldApi, onClose: () => void, prompts: Prompts): MapScreen {
  const state = new MapState(events, world);
  const radar = createRadar(events, state);

  const canvas = document.createElement('canvas');
  const help = h('div', { class: 'panel', id: 'map-help' });
  const legendRows = h('div', { class: 'rows' });
  const legend = h('div', { class: 'panel', id: 'map-legend' }, h('div', { class: 'title' }, 'Legende'), legendRows);
  const wayText = h('div', { class: 'panel', id: 'map-way' });
  const note = h('div', { class: 'panel', id: 'map-note' });
  const credit = h('div', { id: 'map-credit' }, 'Kartendaten © OpenStreetMap-Mitwirkende, Geobasis NRW');
  const el = h('div', { id: 'map', class: 'screen' }, canvas, legend, wayText, note, help, credit);
  show(el, false);
  show(note, false);
  const g = canvas.getContext('2d')!;

  /** For the hatching beyond the world. */
  let painter: Painter | null = null;
  /** What the last picture showed of the ground. */
  let ground = { level: 0, missing: 0 };
  /** Over what he has not seen yet; null = the whole map is known. */
  let cover: Cover | null = null;
  let drawMs = 0;

  let isOpen = false;
  let cx = 0;
  let cz = 0;
  let zoom = START_ZOOM;
  let frame = 0;
  let noteTimer = 0;
  let last = 0;
  const held = new Set<string>();
  /** The mouse points; keys and controller use the crosshair in the middle. */
  let mouse: Point | null = null;
  let selected: LegendKind = 'me';
  /** The symbol the view last jumped to. */
  let jumpedTo: string | null = null;

  prompts.follow(drawHelp);
  function drawHelp(): void {
    const s = (...names: PadSymbol[]): Node[] => names.map((n) => symbol(n, prompts.settings.labels));
    const item = (...parts: (Node | string)[]): HTMLElement => h('span', {}, ...parts);
    help.replaceChildren(
      ...(prompts.device === 'pad'
        ? [
            item(...s('cross'), 'Wegpunkt setzen / löschen'),
            ...(isOn('mapJump') ? [item(...s('square'), 'hierhin springen')] : []),
            item(...s('LS'), 'verschieben'),
            item(...s('L2', 'R2'), 'Zoom'),
            item(...s('up', 'down'), 'Legende'),
            item(...s('left', 'right'), 'voriges / nächstes'),
            item(...s('circle'), 'schließen'),
          ]
        : [
            item('Klick oder Leertaste: Wegpunkt setzen / löschen'),
            ...(isOn('mapJump') ? [item('J: hierhin springen')] : []),
            item('Ziehen oder W A S D: verschieben'),
            item('Mausrad oder + / −: Zoom'),
            item('Tab: Legende, Q / E: voriges / nächstes'),
            item('M oder Esc: schließen'),
          ]),
    );
    if (prompts.device === 'pad') mouse = null;
    redraw();
  }

  events.on('area.ready', () => {
    const { data } = state;
    painter = new Painter({ ...data!, streets: [], tunnels: [], rails: [], water: [], areas: [], blocks: [] });
    if (isOn('mapFog')) cover = new Cover(data!.bounds, redraw);
  });
  state.onPicture = redraw;

  // ---- while he plays: what the map will show when it is opened here
  /** Metres to go before the squares ahead are looked at again. */
  const STEP = 60;
  let started = false;
  let looked: (Ground & { version: number }) | null = null;
  events.on('game.start', () => {
    started = true;
    looked = null;
  });
  events.on('player.moved', ({ x, z }) => {
    const version = explored()?.version ?? 0;
    if (!started || isOpen || !state.pictures || (looked?.version === version && Math.hypot(looked.x - x, looked.z - z) < STEP)) return;
    looked = { x, z, version };
    state.pictures.ahead({ cx: x, cz: z, zoom: START_ZOOM, width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1 });
    state.pictures.feedAhead();
  });

  // ---------------------------------------------------------------- view
  const width = (): number => canvas.clientWidth;
  const height = (): number => canvas.clientHeight;
  const view = (): MapView => ({ cx, cz, scale: zoom, up: 0, ox: width() / 2, oy: height() / 2 });
  const screen = (): ScreenView => ({ cx, cz, zoom, width: width(), height: height(), dpr: window.devicePixelRatio || 1 });

  function clampView(): void {
    const b = state.data?.bounds ?? world.bounds;
    const fit = Math.min(width() / (b.x1 - b.x0 + 2 * BORDER), height() / (b.z1 - b.z0 + 2 * BORDER));
    zoom = Math.min(MAX_ZOOM, Math.max(fit, zoom));
    // the crosshair can reach every place, but not leave the area
    cx = Math.min(b.x1, Math.max(b.x0, cx));
    cz = Math.min(b.z1, Math.max(b.z0, cz));
  }

  /** Zooming out gives an overview: no more empty land beside the area than needed. */
  function fillView(): void {
    const b = state.data?.bounds ?? world.bounds;
    const middle = (at: number, lo: number, hi: number, half: number): number => (hi - lo < 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, at)));
    cx = middle(cx, b.x0 - BORDER, b.x1 + BORDER, width() / 2 / zoom);
    cz = middle(cz, b.z0 - BORDER, b.z1 + BORDER, height() / 2 / zoom);
  }

  function redraw(): void {
    if (isOpen && !frame) frame = requestAnimationFrame(tick);
  }

  function moved(): void {
    clampView();
    redraw();
  }

  function zoomBy(factor: number, sx = width() / 2, sy = height() / 2): void {
    const at = toGround(view(), sx, sy);
    zoom *= factor;
    clampView();
    cx = at.x - (sx - width() / 2) / zoom;
    cz = at.z - (sy - height() / 2) / zoom;
    if (factor < 1) fillView();
    moved();
  }

  function tick(now: number): void {
    frame = 0;
    if (!isOpen) return;
    if (held.size) {
      const step = (Math.min(50, now - last) * 0.7) / zoom;
      cx += (Number(held.has('right')) - Number(held.has('left'))) * step;
      cz += (Number(held.has('down')) - Number(held.has('up'))) * step;
      jumpedTo = null;
      moved();
    }
    last = now;
    draw();
  }

  // ---------------------------------------------------------------- symbols
  /** All symbols of a kind, the nearest to the player first. */
  function all(kind: LegendKind): (Ground & { id: string })[] {
    const me = state.me;
    if (kind === 'me') return me ? [{ id: 'me', x: me.x, z: me.z }] : [];
    const list = [...state.marks(), ...state.townMarks()].filter((m) => m.kind === kind);
    return me ? list.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)) : list;
  }

  /** The symbols on the picture right now, the most important first. */
  function visible(): Shown[] {
    const v = view();
    const put = (m: MapMark): Shown => ({ id: m.id, kind: m.kind, label: m.label, ...(m.star && { star: true }), ...toPicture(v, m.x, m.z), ground: { x: m.x, z: m.z } });
    const [reachX, reachZ] = [(width() / 2 + 20) / zoom, (height() / 2 + 20) / zoom];
    const inside = (m: MapMark): boolean => Math.abs(m.x - cx) < reachX && Math.abs(m.z - cz) < reachZ;
    const list = spread(state.marks().filter((m) => zoom >= JOBS_ZOOM || !MANY_KINDS.includes(m.kind) || m.kind === selected).filter(inside).map(put), 22);
    const others = state.townMarks().filter((m) => inside(m) && (zoom >= BUSINESS_ZOOM || ALWAYS.includes(m.kind) || m.kind === selected));
    return [...list, ...others.map(put)];
  }

  const pointer = (): Point => mouse ?? { x: width() / 2, y: height() / 2 };
  function symbolAt(p: Point, list = visible()): Shown | null {
    let best: Shown | null = null;
    let d = SNAP;
    for (const m of list) {
      const e = Math.hypot(m.x - p.x, m.y - p.y);
      if (e >= d) continue;
      best = m;
      d = e;
    }
    return best;
  }

  // ---------------------------------------------------------------- way-point
  function say(text: string): void {
    note.textContent = text;
    show(note, true);
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => show(note, false), 2600);
  }

  /** The symbol or the spot there; outside the area, and where the player has not been, it says so and returns null. */
  function placeAt(p: Point): Ground | null {
    const to = symbolAt(p)?.ground ?? toGround(view(), p.x, p.y);
    if ((state.data?.explored ?? []).some((r) => to.x >= r.x0 && to.x <= r.x1 && to.z >= r.z0 && to.z <= r.z1)) {
      if (uncovered(to.x, to.z)) return to;
      say('Hier warst du noch nicht. Fahr hin, dann kennt es die Karte.');
      return null;
    }
    say(BEYOND.click);
    return null;
  }

  function jumpTo(p: Point): void {
    const to = placeAt(p);
    if (!to) return;
    onClose();
    events.emit('map.jump', { x: to.x, z: to.z });
  }

  /** One button: sets the way-point, moves it, or clears it when it lies there already. */
  function markAt(p: Point): void {
    const way = state.waypoint && toPicture(view(), state.waypoint.x, state.waypoint.z);
    if (way && Math.hypot(way.x - p.x, way.y - p.y) < SNAP) return clearWay();
    const to = placeAt(p);
    if (!to) return;
    state.setWaypoint(to);
    changed();
  }

  function clearWay(): void {
    if (!state.waypoint) return;
    state.setWaypoint(null);
    changed();
  }

  function changed(): void {
    const { waypoint, way, me } = state;
    show(wayText, waypoint !== null);
    if (waypoint && me) wayText.textContent = `Wegpunkt: ${metres(way ? way.left() : Math.hypot(waypoint.x - me.x, waypoint.z - me.z))}`;
    drawLegend();
    redraw();
  }

  // ---------------------------------------------------------------- legend
  let shownKinds: LegendKind[] = [];
  function drawLegend(): void {
    const marks = state.marks();
    const count = new Map<LegendKind, number>(state.me ? [['me', 1]] : []);
    for (const list of [marks, state.townMarks()]) for (const m of list) count.set(m.kind, (count.get(m.kind) ?? 0) + 1);
    const racing = RACE_KINDS.some((k) => count.has(k));
    shownKinds = (['me', ...KINDS] as LegendKind[]).filter((k) => count.has(k) && !(racing && k !== 'me' && TOWN_KINDS.includes(k)));
    if (!shownKinds.includes(selected)) selected = 'me';
    const lastRace = shownKinds.filter((k) => (RACE_KINDS as readonly LegendKind[]).includes(k)).pop();
    legendRows.replaceChildren(
      ...shownKinds.flatMap((k) => {
        const n = count.get(k)!;
        const row = h('div', { class: `row${k === selected ? ' on' : ''}` }, legendPicture(k), h('span', { class: 'label' }, k === 'me' ? 'Du' : SYMBOLS[k].title), h('span', { class: 'count' }, n > 1 ? String(n) : ''));
        row.dataset.kind = k;
        row.addEventListener('click', () => {
          select(k);
          jump(1);
        });
        // what the star means, right below the races; nothing to choose
        return k === lastRace && marks.some((m) => m.star) ? [row, h('div', { class: 'row star' }, starPicture(), h('span', { class: 'label' }, 'Besondere Strecke'))] : [row];
      }),
    );
    legendRows.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }

  function select(k: LegendKind): void {
    if (k !== selected) jumpedTo = null;
    selected = k;
    legendRows.querySelectorAll<HTMLElement>('.row').forEach((r) => r.classList.toggle('on', r.dataset.kind === k));
    legendRows.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    redraw();
  }

  function kind(step: 1 | -1): void {
    const n = shownKinds.length;
    if (n) select(shownKinds[(shownKinds.indexOf(selected) + step + n) % n]!);
  }

  function jump(step: 1 | -1): void {
    const list = all(selected);
    if (!list.length) return;
    const i = list.findIndex((m) => m.id === jumpedTo);
    const to = list[i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length]!;
    cx = to.x;
    cz = to.z;
    zoom = Math.max(zoom, JUMP_ZOOM);
    mouse = null; // the crosshair is on it now
    jumpedTo = to.id;
    moved();
  }

  // ---------------------------------------------------------------- drawing
  function draw(): void {
    const from = performance.now();
    drawAll();
    drawMs = performance.now() - from;
  }

  function drawAll(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = width();
    const hgt = height();
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(hgt * dpr);
    }
    const { data } = state;
    if (!data || !painter || !state.pictures) return;
    const v = view();
    const at = (p: Ground): Point => toPicture(v, p.x, p.z);
    const b = data.bounds;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    painter.paintHatch(g, w, hgt, -cx * zoom, -cz * zoom);
    const corner = toPicture(v, b.x0, b.z0);
    g.fillStyle = LAND;
    g.fillRect(corner.x, corner.y, (b.x1 - b.x0) * zoom, (b.z1 - b.z0) * zoom);
    g.setTransform(1, 0, 0, 1, 0, 0);
    ground = state.pictures.draw(g, screen());
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const grid = explored();
    if (cover && grid && !grid.all) g.drawImage(cover.get(grid), corner.x, corner.y, (b.x1 - b.x0) * zoom, (b.z1 - b.z0) * zoom);
    drawBorder(v, w, hgt);

    if (state.course) strokeRoute(g, [{ dashed: false, points: state.course.map(at) }], COURSE, 10);
    for (const r of state.routes()) {
      strokeRoute(g, r.track.pieces().map((c) => ({ dashed: c.dashed, points: c.points.map(at) })), r.color, 6);
    }

    const list = visible();
    for (const m of [...list].reverse()) {
      const size = ALWAYS.includes(m.kind) ? 28 : 22;
      drawSymbol(g, m.kind, m.x, m.y, size, dpr);
      if (m.star) drawStar(g, m.x, m.y, size);
    }
    if (state.me) {
      const p = at(state.me);
      drawPlayer(g, p.x, p.y, -state.me.heading, 27);
    }
    if (!mouse) drawCrosshair(w / 2, hgt / 2);
    const hit = drag ? null : symbolAt(pointer(), list);
    if (hit) drawLabel(hit.label, hit.x, hit.y - 22);
    drawScale(w);
  }

  /** The edge of the area, and on each side of it the words for what lies beyond. */
  function drawBorder(v: MapView, w: number, hgt: number): void {
    const { explored } = state.data!;
    const x0 = Math.min(...explored.map((r) => r.x0));
    const x1 = Math.max(...explored.map((r) => r.x1));
    const z0 = Math.min(...explored.map((r) => r.z0));
    const z1 = Math.max(...explored.map((r) => r.z1));
    const a = toPicture(v, x0, z0);
    const c = toPicture(v, x1, z1);
    g.strokeStyle = land(0.5);
    g.lineWidth = 2;
    g.setLineDash([9, 7]);
    for (const r of explored) {
      const p = toPicture(v, r.x0, r.z0);
      g.strokeRect(p.x, p.y, (r.x1 - r.x0) * zoom, (r.z1 - r.z0) * zoom);
    }
    g.setLineDash([]);
    g.font = `600 17px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = land(0.75);
    const midX = Math.min(w - 110, Math.max(110, (Math.max(0, a.x) + Math.min(w, c.x)) / 2));
    const midY = Math.min(hgt - 60, Math.max(60, (Math.max(0, a.y) + Math.min(hgt, c.y)) / 2));
    if (a.y > 34) g.fillText(BEYOND.edge, midX, Math.max(a.y / 2, a.y - 60));
    if (hgt - c.y > 110) g.fillText(BEYOND.edge, midX, c.y + 26); // above the help line
    if (a.x > 190) g.fillText(BEYOND.edge, Math.max(a.x / 2, a.x - 78), midY);
    if (w - c.x > 190) g.fillText(BEYOND.edge, Math.min((w + c.x) / 2, c.x + 78), midY);
  }

  function drawCrosshair(x: number, y: number): void {
    for (const [color, lw] of [[INK, 5], [SHEET, 2]] as const) {
      g.strokeStyle = color;
      g.lineWidth = lw;
      g.lineCap = 'butt';
      g.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        g.moveTo(x + dx * 9, y + dy * 9);
        g.lineTo(x + dx * 21, y + dy * 21);
      }
      g.stroke();
    }
  }

  function drawLabel(text: string, x: number, y: number): void {
    g.font = `600 16px ${FONT}`;
    const tw = g.measureText(text).width;
    const lx = Math.min(width() - tw / 2 - 14, Math.max(tw / 2 + 14, x));
    g.fillStyle = ink(0.94);
    g.beginPath();
    g.roundRect(lx - tw / 2 - 10, y - 26, tw + 20, 26, 4);
    g.fill();
    g.fillStyle = SHEET;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, lx, y - 12.5);
  }

  function drawScale(w: number): void {
    const m = [20, 50, 100, 200, 500, 1000].find((n) => n * zoom >= 70) ?? 1000;
    const len = m * zoom;
    const x = w - 30 - len;
    g.fillStyle = ink(0.94);
    g.beginPath();
    g.roundRect(x - 12, 18, len + 24, 40, 4);
    g.fill();
    g.strokeStyle = g.fillStyle = SHEET;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, 44);
    g.lineTo(x, 49);
    g.lineTo(x + len, 49);
    g.lineTo(x + len, 44);
    g.stroke();
    g.font = `600 14px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(len > 130 ? `${m} m · Norden oben` : `${m} m`, x + len / 2, 32);
  }

  // ---------------------------------------------------------------- mouse and keys
  let drag: { x: number; y: number; far: boolean } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return clearWay();
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, far: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (prompts.device === 'pad') return; // a bumped table; the pad keeps its crosshair
      mouse = { x: e.offsetX, y: e.offsetY };
      return redraw();
    }
    if (!drag.far && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return; // still a click
    cx -= (e.clientX - drag.x) / zoom;
    cz -= (e.clientY - drag.y) / zoom;
    drag = { x: e.clientX, y: e.clientY, far: true };
    jumpedTo = null;
    moved();
  });
  canvas.addEventListener('pointerup', (e) => {
    const click = drag && !drag.far;
    drag = null;
    if (!click) return;
    mouse = { x: e.offsetX, y: e.offsetY };
    markAt(mouse);
  });
  canvas.addEventListener('pointercancel', () => (drag = null));
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const pixels = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomBy(Math.exp(-Math.max(-120, Math.min(120, pixels)) * 0.0025), e.offsetX, e.offsetY);
    },
    { passive: false },
  );
  window.addEventListener('resize', () => isOpen && moved());

  const PAN: Record<string, string> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  // before everybody else: while the map is open its keys must not reach the game
  window.addEventListener(
    'keydown',
    (e) => {
      if (!isOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopImmediatePropagation();
      const pan = PAN[e.code];
      if (pan) {
        e.preventDefault();
        mouse = null;
        if (!held.size) last = performance.now();
        held.add(pan);
        redraw();
      } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') zoomBy(1.25);
      else if (e.key === '-' || e.code === 'NumpadSubtract') zoomBy(0.8);
      else if (e.code === 'Tab') {
        e.preventDefault();
        kind(e.shiftKey ? -1 : 1);
      } else if (e.code === 'KeyE') jump(1);
      else if (e.code === 'KeyQ') jump(-1);
      else if (e.repeat) return;
      else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        markAt(pointer());
      } else if (e.code === 'KeyJ') {
        if (isOn('mapJump')) jumpTo(pointer()); // a tool, see the switch mapJump
      }
      else if (e.code === 'Backspace' || e.code === 'Delete') clearWay();
      else if (e.code === 'KeyM' || e.code === 'Escape') onClose();
    },
    { capture: true },
  );
  window.addEventListener('keyup', (e) => PAN[e.code] && held.delete(PAN[e.code]!));
  window.addEventListener('blur', () => held.clear());

  return {
    el,
    radar,
    get isOpen() {
      return isOpen;
    },
    open() {
      if (isOpen) return;
      isOpen = true;
      drawHelp();
      show(el, true);
      show(note, false);
      zoom = START_ZOOM;
      mouse = null;
      jumpedTo = null;
      if (state.me) {
        cx = state.me.x;
        cz = state.me.z;
      }
      changed();
      moved();
    },
    close() {
      isOpen = false;
      held.clear();
      drag = null;
      show(el, false);
      state.pictures?.close();
      looked = null;
    },
    pan(right, down) {
      if (!right && !down) return;
      cx += right / zoom;
      cz += down / zoom;
      mouse = null;
      jumpedTo = null;
      moved();
    },
    zoomBy: (factor) => zoomBy(factor),
    kind,
    jump,
    mark: () => {
      mouse = null;
      markAt(pointer());
    },
    jumpHere: () => {
      if (!isOn('mapJump')) return;
      mouse = null;
      jumpTo(pointer());
    },
    debugState: () => ({
      open: isOpen,
      cx,
      cz,
      zoom,
      /** Script milliseconds of the last picture. */
      drawMs,
      /** The zoom step of the ground, how many of its squares in view are not painted yet, and what is kept. */
      ground: { ...ground, ...state.pictures?.debugState() },
      legend: shownKinds,
      selected,
      waypoint: state.waypoint,
      /** The drawn route to the way-point: metres and corner points. */
      way: state.way && { length: state.way.length, left: state.way.left(), points: state.way.points.length },
      routes: state.routes().map((r) => r.id),
      course: state.course?.length ?? 0,
      marks: state.marks().map((m) => ({ id: m.id, kind: m.kind })),
      radar: radar.debugState(),
    }),
  };
}

function starPicture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  drawStar(c.getContext('2d')!, 24 - 48 * 0.36, 24 + 48 * 0.36, 48);
  return c;
}

const legendPictures = new Map<LegendKind, HTMLCanvasElement>();
function legendPicture(k: LegendKind): HTMLCanvasElement {
  const known = legendPictures.get(k);
  if (known) return known;
  const c = document.createElement('canvas');
  const size = 24;
  c.width = c.height = size * 2;
  const g = c.getContext('2d')!;
  if (k === 'me') drawPlayer(g, size, size, 0, 38);
  else g.drawImage(sprite(k, size, 2), 0, 0);
  legendPictures.set(k, c);
  return c;
}
