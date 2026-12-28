// The driver's cab from inside (switch `trainCabs`), for whoever drives a tram, a light rail car or the S-Bahn and looks through his
// own eyes: the room in the shape of its body, his desk with a lever that goes where his hand puts it, needles and lamps that tell
// what the train does, and the passengers behind the window in his back. Each is made once, while the game loads.
import * as THREE from 'three';
import { stationMaterials } from '../../../world/stations/look';
import { Panel, angleAt, canvas, needle } from '../../../player/inside/dials';
import { warmLater } from '../../../core/warm';
import { clearRoom } from '../../../world/ground-contact';
import { wx } from '../../../world/weather/uniforms';
import { sign } from '../../stock/view';
import type { Part, PartId } from '../../stock/parts';
import type { Train } from '../train';
import type { Coach } from '../ride/coach';
import { deskOf, type DeskPlan, type LampId, type Reading } from './desk';
import { CABS, noseAt, onFront, type CabPlan } from './plan';
import { Readings, type Doing } from './readings';
import { Room } from './shell';

const LOOK = { ink: '#e9ebe6', night: '#ffd9a0', needle: 0xf2f2ea, face: '#101213' };
const SECOND = 0xd8a020;
const LAMP: Record<LampId, number> = { doorsShut: 0x35d060, doorsOpen: 0xff4030, green: 0x35d060, yellow: 0xffc020, red: 0xff3020, pzb85: 0x4090ff, pzb1000: 0xffc020, pzb500: 0xff3020, brake: 0xffa030, guard: 0xff3020, power: 0xe8f0ff, dead: 0xff3020 };
/** An unlit lamp has this share of its colour. */
const OFF = 0.09;

/** The small screen: some lines of text, drawn again only when they change. */
class Screen {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private g: CanvasRenderingContext2D | null;
  private map: THREE.CanvasTexture | null = null;
  private shown = '';

  constructor(wide: number, high: number, private pale: boolean) {
    this.g = canvas(wide, high);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, name: 'dials' });
    if (this.g) {
      this.map = new THREE.CanvasTexture(this.g.canvas);
      this.map.colorSpace = THREE.SRGBColorSpace;
      this.map.anisotropy = 8;
      mat.map = this.map;
    }
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), mat);
    this.mesh.userData.shadow = 'none';
  }

  /** The first line is the head, the others are left and right halves. */
  show(head: string, rows: readonly (readonly [string, string])[]): void {
    const { g } = this;
    const key = head + rows.flat().join('|');
    if (!g || key === this.shown) return;
    this.shown = key;
    const { width: w, height: h } = g.canvas;
    const line = h / 5.4;
    g.fillStyle = this.pale ? '#c9d2cf' : '#0c1a10';
    g.fillRect(0, 0, w, h);
    g.fillStyle = this.pale ? '#1f3a52' : '#16311d';
    g.fillRect(0, 0, w, line * 1.25);
    g.textBaseline = 'middle';
    const text = (t: string, x: number, y: number, align: CanvasTextAlign, most: number): void => {
      g.textAlign = align;
      g.fillText(t, x, y, most);
    };
    g.font = `600 ${Math.round(line * 0.86)}px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif`;
    g.fillStyle = this.pale ? '#ffffff' : '#a8f0a0';
    text(head, w * 0.03, line * 0.66, 'left', w * 0.94);
    g.fillStyle = this.pale ? '#14181a' : '#86d884';
    rows.slice(0, 4).forEach(([a, b], i) => {
      text(a, w * 0.03, line * (1.85 + i), 'left', w * 0.62);
      text(b, w * 0.97, line * (1.85 + i), 'right', w * 0.28);
    });
    this.map!.needsUpdate = true;
  }
}

/** One cab, hung into the world at its body. */
export class Interior {
  readonly root = new THREE.Group();
  readonly eye: THREE.Vector3;
  private readonly desk: DeskPlan;
  private panel: Panel;
  private needles: { shows: Reading; least: number; most: number; at: THREE.Group }[] = [];
  private levers: { mesh: THREE.Mesh; axis: 'x' | 'y'; power: number; brake: number; now: number }[] = [];
  private lamps: THREE.BufferAttribute;
  private screen: Screen;
  private board: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private boards = new Map<string, THREE.Texture | null>();
  private wipers: THREE.Mesh;
  private lit = new THREE.Color();

  constructor(readonly plan: CabPlan, kit: THREE.Material) {
    const room = new Room(plan);
    room.build();
    const desk = (this.desk = deskOf(room));
    this.eye = new THREE.Vector3(...plan.eye);
    const add = (geometry: THREE.BufferGeometry, name: string): THREE.Mesh => {
      const m = new THREE.Mesh(geometry, kit);
      m.name = `cab ${name}`;
      m.userData.shadow = 'receive'; // the body around it throws the shadow already
      this.root.add(m);
      return m;
    };
    add(room.s.geometry(), 'room');
    for (const l of desk.levers) {
      const mesh = add(l.shape.geometry(), 'lever');
      const turned = new THREE.Group();
      turned.applyMatrix4(l.at);
      this.root.add(turned.add(mesh));
      this.levers.push({ mesh, axis: l.axis, power: l.power, brake: l.brake, now: 0 });
    }

    const { panel } = desk;
    const face = new THREE.Group();
    face.applyMatrix4(panel.at);
    this.panel = new Panel(panel.wide - 0.012, panel.high - 0.012, desk.dials, LOOK, (g, at) => {
      g.fillStyle = '#c9ccc6';
      g.textAlign = 'center';
      g.font = '600 48px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif';
      for (const l of desk.lamps) {
        const [x, y] = l.beside ? at(l.x - 0.016, l.y) : at(l.x, l.y - 0.021);
        g.textAlign = l.beside ? 'right' : 'center';
        g.fillText(l.text, x, y, 170);
      }
    });
    this.panel.mesh.position.z = 0.003;
    face.add(this.panel.mesh);
    for (const d of desk.dials) for (const [shows, colour] of [[d.shows, LOOK.needle], [d.also, SECOND]] as const) {
      if (!shows) continue;
      const n = needle(d.r, colour);
      n.position.set(d.x, d.y, colour === SECOND ? 0.0045 : 0.006);
      face.add(n);
      this.needles.push({ shows, least: d.least ?? 0, most: d.most, at: n });
    }
    const lamps = lampShape(desk);
    this.lamps = lamps.getAttribute('color') as THREE.BufferAttribute;
    const lit = new THREE.Mesh(lamps, new THREE.MeshBasicMaterial({ vertexColors: true, name: 'dials' }));
    lit.userData.shadow = 'none';
    face.add(lit);
    this.root.add(face);

    this.screen = new Screen(desk.screen.wide, desk.screen.high, plan.desk === 'engine' || plan.desk === 'new');
    this.screen.mesh.applyMatrix4(desk.screen.at);
    this.root.add(this.screen.mesh);

    // the back of the sign, where he checks what it says
    const { sign: q } = plan;
    const y = (q.y0 + q.y1) / 2;
    const high = Math.min(0.11, (q.y1 - q.y0) * 0.6);
    const blank = sign('', q.cloth);
    this.board = new THREE.Mesh(new THREE.PlaneGeometry(high * 6, high), new THREE.MeshBasicMaterial({ color: 0xffffff, map: blank, name: 'dials' }));
    this.board.position.set(0, y, onFront(plan, 0, y, 0.12)[2] + 0.083);
    this.board.userData.shadow = 'none';
    this.root.add(this.board);

    this.wipers = add(wipersOf(plan), 'wipers');
    this.root.visible = false;
    this.root.rotation.order = 'YXZ';
    this.root.name = 'driver cab';
  }

  put(part: Part): void {
    this.root.visible = true;
    this.root.position.set(part.x, part.y, part.z);
    this.root.rotation.set(part.back ? -part.pitch : part.pitch, part.heading + (part.back ? Math.PI : 0), 0);
    this.root.updateMatrixWorld(true);
  }

  update(d: Doing, r: Readings, train: Train, dt: number, dry: boolean): void {
    for (const n of this.needles) n.at.rotation.z = angleAt((r.now[n.shows] - n.least) / (n.most - n.least));
    for (const l of this.levers) {
      const to = d.hard ? l.brake * 1.15 : d.lever > 0 ? l.power * d.lever : -l.brake * d.lever;
      l.now += (to - l.now) * Math.min(1, dt * 14);
      l.mesh.rotation[l.axis] = l.now;
    }
    const on = Readings.lamps(d);
    this.panel.light();
    const per = this.lamps.count / this.desk.lamps.length;
    this.desk.lamps.forEach((l, i) => {
      this.lit.set(LAMP[l.id]).multiplyScalar(on[l.id] ? 1 : OFF);
      for (let k = 0; k < per; k++) this.lamps.setXYZ(i * per + k, this.lit.r, this.lit.g, this.lit.b);
    });
    this.lamps.needsUpdate = true;
    const metres = (v: number): string => (v >= 995 ? `${(v / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(v / 10) * 10} m`);
    const stops = train.path.marks(train.kind.length).filter((m) => m.s > train.end - 8).slice(0, 4);
    this.screen.show(train.display, stops.map((m) => [m.name, metres(Math.max(0, m.s - train.end))]));
    let text = this.boards.get(train.display);
    if (text === undefined) this.boards.set(train.display, (text = sign(train.display, this.plan.sign.cloth)));
    if (text) this.board.material.map = text;
    this.board.material.color.copy(this.screen.mesh.material.color.copy(this.panel.light()).multiplyScalar(1.1));
    this.wipers.visible = dry; // in the rain they move, in the picture of the weather
  }

  /** The windscreen's corners in the world: left below, right below, right above, left above. */
  windscreen(): THREE.Vector3[] {
    const { glass } = this.plan;
    const [x0, x1, y0, y1] = [glass[0]![0], glass.at(-1)![1], glass[0]![2], glass[0]![3]];
    return ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const).map(([x, y]) => new THREE.Vector3(...onFront(this.plan, x, y, 0)).applyMatrix4(this.root.matrixWorld));
  }
}

const LAMP_R = 0.0105;
/** Little discs on the panel, one colour each. */
function lampShape(desk: DeskPlan): THREE.BufferGeometry {
  const [pos, N] = [[] as number[], 10];
  for (const l of desk.lamps) for (let i = 0; i < N; i++) {
    const at = (k: number): number[] => [l.x + Math.cos((k / N) * Math.PI * 2) * LAMP_R, l.y + Math.sin((k / N) * Math.PI * 2) * LAMP_R, 0.006];
    pos.push(l.x, l.y, 0.007, ...at(i), ...at(i + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  return g;
}

/** Arms at rest along the lower edge of the glass, outside. */
function wipersOf(p: CabPlan): THREE.BufferGeometry {
  const room = new Room(p);
  const half = Math.min(noseAt(p, p.nose[0]![0]).half, p.glass.at(-1)![1]);
  const [y, dark] = [p.glass[0]![2] + 0.035, [0.01, 0.01, 0.011] as const];
  for (const side of [-1, 1]) {
    const x = side < 0 ? -half + 0.08 : 0.08;
    room.bar(onFront(p, x, y - 0.03, -0.02), onFront(p, x + half * 0.75, y + 0.02, -0.02), 0.014, dark);
    room.bar(onFront(p, x + 0.12, y + 0.03, -0.012), onFront(p, x + half * 0.88, y + 0.035, -0.012), 0.02, dark);
  }
  return room.s.geometry();
}

/** Metres from his eyes to the farthest wall of a cab. */
const ROOM = 2.6;

export class Cabins {
  private made = new Map<PartId, Interior>();
  private shown: { it: Interior; part: Part } | null = null;
  private readings = new Readings();
  private eye = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private night: { value: number }, private anisotropy: number, private coach: Coach | null, private below: () => boolean = () => false) {
    warmLater('driver cabs', () => (Object.keys(CABS) as PartId[]).map((id) => this.of(id)!.root));
  }

  private of(id: PartId): Interior | null {
    const plan = CABS[id];
    if (!plan) return null;
    let it = this.made.get(id);
    if (!it) {
      this.made.set(id, (it = new Interior(plan, stationMaterials(this.night, this.anisotropy).kit)));
      this.scene.add(it.root);
    }
    return it;
  }

  /** Puts the cab round him; gives the place of his eyes, null = this body has none. `look` = radians he has turned his head to the left. */
  show(train: Train, d: Doing, dt: number, look = 0): THREE.Vector3 | null {
    const part = train.parts[0]!;
    const it = this.of(part.id);
    if (this.shown && (this.shown.it !== it || this.shown.part !== part)) this.hide();
    if (!it) return null;
    it.put(part);
    this.shown = { it, part };
    this.coach?.show(part, true);
    part.within = true;
    clearRoom.value = ROOM;
    this.readings.update(d, dt);
    it.update(d, this.readings, train, dt, wx.wxAir.value.x < 0.02 || this.below());
    // turned round he leans past his seat, towards the door
    const round = THREE.MathUtils.smoothstep(Math.abs(Math.atan2(Math.sin(look), Math.cos(look))), 1.6, 2.6);
    return this.eye.set(it.eye.x - Math.sign(it.eye.x || 1) * 0.3 * round, it.eye.y + 0.06 * round, it.eye.z).applyMatrix4(it.root.matrixWorld);
  }

  /** Radians he looks down when he sits down in it. */
  down(): number {
    return this.shown?.it.plan.down ?? 0;
  }

  hide(): void {
    if (!this.shown) return;
    this.shown.it.root.visible = false;
    this.coach?.hide();
    this.shown.part.within = false;
    clearRoom.value = 0;
    this.shown = null;
  }

  glass(): readonly THREE.Vector3[] | null {
    return this.shown?.it.windscreen() ?? null;
  }
}
