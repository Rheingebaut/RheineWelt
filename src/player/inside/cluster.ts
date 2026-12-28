// The instruments of a car that has a panel of its own (src/vehicles/instruments/): the same data, the same drawing and the
// same live values as the display on the screen, here as a thing with depth. The faces lie sunk in the plate or in tubes of
// their own, the needles are shapes that turn, lamps and running figures lie on top.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasSize, drawField, drawSign, drawStill, needleShape, outline } from '../../vehicles/instruments/draw';
import type { Cluster, Dial, Disc, Needle } from '../../vehicles/instruments/format';
import { live } from '../../vehicles/instruments/live';
import { dark, lampOn } from '../../world/night/dark';
import { FINE } from './cabin-shapes';

/** Points per metre. */
const POINTS = 3400;
/** Seconds between two looks at the running figures. */
const FIGURES = 0.15;
const RAD = Math.PI / 180;
/** All of them, and nothing else, are lit by themselves: with and without a picture that makes two programs, which the plain dials have as well. */
const glowing = (map: THREE.Texture | null, color = 0xffffff): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ name: 'dials', color, map });

function canvas(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null; // a test without a page
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))];
  return c.getContext('2d');
}
function textureOf(g: CanvasRenderingContext2D | null): THREE.CanvasTexture | null {
  if (!g) return null;
  const t = new THREE.CanvasTexture(g.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The edge of the panel as draw.ts draws it, y up. */
function edgeOf(c: Cluster): THREE.Shape {
  const s = new THREE.Shape();
  const pen = {
    beginPath() {},
    closePath: () => void s.closePath(),
    moveTo: (x: number, y: number) => void s.moveTo(x, -y),
    lineTo: (x: number, y: number) => void s.lineTo(x, -y),
    bezierCurveTo: (a: number, b: number, d: number, e: number, x: number, y: number) => void s.bezierCurveTo(a, -b, d, -e, x, -y),
    quadraticCurveTo: (a: number, b: number, x: number, y: number) => void s.quadraticCurveTo(a, -b, x, -y),
    // only square corners come here, so the curve ends `r` along the second side
    arcTo: (x1: number, y1: number, x2: number, y2: number, r: number) => {
      const l = Math.hypot(x2 - x1, y2 - y1) || 1;
      s.quadraticCurveTo(x1, -y1, x1 + ((x2 - x1) / l) * r, -(y1 + ((y2 - y1) / l) * r));
    },
    roundRect: (x: number, y: number, w: number, h: number, r: number) => {
      const [x1, y1] = [x + w, y + h];
      s.moveTo(x + r, -y).lineTo(x1 - r, -y);
      s.quadraticCurveTo(x1, -y, x1, -y - r).lineTo(x1, -y1 + r);
      s.quadraticCurveTo(x1, -y1, x1 - r, -y1).lineTo(x + r, -y1);
      s.quadraticCurveTo(x, -y1, x, -y1 + r).lineTo(x, -y - r);
      s.quadraticCurveTo(x, -y, x + r, -y);
    },
  };
  outline(pen as unknown as CanvasRenderingContext2D, c);
  return s;
}

/** The wall of a tube, seen from inside only. A material for back sides would be one more shader program. */
function insideOut(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.scale(-1, 1, 1);
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

const reach = (d: Disc): number => d.r + (d.rim?.wide ?? 0);
const hole = (d: Disc): THREE.Path => new THREE.Path().absarc(d.x, d.y, reach(d), 0, Math.PI * 2, true);
/** Faces that lie deeper than the plate, or all of them where every one has its own tube. */
export const wells = (c: Cluster): Disc[] => c.discs.filter((d) => c.outline.kind === 'tubes' || d.sunk > 0);
/** A face within a wider one lies at most this much deeper: from the driver's height the edge would hide its figures. */
const INNER = 0.01;
/** The wider face a face is let into, if there is one: the last one before it that holds all of it. */
const around = (all: readonly Disc[], i: number): number =>
  all.reduce((last, o, k) => (k < i && Math.hypot(o.x - all[i]!.x, o.y - all[i]!.y) + reach(all[i]!) <= reach(o) ? k : last), -1);

const within = (o: Disc, x: number, y: number): boolean => Math.hypot(o.x - x, o.y - y) < reach(o) - 1e-7;

/** The openings of these faces in the plate: faces that overlap share one, for holes that cross cannot be cut. */
function openings(discs: readonly Disc[]): THREE.Path[] {
  const left = new Set(discs);
  const out: THREE.Path[] = [];
  for (const first of discs) {
    if (!left.delete(first)) continue;
    const group = [first];
    for (const d of group) for (const o of left) if (Math.hypot(o.x - d.x, o.y - d.y) < reach(o) + reach(d)) { left.delete(o); group.push(o); }
    if (group.length === 1) { out.push(hole(first)); continue; }
    // once round the outside, from the leftmost point, changing to the next face wherever one begins
    const start = group.reduce((a, b) => (b.x - reach(b) < a.x - reach(a) ? b : a));
    const step = Math.PI / 60;
    const points: THREE.Vector2[] = [];
    let [d, angle] = [start, Math.PI];
    for (let n = 0; n < 2000; n++) {
      const on = (o: Disc, a: number): THREE.Vector2 => new THREE.Vector2(o.x + Math.cos(a) * reach(o), o.y + Math.sin(a) * reach(o));
      const p = on(d, angle);
      const next = group.find((o) => o !== d && within(o, p.x, p.y));
      if (next) {
        const last = d;
        [d, angle] = [next, Math.atan2(p.y - next.y, p.x - next.x)];
        // on to where its edge comes out of the last face
        for (let k = 0; k < 480 && within(last, on(d, angle).x, on(d, angle).y); k++) angle += step / 8;
        continue;
      }
      points.push(p);
      angle += step;
      if (n > 2 && d === start && Math.abs(Math.atan2(Math.sin(angle - Math.PI), Math.cos(angle - Math.PI))) < step * 0.6) break;
    }
    out.push(new THREE.Path(points));
  }
  return out;
}

/** The part of a wall or a rim that does not stand within a face beside it. */
function outside(g: THREE.BufferGeometry, others: readonly Disc[]): THREE.BufferGeometry {
  if (!others.length) return g;
  const at = g.getAttribute('position');
  const keep: number[] = [];
  const index = g.index!;
  for (let i = 0; i < index.count; i += 3) {
    const three = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const mean = (f: (k: number) => number): number => (f(three[0]!) + f(three[1]!) + f(three[2]!)) / 3;
    if (!others.some((o) => within(o, mean((k) => at.getX(k)), mean((k) => at.getY(k))))) keep.push(...three);
  }
  g.setIndex(keep);
  return g;
}

export class ClusterPanel {
  readonly group = new THREE.Group();
  private stills: [day: THREE.Texture | null, night: THREE.Texture | null];
  private face: THREE.MeshBasicMaterial;
  private needles = new Map<string, { mat: THREE.MeshBasicMaterial; day: THREE.Color; night: THREE.Color }>();
  private turning: { o: THREE.Object3D; dial: Dial; minute: boolean }[] = [];
  private lamps: THREE.Mesh[] = [];
  private lampPicture: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture; mat: THREE.MeshBasicMaterial } | null = null;
  private fields: { g: CanvasRenderingContext2D | null; mat: THREE.MeshBasicMaterial; text: string }[] = [];
  private night: boolean | null = null;
  private waited = FIGURES;

  constructor(private c: Cluster) {
    this.stills = [this.still(false), null];
    this.face = glowing(this.stills[0], this.stills[0] ? 0xffffff : 0x111214);
    this.group.name = 'cluster';
    this.faces();
    for (const d of c.dials) {
      this.needle(d, d.needle, false);
      if (d.minute) this.needle(d, d.minute, true);
    }
    this.addLamps();
    for (const f of c.fields) {
      const g = canvas(f.wide * POINTS, f.high * POINTS);
      const mat = glowing(textureOf(g), g ? 0xffffff : 0x0a0b0c);
      this.put(new THREE.PlaneGeometry(f.wide, f.high), mat, f.x, f.y, this.depth(f.x, f.y) + 0.0004);
      this.fields.push({ g, mat, text: '' });
    }
    this.update(0);
  }

  private still(night: boolean): THREE.Texture | null {
    const g = canvas(...canvasSize(this.c, POINTS));
    if (g) drawStill(g, this.c, { scale: POINTS, night });
    return textureOf(g);
  }

  private put(g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.userData['shadow'] = 'none';
    this.group.add(m);
    return m;
  }

  /** How deep the surface lies at this place: that of the last face over it, else the plate. */
  private depth(x: number, y: number): number {
    const all = wells(this.c);
    let deep = 0;
    all.forEach((d, i) => {
      if (Math.hypot(d.x - x, d.y - y) < d.r) deep = this.bottom(all, i);
    });
    return deep;
  }
  /** Tubes that overlap: a later one stands a little before the earlier ones. */
  private bottom(all: readonly Disc[], i: number): number {
    const outer = around(all, i);
    if (outer >= 0) return Math.max(this.bottom(all, outer) - INNER, Math.min(this.bottom(all, outer), -all[i]!.sunk));
    return (this.c.outline.kind === 'tubes' ? i * 0.0012 : 0) - all[i]!.sunk;
  }

  private faces(): void {
    const { c } = this;
    const all = wells(c);
    const parts: THREE.BufferGeometry[] = [];
    const [walls, rims]: THREE.BufferGeometry[][] = [[], []];
    if (c.outline.kind !== 'tubes') {
      const plate = edgeOf(c);
      plate.holes.push(...openings(all.filter((_, i) => around(all, i) < 0)));
      parts.push(new THREE.ShapeGeometry(plate, 40));
    }
    all.forEach((d, i) => {
      const [r, low] = [reach(d), this.bottom(all, i)];
      const outer = around(all, i);
      const top = outer < 0 ? low + d.sunk : this.bottom(all, outer);
      const beside = c.outline.kind === 'tubes' ? [] : all.filter((_, k) => k !== i && k !== outer && around(all, k) !== i);
      const floor = new THREE.Shape().absarc(d.x, d.y, r, 0, Math.PI * 2, false) as THREE.Shape;
      all.forEach((o, k) => around(all, k) === i && floor.holes.push(hole(o)));
      parts.push(new THREE.ShapeGeometry(floor, 56));
      parts.at(-1)!.translate(0, 0, low);
      // no wall where it lies as deep as the face round it: one without height has no direction, only NaN
      if (top - low > 1e-6) walls!.push(outside(insideOut(new THREE.CylinderGeometry(r, r, top - low, 56, 1, true).rotateX(Math.PI / 2)).translate(d.x, d.y, (top + low) / 2), beside));
      rims!.push(outside(new THREE.TorusGeometry(r, 0.0009, 8, 56).translate(d.x, d.y, top), beside));
    });
    const flat = mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
    const [at, uv] = [flat.getAttribute('position'), flat.getAttribute('uv')];
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / c.size[0] + 0.5, at.getY(i) / c.size[1] + 0.5);
    this.put(flat, this.face);
    if (walls!.length) this.put(mergeGeometries(walls!)!, FINE.deep).userData['shadow'] = 'receive';
    if (rims!.length) this.put(mergeGeometries(rims!)!, FINE.satin).userData['shadow'] = 'receive';
  }

  private needle(d: Dial, n: Needle, minute: boolean): void {
    const o = new THREE.Group();
    o.position.set(d.x, d.y, this.depth(d.x, d.y) + (minute ? 0.0028 : 0.002));
    const blade = new THREE.ShapeGeometry(new THREE.Shape(needleShape(n).map(([x, y]) => new THREE.Vector2(x * d.r, y * d.r))));
    // its shade on the face
    const shade = new THREE.Mesh(blade.clone().translate(0, 0, -0.0011).scale(1, 1.5, 1), SHADE);
    o.add(shade, new THREE.Mesh(blade, this.colour(n.colour)));
    if (n.cap) o.add(new THREE.Mesh(new THREE.CircleGeometry(n.cap * d.r, 24).translate(0, 0, 0.0006), glowing(null, new THREE.Color(n.capColour).getHex())));
    for (const m of o.children) m.userData['shadow'] = 'none';
    this.group.add(o);
    this.turning.push({ o, dial: d, minute });
  }
  private colour(hex: string): THREE.Material {
    let k = this.needles.get(hex);
    if (!k) this.needles.set(hex, (k = { mat: glowing(null), day: new THREE.Color(hex), night: new THREE.Color(this.c.night.needles) }));
    return k.mat;
  }

  /** All signs on one picture, over a piece of the face each: nothing has to be seen through. */
  private addLamps(): void {
    const { lamps } = this.c;
    const g = canvas(lamps.length * TILE, TILE);
    const map = textureOf(g);
    const mat = glowing(map, map ? 0xffffff : 0x0a0b0c);
    if (g && map) this.lampPicture = { g, map, mat };
    lamps.forEach((l, i) => {
      const plane = new THREE.PlaneGeometry(l.size, l.size);
      const uv = plane.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / lamps.length);
      const m = this.put(plane, mat, l.x, l.y, this.depth(l.x, l.y) + 0.0005);
      m.visible = false;
      this.lamps.push(m);
    });
  }
  private paintLamps(still: THREE.Texture | null): void {
    const p = this.lampPicture;
    if (!p) return;
    const { size, lamps } = this.c;
    lamps.forEach((l, i) => {
      if (still) p.g.drawImage(still.image as HTMLCanvasElement, (l.x - l.size / 2 + size[0] / 2) * POINTS, (size[1] / 2 - l.y - l.size / 2) * POINTS, l.size * POINTS, l.size * POINTS, i * TILE, 0, TILE, TILE);
      p.g.save();
      p.g.translate((i + 0.5) * TILE, TILE / 2);
      p.g.scale(TILE * 0.46, TILE * 0.46);
      p.g.strokeStyle = p.g.fillStyle = l.colour;
      drawSign(p.g, l.sign);
      p.g.restore();
    });
    p.map.needsUpdate = true;
  }

  /** Every picture: `live` was stepped by the display on the screen, which goes on while it is hidden. */
  update(dt: number): void {
    const { c } = this;
    const night = lampOn(0.2) > 0.5;
    const turned = night !== this.night;
    if (turned) {
      this.night = night;
      const i = night ? 1 : 0;
      this.stills[i] ??= this.still(night);
      this.face.map = this.stills[i]!;
      for (const k of this.needles.values()) k.mat.color.copy(night ? k.night : k.day);
      this.paintLamps(this.stills[i]!);
    }
    // by day as bright as the light that falls in; at night the picture is exposed longer, and its own lamps must not blind
    const bright = night ? 0.62 : 0.8 * (1 - 0.8 * dark.value);
    if (this.face.map) this.face.color.setScalar(bright);
    for (const k of this.needles.values()) k.mat.color.copy(night ? k.night : k.day).multiplyScalar(bright);
    for (const t of this.turning) t.o.rotation.z = live.angle(t.dial, t.minute) * RAD;
    c.lamps.forEach((l, i) => (this.lamps[i]!.visible = live.lit.has(l.sign)));
    if (this.lampPicture) this.lampPicture.mat.color.setScalar(night ? 0.75 : 0.95);
    const due = turned || (this.waited += dt) > FIGURES;
    if (due) this.waited = 0;
    this.fields.forEach((f, i) => {
      if (f.g) f.mat.color.setScalar(bright);
      if (!due) return;
      const text = live.text(c.fields[i]!);
      if ((text === f.text && !turned) || !f.g) return;
      f.text = text;
      drawField(f.g, c.fields[i]!, text, night ? c.night.fields : undefined);
      f.mat.map!.needsUpdate = true;
    });
  }
}
/** Points of a lamp's sign each way. */
const TILE = 48;
const SHADE = glowing(null, 0x030304);
