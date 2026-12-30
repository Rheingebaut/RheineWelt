// Quay ladders (switch `ladders`, docs/dev/ladders.md): draws them, says what E does near one, and while somebody
// climbs it is the player's `Mover` in place of his legs.
import type * as THREE from 'three';
import { prompt } from '../core/actions';
import type { Events } from '../core/events';
import type { Mover, Player } from '../player/player';
import { LADDERS } from './content';
import { LadderModels } from './model';
import { ClimbPose } from './pose';
import { Climb, CLIMB, pointAt, reachOf, type Ladder, type Surface } from './rules';

const HINT = 'Leitern führen hinauf zur Promenade.';
/** A swimmer this close to a ladder is told of them, once. */
const TOLD_AT = 45;

export interface LadderContext {
  scene: THREE.Scene;
  events: Events;
  player: Player;
  /** The ground as the walker has it: in the river the water's surface. */
  groundAt: (x: number, z: number) => number | null;
}

export class Ladders implements Mover {
  private models = new LadderModels(LADDERS);
  private hands = new ClimbPose();
  private climb: Climb | null = null;
  private told = false;
  private helped = false;
  private heading = 0;
  private turn = 0;
  private held = { jump: true, decline: true };
  private last = { x: 0, y: 0, z: 0 };

  constructor(private c: LadderContext) {
    c.scene.add(this.models.group);
  }

  private readonly surface: Surface = (x, z) => {
    const y = this.c.groundAt(x, z);
    if (y === null) return null;
    return { y, wet: (this.c.player.wet.swimmer?.depthFor(x, y, z) ?? 0) > 0.3 };
  };

  /** The ladder in reach of the walker, and which way it goes. */
  private inReach(): { ladder: Ladder; way: 'up' | 'down' } | null {
    const { player } = this.c;
    const walker = player.walker;
    if (player.mode !== 'foot' || player.mover || player.sitting || !walker) return null;
    for (const ladder of LADDERS) {
      if (Math.abs(ladder.stand.x - walker.curr.x) > 40 || Math.abs(ladder.stand.z - walker.curr.z) > 40) continue;
      const way = reachOf(ladder, walker.curr, this.surface);
      if (way) return { ladder, way };
    }
    return null;
  }

  /** What E does here (Game.moreActions). */
  action(key: string): { hint: string; run: () => void } | null {
    const at = this.inReach();
    return at && { hint: `${key} – Leiter ${at.way === 'up' ? 'hochklettern' : 'hinunter'}`, run: () => this.take(at.ladder, at.way) };
  }

  private take(ladder: Ladder, way: 'up' | 'down'): void {
    const { player, events } = this.c;
    const walker = player.walker;
    if (!walker) return;
    this.climb = new Climb(ladder, walker.curr, way, this.surface);
    this.heading = Math.atan2(ladder.out.x, ladder.out.z); // towards the wall
    this.turn = 0;
    this.last = { ...walker.curr };
    this.held = { jump: true, decline: true };
    player.wet.swimmer?.reset();
    player.mover = this;
    if (!this.helped) {
      this.helped = true;
      events.emit('toast', { text: `{move} klettern · ${prompt('jump')} loslassen`, seconds: 4 });
    }
  }

  fixedUpdate(still: boolean, dt: number): void {
    const { player } = this.c;
    const [walker, climb] = [player.walker, this.climb];
    if (!walker || !climb) return this.stop();
    // somebody has put him elsewhere
    if (Math.hypot(walker.curr.x - this.last.x, walker.curr.y - this.last.y, walker.curr.z - this.last.z) > 0.3) return this.stop();
    const forward = still ? 0 : player.input.controls().forward;
    const down = { jump: !still && player.input.controls().jump, decline: !still && player.input.actionDown('decline') };
    const letGo = (down.jump && !this.held.jump) || (down.decline && !this.held.decline);
    this.held = down;
    const { feet, done } = climb.step({ dir: Math.abs(forward) > 0.3 ? Math.sign(forward) : 0, letGo }, dt);
    walker.carry(feet);
    walker.heading = this.heading;
    this.last = feet;
    if (done) this.end(done);
  }

  private end(how: 'top' | 'bottom' | 'drop'): void {
    const { player } = this.c;
    const walker = player.walker!;
    const { ladder } = this.climb!;
    this.climb = null;
    player.mover = null;
    if (how === 'top') {
      walker.place(ladder.stand.x, ladder.stand.z, this.heading, ladder.stand.y);
      walker.safe = { x: ladder.stand.x, z: ladder.stand.z, y: ladder.stand.y };
      return;
    }
    // clear of the ladder; from there he falls, or is in the water at once
    const p = { x: walker.curr.x + ladder.out.x * 0.3, y: walker.curr.y, z: walker.curr.z + ladder.out.z * 0.3 };
    const under = this.surface(p.x, p.z);
    if (under && p.y - under.y < 0.3) walker.place(p.x, p.z, this.heading);
    else walker.carry(p);
  }

  render(_figure: THREE.Group, dt: number): void {
    // the camera swings round behind him, out over the water
    if (this.turn < 0.6) {
      this.turn += dt;
      const cam = this.c.player.cam;
      cam.yaw += Math.atan2(Math.sin(this.heading - cam.yaw), Math.cos(this.heading - cam.yaw)) * Math.min(1, dt * 6);
    }
  }

  pose(person: THREE.Object3D): void {
    const climb = this.climb;
    if (!climb || climb.phase === 'mount' && climb.t < 0.5) return;
    // the last of the step over the edge he stands on his own feet
    if ((climb.phase === 'over' || climb.phase === 'under') && climb.t > 0.6) return;
    const { dir } = pointAt(climb.ladder, climb.s);
    const lean = climb.phase === 'over' || climb.phase === 'under' ? 0 : Math.acos(Math.min(1, dir.y));
    this.hands.lay(person, this.c.player.walker!.curr, this.heading, lean, climb.climbed + (climb.phase === 'climb' || climb.phase === 'mount' ? 0 : climb.t * CLIMB.overSeconds));
  }

  speed(): number {
    return 0;
  }

  pace(): number {
    return 0;
  }

  /** The R key: let go. */
  land(): void {
    if (this.climb) this.end('drop');
  }

  stop(): void {
    this.climb = null;
    if (this.c.player.mover === this) this.c.player.mover = null;
  }

  saveSpot(): { x: number; z: number } {
    const s = this.climb?.ladder.stand;
    return s ? { x: s.x, z: s.z } : this.landingSpot();
  }

  landingSpot(): { x: number; y: number; z: number } {
    return this.c.player.walker!.curr;
  }

  /** Once per picture. */
  update(): void {
    const { player, events } = this.c;
    const at = player.getPosition();
    this.models.near(at.x, at.z);
    if (!this.told && player.wet.swims && LADDERS.some((l) => Math.hypot(l.stand.x - at.x, l.stand.z - at.z) < TOLD_AT)) {
      this.told = true;
      events.emit('toast', { text: HINT, seconds: 6 });
    }
  }

  /** For the debug hook: all ladders, the one in reach, and the climb. */
  state(): { ladders: { id: string; foot: number[]; top: number[]; stand: number[]; out: number[] }[]; reach: string | null; climbing: { id: string; phase: string; s: number } | null; drawn: number } {
    const at = this.inReach();
    const c = this.climb;
    return {
      ladders: LADDERS.map((l) => ({ id: l.id, foot: [l.path[0]!.x, l.path[0]!.y, l.path[0]!.z], top: ((t) => [t.x, t.y, t.z])(l.path[l.path.length - 1]!), stand: [l.stand.x, l.stand.y, l.stand.z], out: [l.out.x, l.out.z] })),
      reach: at && `${at.ladder.id} ${at.way}`,
      climbing: c && { id: c.ladder.id, phase: c.phase, s: c.s },
      drawn: this.models.drawn,
    };
  }
}
