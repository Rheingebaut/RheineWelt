// History boards (switch `historyBoards`, docs/dev/history.md): slabs at places where something happened. On foot, the
// action key opens a card to read; the phone keeps what was read; a found board is on the map. Nothing here hurries anybody.
import { streetOf } from '../../world/lids';
import * as THREE from 'three';
import type { Events, GameEvents } from '../../core/events';
import { compassToHeading } from '../../core/coords';
import type { SaveService } from '../../core/save';
import { isOn } from '../../core/switches';
import type { WorldApi } from '../../core/types';
import type { Player } from '../../player/player';
import { loadFace } from '../../ui/look';
import { LAYER_DETAIL } from '../../world/look';
import { warmUp } from '../../world/night/dark';
import type { Action } from '../events';
import type { MenuItem, MenuSpec } from '../menu';
import { AWARDS, BOARDS, pictureUrl, QUIET } from './boards';
import { CARD_CSS, CARD_ID, cardOf, hang } from './card';
import { FOUND, nearest, noteRead, REACH, readRecord, tally, titleOf, type Board, type HistoryRecord } from './rules';
import { SLAB, steles, type Steles } from './stele';

export interface HistoryContext {
  scene: THREE.Scene;
  events: Events;
  world: WorldApi;
  player: Player;
  save: SaveService;
  openList(spec: MenuSpec): boolean;
  closeList(): void;
  /** Gives money and saves. */
  earn(cents: number, label: string): void;
  tellMarks(): void;
}

/** Metres at which a board comes and goes. */
const COMES = 160;
const GOES = 190;

/** The boards that stand; those that wait for their part of the town are left out everywhere. */
const STANDING = BOARDS.filter((b) => !b.waits);

export class History {
  private record: HistoryRecord = readRecord(null);
  private meshes = new Map<string, THREE.Mesh>();
  private steles: Steles;
  private search = 0;
  /** The board whose card was opened last. */
  private reading: Board | null = null;
  /** Stage of the chase: nobody reads with the police behind him. */
  private chased = 0;

  constructor(private c: HistoryContext) {
    const style = document.createElement('style');
    style.textContent = CARD_CSS;
    document.head.append(style);
    this.steles = steles(STANDING);
    void loadFace().then(() => this.steles.repaint());
    // drawn once while the game loads, so that the first board stops no picture
    c.scene.add(warmUp(new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01).setAttribute('color', new THREE.BufferAttribute(new Float32Array(12), 3)), this.steles.material)));
    // the menu draws its note anew at every step: the picture goes back in after it
    c.events.on('menu.show', ({ id }) => {
      const picture = id === CARD_ID ? this.reading?.picture : undefined;
      const src = picture && pictureUrl(picture.file);
      if (picture && src) queueMicrotask(() => hang(picture, src));
    });
    c.events.on('pursuit.changed', ({ stage }) => void (this.chased = stage));
    c.events.on('game.start', () => {
      this.record = readRecord(c.save.get('history'));
      this.chased = 0;
      c.tellMarks();
    });
  }

  /** Once per picture. */
  update(dt: number): void {
    if ((this.search -= dt) > 0) return;
    this.search = 0.4;
    const me = this.c.player.getPosition();
    STANDING.forEach((b, i) => {
      const d = Math.hypot(b.x - me.x, b.z - me.z);
      const mesh = this.meshes.get(b.id);
      if (mesh) mesh.visible = d < (mesh.visible ? GOES : COMES);
      else if (d < COMES && (this.c.world.isSolid?.(b.x, b.z) ?? true)) this.raise(b, i);
      if (d < FOUND && this.meshes.has(b.id) && !this.record.found.includes(b.id)) {
        this.record.found.push(b.id);
        this.keep();
        this.c.tellMarks();
      }
    });
  }

  private raise(b: Board, i: number): void {
    const y = streetOf(this.c.world)(b.x, b.z) ?? 0;
    const mesh = new THREE.Mesh(this.steles.geometry(i), this.steles.material);
    mesh.name = `history ${b.id}`;
    mesh.position.set(b.x, y, b.z);
    mesh.rotation.y = compassToHeading(b.to);
    mesh.userData.shadow = 'both';
    mesh.layers.set(LAYER_DETAIL);
    this.c.scene.add(mesh);
    this.meshes.set(b.id, mesh);
    this.c.player.addObstacles(`history ${b.id}`, [{ x: b.x, z: b.z, y0: y, y1: y + SLAB.high, hx: SLAB.half, hz: SLAB.deep, rotation: mesh.rotation.y }]);
  }

  /** What the action key does here; on foot only. */
  action(key: string): Action | null {
    const { player } = this.c;
    if (player.mode !== 'foot' || this.chased > 0) return null;
    const me = player.getPosition();
    const b = nearest(STANDING, me.x, me.z, REACH);
    return b && this.meshes.has(b.id) ? { hint: `${key} – Tafel lesen`, run: () => this.read(b, this.c.openList) } : null;
  }

  private read(b: Board, open: (spec: MenuSpec) => unknown, after?: () => void): void {
    this.reading = b;
    open(cardOf(b, () => (after ? after() : this.c.closeList()), () => this.done(b)));
  }

  private done(b: Board): void {
    if (this.record.read.includes(b.id)) return;
    const won = noteRead(STANDING, AWARDS, this.record, b.id);
    this.keep();
    for (const a of won) {
      this.c.events.emit('toast', { text: `Geschichtstafeln: Du bist jetzt „${a.title}“.`, seconds: 5 });
      this.c.earn(a.cents, a.title);
    }
  }

  private keep(): void {
    this.c.save.set('history', { ...this.record });
  }

  marks(): GameEvents['map.marks']['marks'] {
    return STANDING.filter((b) => this.record.found.includes(b.id)).map((b) => ({ id: `tafel-${b.id}`, kind: 'history', name: b.title, x: b.x, z: b.z }));
  }

  /** Row in the phone; `list` shows a list in its case. */
  phoneRow(list: (spec: MenuSpec) => void): MenuItem {
    const { read, of } = tally(STANDING, this.record);
    return { id: 'phone-history', label: 'Geschichtstafeln', detail: `${read} von ${of} gelesen`, enabled: true, run: () => this.all(list) };
  }

  private all(list: (spec: MenuSpec) => void): void {
    const boards = STANDING.filter((b) => this.record.read.includes(b.id));
    const [open, quiet] = [tally(STANDING, this.record), tally(STANDING, this.record, true)];
    const title = titleOf(AWARDS, this.record);
    const note = [`${open.read} von ${open.of} gelesen.`, ...(title ? [`Titel: ${title}.`] : []), ...(quiet.read >= QUIET.at ? [QUIET.line] : []), ...(boards.length ? [] : ['Tafeln stehen in der ganzen Stadt. Geh zu Fuß hin.'])].join(' ');
    list({
      id: 'phone-history',
      title: 'Tafeln',
      note,
      verb: 'lesen',
      back: 'weglegen',
      rows: () => boards.map((b) => ({ id: `tafel-${b.id}`, label: b.title, detail: b.when, enabled: true, run: () => this.read(b, list, () => this.all(list)) })),
    });
  }

  debugState(): Record<string, unknown> {
    return { boards: STANDING.map((b) => ({ id: b.id, x: b.x, z: b.z, to: b.to, y: this.meshes.get(b.id)?.position.y ?? null, stands: this.meshes.has(b.id) })), record: structuredClone(this.record), chased: this.chased };
  }
}

export function createHistory(c: HistoryContext): History | null {
  return isOn('historyBoards') ? new History(c) : null;
}
