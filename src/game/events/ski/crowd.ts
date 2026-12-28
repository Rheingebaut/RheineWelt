// Who watches the ski race: the shared crowd of the events (../shared/crowd) in winter clothes sewn here. Whoever stands near the
// player's skier cheers.
import * as THREE from 'three';
import type { FigureLibrary } from '../../../people/library';
import { warmUp } from '../../../world/night/dark';
import { costume, type Costume } from '../shared/crowd/costumes';
import { Crowds, KINDS, type Lot, type Reveller } from '../shared/crowd';
import { Sewing, ball, box, lathe } from '../shared/crowd/wear';
import { MOVES } from './moves';
import type { Fan } from './plan';

type Pairs = Costume['top'];
/** Jacket or coat, and the wool of cap and scarf. */
const COATS: Pairs = [['#23262c', '#b3221f'], ['#3a2f28', '#d8cfbc'], ['#55402c', '#2c4a78'], ['#2b3444', '#c98a2b'], ['#34465c', '#e7e2d6'], ['#6d2024', '#1f2a3c'], ['#33422f', '#b3221f'], ['#7b7a76', '#39603c'], ['#a08a68', '#6d2024'], ['#27414a', '#e7e2d6']];
const PARKAS: Pairs = [['#9c1f24', '#f2f2ee'], ['#1f4c86', '#e5a417'], ['#c9b28a', '#7d2a6b'], ['#15633f', '#f2f2ee'], ['#d8782a', '#1f2a3c'], ['#5a6b86', '#c4171f'], ['#e2ded2', '#2c4a78']];
const COACHES: Pairs = [['#c4171f', '#f2f2ee'], ['#1c4f96', '#e5a417'], ['#15633f', '#f2f2ee'], ['#20242c', '#9fd0e0']];
const LEGS: Pairs = [['#23252b', '#000000'], ['#2c3850', '#000000'], ['#3b332c', '#000000'], ['#4a4d52', '#000000']];

/** Knitted: ribs of light and dark from the brim to the crown, and a little uneven, so that it does not look like a helmet. */
function knit(points: readonly (readonly [number, number])[], n: number, light = 1): THREE.BufferGeometry {
  const g = lathe(points, n);
  const p = g.getAttribute('position');
  const shade = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const column = Math.floor(i / points.length) % n; // the last column lies on the first
    const t = (column / n) * 2 * Math.PI;
    const k = 1 + (column % 2 ? 0.026 : -0.026) + 0.018 * Math.sin(t * 3 + y * 30);
    p.setXYZ(i, x * k, y + 0.004 * Math.sin(t * 2 + 1), z * k);
    shade[i] = light * (column % 2 ? 1 : 0.45);
  }
  g.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  g.computeVertexNormals();
  return g;
}
/** Where a cap sits, and how much wider than the head it is: thick hair stays under it (up to 10 mm beyond the narrow cap, measured). */
const CAP = [[0, -0.014, -0.012], [0.28, 0, 0], [1.08, 1.03, 1.36]] as const;
const WEAR = {
  // a knitted cap that follows the head, its brim turned up
  skiCap: () => new Sewing('head')
    .add(knit([[0.103, 0.112], [0.107, 0.15], [0.105, 0.19], [0.096, 0.226], [0.077, 0.256], [0.05, 0.275], [0.02, 0.284], [0, 0.285]], 26), 'B', ...CAP)
    .add(knit([[0.1, 0.102], [0.109, 0.103], [0.114, 0.113], [0.113, 0.146], [0.108, 0.157]], 34, 0.72), 'B', ...CAP),
  skiBobble: () => new Sewing('head').add(ball(0.032, 8), '#f4f0e8', [0, 0.279, 0.078]),
  // a light stripe knitted into the cap
  skiRing: () => new Sewing('head').add(knit([[0.1085, 0.186], [0.104, 0.206], [0.098, 0.223]], 26), '#efe9dc', ...CAP),
  skiMug: () => new Sewing('right').add(new THREE.CylinderGeometry(0.04, 0.033, 0.095, 12), '#8f1d22', [0, 0.02, 0]).add(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 12), '#3a0f14', [0, 0.066, 0]),
  skiBell: () => new Sewing('right').add(new THREE.CylinderGeometry(0.022, 0.048, 0.085, 12), '#b98a2e', [0, -0.05, 0]).add(box(0.05, 0.03, 0.012), '#4a3325', [0, 0.005, 0]),
  skiScarf: () => new Sewing('chest')
    .add(new THREE.TorusGeometry(0.08, 0.029, 6, 14), 'B', [0, 0.19, -0.008], [Math.PI / 2 - 0.25, 0, 0], [1, 1.1, 1.3])
    .add(box(0.075, 0.2, 0.02), 'B', [0.035, 0.07, -0.128], [0.1, 0, 0.06]),
  // the lower half of a long coat, open in front
  skiCoat: () => new Sewing('hip').add(new THREE.CylinderGeometry(0.182, 0.25, 0.7, 14, 2, true, Math.PI + 0.1, 2 * Math.PI - 0.2), 'A', [0, -0.19, 0.012], [0, 0, 0], [1, 1, 0.8]),
  // bands that shine back, round a steward's jacket
  skiStripes: () => [-0.06, 0.1].reduce((o, y) => o.add(new THREE.CylinderGeometry(0.2, 0.2, 0.045, 14, 1, true), '#dfe3e6', [0, y, 0], [0, 0, 0], [1, 1, 0.78]), new Sewing('chest')),
  skiVest: () => new Sewing('chest').add(box(0.15, 0.1, 0.03), '#e5a417', [0.07, -0.02, 0.15]).add(box(0.12, 0.09, 0.04), '#23262c', [-0.1, -0.08, -0.15]),
  // a camera with a long lens before the face
  skiCamera: () => new Sewing('head').add(box(0.15, 0.1, 0.07), '#17191d', [0, 0.1, -0.17]).add(new THREE.CylinderGeometry(0.036, 0.045, 0.3, 10), '#d8d8d2', [0, 0.09, -0.34], [Math.PI / 2, 0, 0]).add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10), '#17191d', [0, 0.09, -0.5], [Math.PI / 2, 0, 0]),
  skiMike: () => new Sewing('head').add(new THREE.CylinderGeometry(0.014, 0.011, 0.16, 7), '#17191d', [0, -0.03, -0.15], [0.5, 0, 0]).add(ball(0.024, 8), '#4a4d52', [0, 0.045, -0.125]),
  // a white cloth with orange ends, nobody's flag, held out with both hands
  skiCloth: () => [-1, 0, 1].reduce((o, k) => o.add(box(0.62, 0.115, 0.008), '#f4f3ee', [0, -0.02 + k * 0.115, -0.3]), new Sewing('chest'))
    .add(box(0.05, 0.35, 0.01), '#e08a1e', [-0.29, -0.02, -0.3]).add(box(0.05, 0.35, 0.01), '#e08a1e', [0.29, -0.02, -0.3]),
};
const COSTUMES: Record<string, Costume> = {
  skiParka: costume(PARKAS, 'plain', LEGS, 'plain', ['skiCap', 'skiScarf', 'skiBobble'], { perhaps: ['skiRing'] }),
  skiCoated: costume(COATS, 'plain', LEGS, 'plain', ['skiCoat', 'skiScarf'], { perhaps: ['skiCap'] }),
  skiDrinker: costume(COATS, 'plain', LEGS, 'plain', ['skiCap', 'skiMug'], { perhaps: ['skiScarf', 'skiBobble'] }),
  skiRinger: costume(PARKAS, 'plain', LEGS, 'plain', ['skiCap', 'skiBell'], { perhaps: ['skiRing', 'skiScarf'] }),
  skiJacket: costume(COATS, 'plain', LEGS, 'plain', ['skiCap'], { perhaps: ['skiScarf', 'skiRing', 'skiBobble'] }),
  skiCoach: costume(COACHES, 'plain', [['#23252b', '#000000']], 'plain', ['skiCap'], { perhaps: ['skiScarf'] }),
  skiBare: costume(COATS, 'plain', LEGS, 'plain', ['skiCoat', 'skiScarf']),
  skiClothBare: costume(PARKAS, 'plain', LEGS, 'plain', ['skiCloth', 'skiScarf']),
  skiSteward: costume([['#e8e13a', '#c9ccd0']], 'plain', LEGS, 'plain', ['skiCap', 'skiStripes']),
  skiPhoto: costume([['#3a4048', '#23262c'], ['#4a4a3c', '#6d2024']], 'plain', LEGS, 'plain', ['skiCap', 'skiCamera', 'skiVest']),
  skiSpeaker: costume([['#1c4f96', '#e5a417']], 'plain', LEGS, 'plain', ['skiCap', 'skiMike']),
  skiWaver: costume(PARKAS, 'plain', LEGS, 'plain', ['skiCap', 'skiCloth'], { perhaps: ['skiScarf', 'skiBobble'] }),
};

const WORK: Record<NonNullable<Fan['role']>, { costume: string; moves: readonly string[] }> = {
  coach: { costume: 'skiCoach', moves: ['shout', 'clap', 'skiFolded', 'idle', 'skiPockets'] },
  steward: { costume: 'skiSteward', moves: ['idle', 'guard', 'skiFolded'] },
  photo: { costume: 'skiPhoto', moves: ['shout'] }, // both hands at the camera
  speaker: { costume: 'skiSpeaker', moves: ['shout'] },
};
/** What the others do while nobody passes, with shares that add up to 1. */
const CALM = [['guard', 0.2], ['skiPockets', 0.27], ['skiFolded', 0.19], ['idle', 0.1], ['clap', 0.1], ['skiCheer', 0.07], ['shout', 0.07]] as const;
/** What they do when somebody passes; an empty place = he goes on as before. */
const LOUDLY = ['skiCheer', 'clap', '', 'skiCheer', 'shout', 'clap', ''] as const;
function calmly(share: number): string {
  let left = share;
  return (CALM.find(([, k]) => (left -= k) < 0) ?? CALM[0])[0];
}
/** Metres from the player's skier within which all cheer, and seconds between two looks. */
const LOUD = 13;
/** Whoever has something in his hands goes on holding it. */
const HELD: ReadonlySet<string> = new Set(['skiCloth', 'skiMug', 'skiBell']);
const LOOKS = 0.4;
/** Not here: his plaited hair looks like a helmet between the caps. */
const GUESTS = KINDS.filter((k) => k !== 'teen_mo');
/** Their hair is wider than any cap. */
const BIG: ReadonlySet<string> = new Set(['woman_leather', 'woman_dress', 'man_sweater']);
const FITS = GUESTS.filter((k) => !BIG.has(k));

export class SkiCrowd {
  private crowds: Crowds | null = null;
  private lot: Lot | null = null;
  private calm: string[] = [];
  private loud = new Uint8Array(0);
  /** Who does his work whoever comes by. */
  private still: boolean[] = [];
  private wait = 0;
  /** Drawn once while the game loads, so that no shader is built later. */
  private warm: Lot | null = null;

  constructor(figures: FigureLibrary, private scene: THREE.Scene) {
    Crowds.make(figures, { kinds: GUESTS, wear: WEAR, costumes: COSTUMES, moves: MOVES, only: ['idle', 'clap', 'shout', 'guard'] }).then((c) => {
      this.crowds = c;
      this.warm = c.lot('ski crowd, first', [{ x: 0, y: -900, z: 0, heading: 0, kind: GUESTS[0]!, costume: 'skiParka', move: 'idle', chance: 0.5 }]);
      for (const m of [...this.warm.root.children]) warmUp(m);
      scene.add(this.warm.root);
    }).catch((e) => console.warn('no crowd for the ski race', e));
  }

  /** Puts them there as soon as the crowd is ready; true = they stand. */
  stand(fans: readonly Fan[], ground: (x: number, z: number) => number | null, else_: number): boolean {
    if (this.lot) return true;
    if (!this.crowds) return false;
    this.warm?.drop();
    this.warm = null;
    const list = fans.map((f): Reveller => {
      const part = (k: number): number => (f.seed * k) % 1;
      const waves = part(17) < 0.14;
      const work = f.role && WORK[f.role];
      if (work) return { x: f.x, y: (ground(f.x, f.z) ?? else_) + f.up, z: f.z, heading: f.heading, chance: f.seed, kind: FITS[Math.floor(part(97) * FITS.length)]!, costume: work.costume, move: work.moves[Math.floor(part(53) * work.moves.length)]!, size: 1, pace: 0.9 + part(43) * 0.2 };
      const kind = GUESTS[Math.floor(part(97) * GUESTS.length)]!;
      const holds = waves || BIG.has(kind) ? null : part(61) < 0.1 ? 'skiMug' : part(61) < 0.17 ? 'skiBell' : null;
      const costumes = ['skiParka', 'skiCoated', 'skiJacket'] as const;
      return {
        x: f.x, y: (ground(f.x, f.z) ?? else_) + f.up, z: f.z, heading: f.heading, chance: f.seed,
        kind, costume: BIG.has(kind) ? (waves ? 'skiClothBare' : 'skiBare') : waves ? 'skiWaver' : holds ? (holds === 'skiMug' ? 'skiDrinker' : 'skiRinger') : costumes[Math.floor(part(53) * 3)]!,
        move: waves ? 'skiCloth' : holds ?? calmly(part(71)), size: 0.94 + part(31) * 0.1, pace: 0.8 + part(43) * 0.35,
      };
    });
    this.calm = list.map((p) => p.move);
    this.still = fans.map((f) => !!f.role && f.role !== 'coach');
    this.loud = new Uint8Array(list.length);
    this.lot = this.crowds.lot('ski crowd', list);
    this.scene.add(this.lot.root);
    return true;
  }

  /** `at`: the player's skier, or null when none is under way. */
  cheer(dt: number, at: { x: number; z: number } | null): void {
    const { lot } = this;
    if (!lot || (this.wait -= dt) > 0) return;
    this.wait = LOOKS;
    lot.list.forEach((p, i) => {
      const now = Number(!!at && Math.hypot(p.x - at.x, p.z - at.z) < LOUD);
      if (now === this.loud[i] || this.still[i]) return;
      this.loud[i] = now;
      p.move = (now && !HELD.has(this.calm[i]!) && LOUDLY[i % LOUDLY.length]) || this.calm[i]!;
      lot.moved(i, 1);
    });
  }

  /** From the event part's `draw`: who is in the picture is chosen from where it is taken. */
  draw(dt: number, camera: THREE.PerspectiveCamera): void {
    if (this.lot) this.crowds!.update(dt, camera);
  }

  /** Finer figures for large pictures. */
  set detail(v: number) {
    if (this.crowds) this.crowds.detail = v;
  }
  weight(): unknown {
    return this.crowds?.weight() ?? null;
  }

  leave(): void {
    this.lot?.drop();
    this.lot = null;
  }
}
