// Costumes on the ordinary people in the streets (people/walkers.ts) on carnival's days: hat, wig, nose, cape over what
// they wear anyway. The pieces are the crowd's own; each hangs on a joint of its wearer, one drawing for all copies.
import * as THREE from 'three';
import type { Figure } from '../../../people/figure';
import type { FigureLibrary } from '../../../people/library';
import type { Walkers } from '../../../people/walkers';
import { dayMatches, numberOf } from '../../calendar/dates';
import { WEAR } from '../shared/crowd/material';
import { fastenings, type Fastenings } from '../shared/crowd/moves';
import { wear, type WearName } from '../shared/crowd/wear';
import { toLinear } from '../shared/sculpt';

export interface StreetDef {
  place: number[];
  near: number;
  days: { from: string; to: string; hours: number[]; share: number; heart: number }[];
}

/** Share of the people in costume in the town and in its heart; null = no such day or hour. */
export function sharesOn(def: StreetDef, day: string, hour: number): { town: number; heart: number } | null {
  const n = numberOf(day);
  if (n === null) return null;
  for (const d of def.days) {
    // "11-11" is of every year, "2006-02-23" of one
    const from = d.from.length === 5 ? (dayMatches(d.from, n) ? n : Infinity) : numberOf(d.from)!;
    const to = d.to.length === 5 ? (dayMatches(d.to, n) ? n : -Infinity) : numberOf(d.to)!;
    if (n >= from && n <= to && hour >= d.hours[0]! && hour < d.hours[1]!) return { town: d.share, heart: d.heart };
  }
  return null;
}

interface Outfit {
  head: readonly WearName[];
  chest?: readonly WearName[];
  /** For the paints 'A' to 'D' of the pieces. */
  paint: readonly [string, string, string, string];
  only?: 'woman' | 'man';
}
export const OUTFITS: readonly Outfit[] = [
  { head: ['nose', 'afro'], chest: ['ruff'], paint: ['#e2571e', '#f0c419', '#2457a6', '#2f8f46'] },
  { head: ['nose', 'curlsC'], paint: ['#d8232a', '#f0c419', '#2f8f46', '#2457a6'] },
  { head: ['nose', 'party'], chest: ['scarf'], paint: ['#f0c419', '#c5221f', '#38a0d8', '#e8559a'] },
  { head: ['cowboy'], paint: ['#b2332a', '#e9dcc4', '#33507c', '#6d4a2c'] },
  { head: ['pirate', 'patch'], paint: ['#7a2a22', '#e9e3d4', '#2b2320', '#17161a'] },
  { head: ['witch'], chest: ['cape'], paint: ['#3a2560', '#e98a1f', '#3a2560', '#1f1d24'], only: 'woman' },
  { head: ['cat'], chest: ['boa'], paint: ['#1f1d22', '#c22a55', '#1f1d22', '#1f1d22'], only: 'woman' },
  { head: ['bugfeelers'], chest: ['wings'], paint: ['#f2c012', '#1b1a1c', '#1f1d20', '#f2c012'] },
  { head: ['horns'], chest: ['cape'], paint: ['#c01a20', '#2a0d10', '#a5161c', '#2a0d10'] },
  { head: ['crown'], chest: ['kingcape'], paint: ['#f1e7cf', '#d8a531', '#a11d2a', '#f1e7cf'] },
  { head: ['viking', 'beard'], paint: ['#7a6547', '#4c3a26', '#5a4a38', '#c98a3a'], only: 'man' },
  { head: ['jesterCap'], chest: ['jesterCollar'], paint: ['#cf1d22', '#f4f0e6', '#1f7a46', '#f0c419'] },
  { head: ['sombrero'], chest: ['poncho'], paint: ['#c9281f', '#f0c419', '#2f8f46', '#e9dcc4'] },
  { head: ['cow'], paint: ['#f1eee6', '#201d1c', '#f1eee6', '#201d1c'] },
  { head: ['frog'], paint: ['#4aa336', '#d6e08a', '#4aa336', '#d6e08a'] },
  { head: ['hippie'], paint: ['#e2571e', '#f0c419', '#a86f3a', '#6b4a2a'] },
];

/** At work, in sports clothes, or with a scarf on the head already. */
const NOT = /worker|sport|headscarf/;
/** Most wearers of one outfit at a time; the walkers are 60 at most. */
const ROOM = 24;

/** The pieces in one, in the outfit's colours, for the material of everything painted. */
function sewn(names: readonly WearName[], paint: Outfit['paint']): THREE.BufferGeometry {
  const own = new Map<number, number[]>([[WEAR.topA, toLinear(paint[0])], [WEAR.topB, toLinear(paint[1])], [WEAR.legsA, toLinear(paint[2])], [WEAR.legsB, toLinear(paint[3])]]);
  const [p, n, c, uv]: number[][] = [[], [], [], []];
  for (const name of names) {
    const g = wear(name);
    const [gp, gn, gj, gc] = ['position', 'normal', 'aJoint', 'aWear'].map((k) => g.getAttribute(k)!);
    for (let i = 0; i < gp!.count; i++) {
      p!.push(gp!.getX(i), gp!.getY(i), gp!.getZ(i));
      n!.push(gn!.getX(i), gn!.getY(i), gn!.getZ(i));
      const dye = own.get(gj!.getW(i)) ?? [1, 1, 1];
      c!.push(gc!.getX(i) * dye[0]!, gc!.getY(i) * dye[1]!, gc!.getZ(i) * dye[2]!);
      uv!.push(0.004, 0.996); // the white corner of the sheet of signs
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p!, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n!, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c!, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv!, 2));
  return g;
}

type Wearer = Walkers['list'][number];

export class Streetwear {
  readonly group = new THREE.Group();
  /** For pictures and tests: this share, whatever the day. */
  force: number | null = null;
  private pieces: Record<keyof Fastenings, THREE.InstancedMesh | null>[];
  /** What everybody has on, settled when he is first seen; null = as always. */
  private worn = new WeakMap<Wearer, number | null>();
  private fits = new Map<string, Fastenings | null>();
  private at = new THREE.Matrix4();
  private count = 0;

  constructor(material: THREE.Material, private library: FigureLibrary, private def: StreetDef, private o: { walkers(): Walkers | null; now(): { day: string; hour: number } | null; random(): number }) {
    this.group.name = 'streetwear';
    const white = new THREE.Color(1, 1, 1);
    const mesh = (names: readonly WearName[] | undefined, paint: Outfit['paint']): THREE.InstancedMesh | null => {
      if (!names) return null;
      const m = new THREE.InstancedMesh(sewn(names, paint), material, ROOM);
      m.name = `streetwear ${names.join(' ')}`;
      m.userData.shadow = 'receive';
      m.frustumCulled = false;
      m.visible = false;
      for (let i = 0; i < ROOM; i++) m.setColorAt(i, white);
      this.group.add(m);
      return m;
    };
    this.pieces = OUTFITS.map((q) => ({ head: mesh(q.head, q.paint), chest: mesh(q.chest, q.paint) }));
    library.posed.push(() => this.follow());
  }

  /** Another day at once: everybody is asked anew. */
  again(): void {
    this.worn = new WeakMap();
  }

  /** How many of those in the picture are in costume. */
  get dressed(): number {
    return this.count;
  }

  /** Once per picture, when all have their pose. */
  private follow(): void {
    const list = this.o.walkers()?.list ?? [];
    const now = this.o.now();
    const shares = this.force !== null ? { town: this.force, heart: this.force } : now && sharesOn(this.def, now.day, now.hour);
    if (!shares && !this.count) {
      // whoever comes out on an ordinary day keeps his clothes when the day turns
      for (const w of list) if (!this.worn.has(w)) this.worn.set(w, null);
      return;
    }
    for (const p of this.pieces) for (const m of [p.head, p.chest]) if (m) m.count = 0;
    this.count = 0;
    for (const w of list) {
      let k = this.worn.get(w);
      if (k === undefined) this.worn.set(w, (k = shares ? this.choose(w, shares) : null));
      if (k !== null && w.figure.level && w.figure.inPicture) this.hang(w.figure, this.pieces[k]!);
    }
    for (const p of this.pieces) for (const m of [p.head, p.chest]) if (m && (m.visible = m.count > 0)) m.instanceMatrix.needsUpdate = true;
  }

  private choose(w: Wearer, shares: { town: number; heart: number }): number | null {
    const { id } = w.figure.info;
    const heart = Math.hypot(w.x - this.def.place[0]!, w.z - this.def.place[1]!) < this.def.near;
    if (w.driver || NOT.test(id) || this.o.random() >= (heart ? shares.heart : shares.town)) return null;
    const woman = /^woman|kira/.test(id);
    const fit = OUTFITS.map((q, i) => (!q.only || (q.only === 'woman') === woman ? i : -1)).filter((i) => i >= 0);
    return fit[Math.floor(this.o.random() * fit.length)]!;
  }

  private hang(f: Figure, piece: Record<keyof Fastenings, THREE.InstancedMesh | null>): void {
    const { file } = f.info.lod.far;
    const fit = this.fits.get(file);
    if (fit === undefined) {
      this.fits.set(file, null);
      void this.library.file(file).then((g) => g && this.fits.set(file, fastenings(g.scene)));
    }
    if (!fit || (piece.head ?? piece.chest)!.count >= ROOM) return;
    f.root.updateWorldMatrix(true, true);
    for (const [place, joint] of [['head', 'Head'], ['chest', 'Spine2']] as const) {
      const [m, bone] = [piece[place], f.joint(joint)];
      if (m && bone) m.setMatrixAt(m.count++, this.at.multiplyMatrices(bone.matrixWorld, fit[place]));
    }
    this.count++;
  }
}
