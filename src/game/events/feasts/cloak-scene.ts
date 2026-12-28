// Sharing the cloak before the palace, as a picture: the camera, the panel with the stroke, the beggar who gets up and comes.
// The rules are in cut.ts. Without the player the rider does it by himself, and nothing of the screen is taken.
import * as THREE from 'three';
import { prompt } from '../../../core/actions';
import type { Events } from '../../../core/events';
import type { Figure } from '../../../people/figure';
import type { PlayerApi } from '../../../core/types';
import type { Cut } from './cut';
import type { Saint } from './saint';
import type { Spot } from './way';

/** Eye and what it looks at, beside the horse: ahead, to the right, over the ground. */
const VIEWS = {
  cut: { eye: [3.5, 1.9, 1.75], look: [0.2, 0.1, 1.72] },
  give: { eye: [3.7, -1.9, 1.75], look: [0.1, -0.55, 1.35] },
} as const;
/** Where the beggar stands when he takes his half: beside the rider's left leg. */
const TAKES = { ahead: 0.45, right: -1.05 };
const WORDS: Record<string, string> = {
  ready: `Wenn das Schwert auf der Naht steht: ${prompt('fire')}`,
  slip: 'Abgerutscht. Der Stoff ist noch ganz, noch mal.',
  cut: 'Mitten durch.',
  comes: 'Eine Hälfte für dich, eine für ihn.',
  give: 'Eine Hälfte für dich, eine für ihn.',
  thanks: 'Der Mantel ist geteilt.',
};

export class CloakScene {
  private off: (() => void)[] = [];
  private view = 0;
  private from: { x: number; z: number; y: number; heading: number } | null = null;
  private shoulders = new THREE.Vector3();

  constructor(readonly cut: Cut, private c: { events: Events; player: PlayerApi }, private saint: Saint, private poor: Figure, private horse: () => Spot & { y: number }, private ground: (x: number, z: number) => number) {
    if (cut.alone) return;
    const { events, player } = c;
    events.emit('screen.dip', {});
    this.title([`${prompt('fire')} – schneiden`]);
    events.emit('hud.quiet', { on: true });
    player.setInputMode('arcade');
    this.off = [
      events.on('input.aim', ({ primary }) => primary && this.press()),
    ];
    this.look(0);
  }

  private title(keys: string[]): void {
    this.c.events.emit('arcade.start', { id: 'mantel', name: 'Mantel teilen', rule: 'Ein sauberer Schnitt durch den Stoff, genau auf der Naht.', keys, world: true });
  }

  press(): void {
    const did = this.cut.press();
    if (did === 'hit') this.title([]); // nothing left to press
    if (did) this.c.events.emit('sound.play', { name: did === 'hit' ? 'cloth' : 'ui_back', gain: did === 'hit' ? 0.8 : 0.5 });
  }

  private spot(ahead: number, right: number, up: number): THREE.Vector3 {
    const h = this.horse();
    const [sin, cos] = [Math.sin(h.heading), Math.cos(h.heading)];
    return new THREE.Vector3(h.x - sin * ahead + cos * right, h.y + up, h.z - cos * ahead - sin * right);
  }

  private look(dt: number): void {
    const over = this.cut.shared ? 1 : 0;
    this.view += Math.max(-dt / 1.4, Math.min(dt / 1.4, over - this.view));
    const e = this.view * this.view * (3 - 2 * this.view);
    const at = (k: 'eye' | 'look'): THREE.Vector3 => {
      const [a, b] = [VIEWS.cut[k], VIEWS.give[k]];
      return this.spot(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e);
    };
    const eye = at('eye');
    const d = at('look').sub(eye);
    this.c.player.setCamera({ x: eye.x, y: eye.y, z: eye.z, heading: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), fov: 50 });
  }

  /** False when it is over. */
  update(dt: number): boolean {
    const { cut, poor } = this;
    if (cut.phase === 'done') return false;
    const fresh = cut.step(dt);
    if (fresh && cut.phase === 'comes') poor.play('walk', { fade: 0.5 });
    if (fresh && cut.phase === 'give') poor.play('idle', { fade: 0.3 });
    if (cut.shared) this.beggar();
    if (!cut.alone) {
      this.look(dt);
      this.panel();
    }
    if ((cut.phase as string) !== 'done') return true;
    this.stop();
    return false;
  }

  /** He gets up, comes, and has the half round his shoulders. */
  private beggar(): void {
    const { cut, poor } = this;
    const at = poor.root.position;
    this.from ??= { x: at.x, y: at.y, z: at.z, heading: poor.root.rotation.y };
    const to = this.spot(TAKES.ahead, TAKES.right, 0);
    const h = this.horse();
    const k = cut.phase === 'comes' ? cut.share : 1;
    at.set(this.from.x + (to.x - this.from.x) * k, 0, this.from.z + (to.z - this.from.z) * k);
    at.y = this.ground(at.x, at.z);
    const way = Math.atan2(-(to.x - this.from.x), -(to.z - this.from.z));
    // there he turns to the front, beside the horse
    const turned = cut.phase === 'comes' ? 0 : cut.phase === 'give' ? cut.share : 1;
    poor.root.rotation.y = way + Math.atan2(Math.sin(h.heading - way), Math.cos(h.heading - way)) * turned;
    this.shoulders.set(at.x, at.y + 1.47, at.z);
    if (cut.phase === 'comes') {
      // it slides off one shoulder and hangs from his hand
      const hand = this.spot(-0.15, -0.5, 1.72);
      this.saint.handOver(Math.min(1, cut.share * 1.3) * 0.999, hand, h.heading);
      this.held = hand;
    } else this.saint.handOver(cut.phase === 'give' ? cut.share : 1, this.shoulders, poor.root.rotation.y, this.held ?? undefined);
  }
  private held: THREE.Vector3 | null = null;

  private panel(): void {
    const { cut } = this;
    this.c.events.emit('arcade.state', {
      countdown: null, score: 0, left: 0, total: 0, crosshair: false, cover: 0,
      bars: cut.phase === 'ready' ? [{ id: 'seam', label: 'Schwert', value: cut.mark, text: cut.good ? 'JETZT' : cut.mark < 0.5 ? 'davor' : 'dahinter' }] : [],
      note: WORDS[cut.phase] ?? '',
    });
  }

  /** The screen is given back; safe to call twice. */
  stop(): void {
    if (!this.off.length) return;
    for (const f of this.off) f();
    this.off = [];
    const { events, player } = this.c;
    events.emit('screen.dip', {});
    player.setCamera(null);
    player.setInputMode('normal');
    events.emit('hud.quiet', { on: false });
    events.emit('arcade.close', {});
  }
}
