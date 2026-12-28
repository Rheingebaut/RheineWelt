// The grown trees (model-trees.ts) whose trunk forks high up let the trunk itself run on through the crown as a bare pole
// (tools/assets/trees/grow.py). In some of them no bough reaches as high: a tuft of leaves then stands on a thin line up to
// two and a half metres above the crown. Here the end of the trunk comes down, with its leaves, until they stand
// among the others.
import * as THREE from 'three';

/** The tuft may stand out of the leaves round it by this share of a leaf card; round it means within this many cards. */
const OUT = 0.35;
const ROUND = 1;
/** Less than this is not worth a change, metres. */
const LEAST = 1;
/** A card grows from the tip when its nearest corner is within this share of a card's height. */
const SEAT = 0.68;
/** The trunk is shortened over this many times the way its tip goes down, but never below this share of its height. */
const OVER = 1.8;
const LOWEST = 0.5;

type V = [number, number, number];
interface Card { corners: number[]; points: V[] }

/** The corners that hang together, piece by piece. */
function pieces(g: THREE.BufferGeometry): number[][] {
  const index = g.index!;
  const up = Array.from({ length: g.getAttribute('position').count }, (_, i) => i);
  const top = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  for (let i = 0; i < index.count; i += 3) for (const k of [1, 2]) up[top(index.getX(i + k))] = top(index.getX(i));
  const out = new Map<number, number[]>();
  up.forEach((_, i) => {
    const t = top(i);
    const list = out.get(t);
    if (list) list.push(i);
    else out.set(t, [i]);
  });
  return [...out.values()];
}

/** Trunk and tip of one level, the cards at the tip and the others. */
function read(wood: THREE.BufferGeometry, leaves: THREE.BufferGeometry): { trunk: number[]; tip: V; tuft: Card[]; rest: Card[]; card: number } {
  const [w, l] = [wood.getAttribute('position'), leaves.getAttribute('position')];
  const foot = (list: number[]): number => list.reduce((y, i) => Math.min(y, w.getY(i)), Infinity);
  const trunk = pieces(wood).reduce((a, b) => (foot(b) < foot(a) ? b : a));
  const most = trunk.reduce((y, i) => Math.max(y, w.getY(i)), -Infinity);
  const ends = trunk.filter((i) => w.getY(i) > most - 0.02);
  const tip = [w.getX, w.getY, w.getZ].map((get) => ends.reduce((s, i) => s + get.call(w, i), 0) / ends.length) as V;
  const cards = pieces(leaves).map((corners): Card => {
    const at = corners.map((i): V => [l.getX(i), l.getY(i), l.getZ(i)]);
    // the corners and what lies half way between them
    return { corners, points: at.flatMap((a, i) => at.slice(i).map((b): V => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])) };
  });
  const tall = cards.map(({ points }) => Math.max(...points.map((p) => p[1])) - Math.min(...points.map((p) => p[1]))).sort((a, b) => a - b);
  const card = tall[tall.length >> 1] ?? 0;
  const seated = (c: Card): boolean => c.points.some((p) => Math.hypot(p[0] - tip[0], p[1] - tip[1], p[2] - tip[2]) < SEAT * card);
  return { trunk, tip, card, tuft: cards.filter(seated), rest: cards.filter((c) => !seated(c)) };
}

/** Metres the tip has to come down; 0 where its leaves are part of the crown already. */
function tooHigh(wood: THREE.BufferGeometry, leaves: THREE.BufferGeometry): number {
  const { tip, tuft, rest, card } = read(wood, leaves);
  if (!tuft.length || !rest.length) return 0;
  const top = Math.max(...tuft.flatMap((c) => c.points.map((p) => p[1])));
  const near = rest.flatMap((c) => c.points).filter((p) => Math.hypot(p[0] - tip[0], p[2] - tip[2]) < ROUND * card);
  const down = top - near.reduce((y, p) => Math.max(y, p[1]), -Infinity) - OUT * card;
  return down < LEAST ? 0 : Math.min(down, (tip[1] * (1 - LOWEST)) / OVER);
}

/** Lowers the tip in every level of a tree by what the finest one needs, so that nothing jumps between them. Each level: wood, leaves. */
export function lowerTip(levels: readonly (readonly THREE.BufferGeometry[])[]): number {
  const [wood, leaves] = levels[0] ?? [];
  const down = wood && leaves ? tooHigh(wood, leaves) : 0;
  if (!down) return 0;
  for (const [w, l] of levels) {
    if (!w || !l) continue;
    const { trunk, tip, tuft } = read(w, l);
    const from = tip[1] - OVER * down;
    const [p, q] = [w.getAttribute('position'), l.getAttribute('position')];
    for (const i of trunk) if (p.getY(i) > from) p.setY(i, from + (p.getY(i) - from) * (1 - 1 / OVER));
    for (const i of tuft.flatMap((c) => c.corners)) q.setY(i, q.getY(i) - down);
    p.needsUpdate = q.needsUpdate = true;
  }
  return down;
}
