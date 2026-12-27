// The lit lamps of the modelled traffic lights (src/world/dressing/signal-look.ts): a bent glass whose pressed prisms show as a
// pattern of brighter and darker spots, hottest in the middle, with its light on the inside of the visor; for people a figure.
// Only lit lamps are drawn, the dark glass belongs to the model. No light is made and nothing about the phases is decided here.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAYER_DETAIL } from '../world/look';

/** From tools/assets/props/signals.py: lower edge of the heads, a chamber, post to head, front of the doors. */
const [LOW, STEP, SIDE, DOOR] = [2.3, 0.3, 0.25, 0.083];
const R = 0.1;
const MIDDLES = [2.5, 1.5, 0.5].map((k) => LOW + k * STEP);

/** Where the five lamps sit on a post, in the order of `lensesAt`. Vehicles see −z. People see +x: they come over the road, which lies there. */
export const LAMP_AT: readonly THREE.Matrix4[] = [
  ...MIDDLES.map((y) => new THREE.Matrix4().makeRotationY(Math.PI).setPosition(-SIDE, y, -DOOR)),
  ...[MIDDLES[0]!, MIDDLES[2]!].map((y) => new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(DOOR, y, SIDE)),
];

function grey(g: THREE.BufferGeometry, of: (x: number, y: number, z: number, i: number) => number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => of(p.getX(i), p.getY(i), p.getZ(i), i)).flatMap((v) => [v, v, v]), 3));
  return g;
}

/** Rows of a skin, seen from the side its corners run round against the clock. */
function skin(rows: number[][][]): THREE.BufferGeometry {
  const n = rows[0]!.length;
  const index: number[] = [];
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < n; k++) index.push(i * n + k, i * n + k + 1, (i + 1) * n + k + 1, i * n + k, (i + 1) * n + k + 1, (i + 1) * n + k);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)).setIndex(index);
}

/** The bulge of the glass, a hair before the dark one. */
const bulge = (r: number): number => 0.004 + 0.024 * (1 - (r / 0.102) ** 2);

/** Edge of a pressed prism. */
const PRISM = 0.0105;

/** The glass close by: small square prisms, each with a bright and a dark side, as the light breaks in them. */
function prisms(): THREE.BufferGeometry {
  const at: number[] = [];
  const shade: number[] = [];
  const n = Math.ceil(R / PRISM);
  const onto = (x: number, y: number): number[] => {
    const r = Math.hypot(x, y);
    const k = Math.min(1, R / Math.max(r, 1e-6));
    return [x * k, y * k, bulge(r * k)];
  };
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    const [x, y] = [(i + 0.5) * PRISM, (j + 0.5) * PRISM];
    const r = Math.hypot(x, y) / R;
    if (r > 1.06) continue;
    const e = PRISM / 2;
    const [a, b, c, d] = [onto(x - e, y - e), onto(x + e, y - e), onto(x + e, y + e), onto(x - e, y + e)];
    at.push(...a!, ...b!, ...d!, ...b!, ...c!, ...d!);
    const lit = (0.5 + 0.75 * Math.exp(-((r / 0.5) ** 2))) * (r > 0.93 ? 0.55 : 1);
    // the hollow corner of each prism is dark, the opposite one bright
    for (const f of [0.55, 0.85, 0.85, 0.85, 1.3, 0.85]) shade.push(lit * f);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(at.filter((_, i) => i % 3 === 0).map((_, i) => i));
  return grey(g, (_x, _y, _z, i) => shade[i]!);
}

/** The glass from afar: only hotter in the middle. */
function round(rings: number, sides: number): THREE.BufferGeometry {
  const rows = Array.from({ length: rings + 1 }, (_, i) => {
    const r = R * (1 - i / rings);
    return Array.from({ length: sides + 1 }, (_, k) => {
      const a = (2 * Math.PI * k) / sides;
      return [r * Math.cos(a), r * Math.sin(a), bulge(r)];
    });
  });
  return grey(skin(rows), (x, y) => (0.5 + 0.75 * Math.exp(-((Math.hypot(x, y) / R / 0.5) ** 2))) * 0.88);
}

/** What the lamp throws on the inside of its visor, fading outwards into the black. */
function shine(): THREE.BufferGeometry {
  const rows = [0.004, 0.015, 0.09].map((z) => Array.from({ length: 15 }, (_, k) => {
    const a = ((200 - (220 * k) / 14) * Math.PI) / 180;
    return [0.1135 * Math.cos(a), 0.1135 * Math.sin(a), z];
  }));
  // short enough to stay inside the slope of the visor at its lower ends
  const g = skin(rows.map((row, j) => row.map(([x, y, z]) => [x!, y!, j === 2 ? 0.02 + 0.07 * ((1 + y! / 0.1135) / 2) : z!])));
  return grey(g, (_x, _y, _z, i) => [0.16, 0.05, 0][Math.floor(i / 15)]!);
}

function figure(outlines: [number, number][][], head: [number, number]): THREE.BufferGeometry {
  const parts = [new THREE.CircleGeometry(0.0125, 12).translate(head[0], head[1], 0), ...outlines.map((o) => new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x, y)))))];
  const g = mergeGeometries(parts.map((q) => (q.deleteAttribute('uv'), q.deleteAttribute('normal'), q)))!;
  g.translate(0, 0, 0.0295);
  return grey(g, () => 0.95);
}

const standing = (): THREE.BufferGeometry => figure([
  [[-0.021, 0.036], [0.021, 0.036], [0.017, -0.012], [-0.017, -0.012]],
  [[-0.024, 0.034], [-0.021, 0.037], [-0.02, 0.03], [-0.03, -0.012], [-0.038, -0.01]], [[0.024, 0.034], [0.038, -0.01], [0.03, -0.012], [0.02, 0.03], [0.021, 0.037]],
  [[-0.016, -0.014], [-0.002, -0.014], [-0.004, -0.07], [-0.016, -0.07]], [[0.002, -0.014], [0.016, -0.014], [0.016, -0.07], [0.004, -0.07]],
], [0, 0.054]);
const walking = (): THREE.BufferGeometry => figure([
  [[-0.012, 0.036], [0.013, 0.036], [0.014, -0.01], [-0.013, -0.01]],
  [[-0.011, 0.034], [-0.008, 0.024], [-0.03, 0.0], [-0.038, 0.006]], [[0.012, 0.034], [0.036, 0.01], [0.03, 0.002], [0.01, 0.02]],
  [[-0.012, -0.008], [0.002, -0.01], [-0.02, -0.044], [-0.036, -0.068], [-0.045, -0.06], [-0.03, -0.036]], [[0.0, -0.01], [0.013, -0.008], [0.024, -0.036], [0.036, -0.066], [0.024, -0.07], [0.011, -0.04]],
], [0.004, 0.054]);

type Kind = 'round' | 'roundFar' | 'standing' | 'walking';
/** Metres within which one sees the prisms. */
const CLOSE = 18;

export class LampLook {
  readonly group = new THREE.Group();
  private kinds: Record<Kind, THREE.InstancedMesh>;

  constructor(private material: THREE.Material) {
    this.group.name = 'signal lamps';
    const shapes: Record<Kind, THREE.BufferGeometry> = { round: mergeGeometries([prisms(), shine()])!, roundFar: round(2, 14), standing: standing(), walking: walking() };
    this.kinds = Object.fromEntries(Object.entries(shapes).map(([kind, g]) => [kind, this.copies(kind, g, 32)])) as Record<Kind, THREE.InstancedMesh>;
  }

  private copies(kind: string, g: THREE.BufferGeometry, room: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(g, this.material, room);
    m.name = `signal lamps ${kind}`;
    m.count = 0;
    m.frustumCulled = m.matrixAutoUpdate = m.visible = false;
    m.userData.shadow = 'none';
    m.layers.set(LAYER_DETAIL);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(0));
    this.group.add(m);
    return m;
  }

  get drawn(): number {
    return Object.values(this.kinds).reduce((n, m) => n + m.count, 0);
  }

  begin(): void {
    for (const m of Object.values(this.kinds)) m.count = 0;
  }

  /** One lit lamp: which of the five, on which post, how far away. */
  put(lamp: number, at: THREE.Matrix4, colour: THREE.Color, metres: number): void {
    const kind: Kind = lamp === 3 ? 'standing' : lamp === 4 ? 'walking' : metres < CLOSE ? 'round' : 'roundFar';
    let m = this.kinds[kind];
    if (m.count === m.instanceMatrix.count) {
      const more = this.copies(kind, m.geometry, m.count * 2);
      for (let i = 0; i < m.count; i++) for (const k of ['instanceMatrix', 'instanceColor'] as const) more[k]!.copyAt(i, m[k]!, i);
      more.count = m.count;
      this.group.remove(m);
      m.dispose(); // the lists of the copies; shape and material stay
      m = this.kinds[kind] = more;
    }
    m.setMatrixAt(m.count, at);
    m.setColorAt(m.count++, colour);
  }

  end(): void {
    for (const m of Object.values(this.kinds)) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
    }
  }
}
