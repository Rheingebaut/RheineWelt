// Clothes made to measure: a second skin over a figure of the people pack. It takes the figure's own body, a little larger
// and in other colours, and adds shells and strips that hang on the same joints. So any figure can be a Roman or a beggar.
import * as THREE from 'three';
import { toLinear } from '../shared/sculpt';

type V3 = readonly [number, number, number];
type Share = readonly (readonly [string, number])[];
/** What a corner of the body gets: a colour and how far it stands off the body; null = the body shows. */
export type Cloth = (joint: string, at: THREE.Vector3, along: number) => { paint: string; off: number } | null;

export class Tailor {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private i: number[] = [];
  private w: number[] = [];
  /** Joints in the resting figure. */
  readonly rest = new Map<string, THREE.Vector3>();
  private number = new Map<string, number>();

  constructor(readonly body: THREE.SkinnedMesh) {
    body.skeleton.bones.forEach((b, i) => {
      this.number.set(b.name, i);
      this.rest.set(b.name, new THREE.Vector3().setFromMatrixPosition(body.skeleton.boneInverses[i]!.clone().invert()));
    });
  }

  /** The body's corners at rest with their strongest joint. */
  corners(): { at: THREE.Vector3; joint: string }[] {
    const g = this.body.geometry;
    const [p, j, w] = [g.getAttribute('position'), g.getAttribute('skinIndex'), g.getAttribute('skinWeight')];
    const names = this.body.skeleton.bones.map((b) => b.name);
    return Array.from({ length: p.count }, (_, i) => {
      let best = 0;
      for (let k = 1; k < 4; k++) if (w.getComponent(i, k) > w.getComponent(i, best)) best = k;
      return { at: new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(this.body.bindMatrix), joint: names[j.getComponent(i, best)]! };
    });
  }

  /** The body itself in other colours. `along` runs 0..1 down the bone of a limb. */
  over(cloth: Cloth): this {
    const g = this.body.geometry;
    const next: Record<string, string> = { UpperArm: 'Forearm', Forearm: 'Hand', Thigh: 'Calf', Calf: 'Foot' };
    const all = this.corners().map((q) => {
      const [side, limb] = [q.joint.slice(0, 2), q.joint.slice(2)];
      let along = 0;
      if (next[limb]) {
        const [a, b] = [this.rest.get(q.joint)!, this.rest.get(side + next[limb])!];
        const d = b.clone().sub(a);
        along = Math.min(1, Math.max(0, q.at.clone().sub(a).dot(d) / d.lengthSq()));
      }
      return { ...q, cloth: cloth(limb && /^[LR]_/.test(side) ? limb : q.joint, q.at, along) };
    });
    const [n, j, w] = [g.getAttribute('normal'), g.getAttribute('skinIndex'), g.getAttribute('skinWeight')];
    const v = new THREE.Vector3();
    const count = g.index?.count ?? all.length;
    for (let t = 0; t < count; t += 3) {
      const three = [0, 1, 2].map((k) => g.index?.getX(t + k) ?? t + k);
      if (three.some((i) => !all[i]!.cloth)) continue;
      for (const i of three) {
        const { at, cloth: c } = all[i]!;
        v.fromBufferAttribute(n, i).normalize();
        this.p.push(at.x + v.x * c!.off, at.y + v.y * c!.off, at.z + v.z * c!.off);
        this.n.push(v.x, v.y, v.z);
        this.c.push(...toLinear(c!.paint));
        for (let k = 0; k < 4; k++) this.i.push(j.getComponent(i, k)), this.w.push(w.getComponent(i, k));
      }
    }
    return this;
  }

  /** Anything else, given in the frame of the resting figure; `hangs` says on which joints. */
  add(g: THREE.BufferGeometry, paint: string | ((at: THREE.Vector3) => string), hangs: (at: THREE.Vector3) => Share, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]): this {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size));
    const flat = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m);
    const [p, n] = [flat.getAttribute('position'), flat.getAttribute('normal')];
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      this.p.push(v.x, v.y, v.z);
      this.n.push(n.getX(i), n.getY(i), n.getZ(i));
      this.c.push(...toLinear(typeof paint === 'string' ? paint : paint(v)));
      const share = hangs(v);
      for (let k = 0; k < 4; k++) this.i.push(share[k] ? this.number.get(share[k]![0]) ?? 0 : 0), this.w.push(share[k]?.[1] ?? 0);
    }
    return this;
  }

  done(material: THREE.Material, name: string): THREE.SkinnedMesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.i, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.w, 4));
    const mesh = new THREE.SkinnedMesh(g, material);
    mesh.name = name;
    mesh.userData.shadow = 'both';
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2);
    mesh.bind(this.body.skeleton, new THREE.Matrix4());
    return mesh;
  }
}

/** The part of a figure that is its body, without head and hair. */
export function bodyOf(person: THREE.Object3D): THREE.SkinnedMesh | null {
  let best: THREE.SkinnedMesh | null = null;
  person.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || m.userData.suit) return;
    const size = (x: THREE.SkinnedMesh): number => {
      let low = Infinity;
      const p = x.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i += 7) low = Math.min(low, p.getY(i));
      return low;
    };
    if (!best || size(m) < size(best)) best = m;
  });
  return best;
}

/** Puts clothes on whatever body of a person is shown, once per body (near and far have one each). */
export class Wardrobe {
  private done = new WeakSet<THREE.Object3D>();
  constructor(private make: (t: () => Tailor) => THREE.SkinnedMesh[]) {}

  fit(person: THREE.Object3D): void {
    const shown = person.children[0];
    if (!shown || this.done.has(shown)) return;
    const body = bodyOf(shown);
    if (!body) return;
    this.done.add(shown);
    for (const m of this.make(() => new Tailor(body))) {
      m.userData.suit = true;
      body.parent!.add(m);
      m.position.copy(body.position);
      m.quaternion.copy(body.quaternion);
      m.scale.copy(body.scale);
    }
  }
}

const bump = (x: number, y: number, r: number, s: number): number => Math.exp(-(x * x) / (r * r) - (y * y) / (s * s));

/** Breastplate, kilt of leather strips, tunic, bracers, boots, neckerchief and crested helmet. */
export function officer(tailor: () => Tailor, cloth: THREE.Material, metal: THREE.Material): THREE.SkinnedMesh[] {
  const [RED, BROWN, STRAP, GOLD, BRONZE, SKIN] = ['#8d1518', '#4a2b1a', '#6a3d20', '#d9ab4c', '#a87a34', '#b98363'];
  const soft = tailor();
  const hard = tailor();
  const { rest } = soft;
  soft.over((joint, at, along) => {
    if (/Head|Hand|Finger|Neck/.test(joint)) return null;
    if (joint === 'Forearm') return along > 0.42 ? { paint: along > 0.9 || along < 0.5 ? GOLD : BROWN, off: 0.011 } : { paint: SKIN, off: 0.003 };
    if (joint === 'Calf') return { paint: along < 0.3 ? SKIN : along < 0.38 ? STRAP : BROWN, off: along < 0.3 ? 0.003 : 0.012 };
    if (/Foot|Toe/.test(joint)) return { paint: at.y < 0.022 ? '#1d130d' : BROWN, off: 0.007 };
    if (joint === 'Thigh') return { paint: '#6d1315', off: 0.006 };
    return { paint: RED, off: 0.007 };
  });

  // how wide the trunk is at each height
  const trunk = soft.corners().filter((q) => /Spine|Pelvis|Clavicle/.test(q.joint));
  const girth = (y: number): { x: number; front: number; back: number } => {
    const near = trunk.filter((q) => Math.abs(q.at.y - y) < 0.045 && Math.abs(q.at.x) < 0.21);
    const max = (f: (q: THREE.Vector3) => number, least: number): number => near.reduce((m, q) => Math.max(m, f(q.at)), least);
    return { x: max((q) => Math.abs(q.x), 0.13), front: max((q) => -q.z, 0.09), back: max((q) => q.z, 0.09) };
  };
  const [low, high] = [rest.get('Spine')!.y - 0.045, rest.get('Neck')!.y - 0.045];
  const onSpine = (at: THREE.Vector3): Share => {
    const steps = ['Pelvis', 'Spine', 'Spine1', 'Spine2'];
    const heights = steps.map((s) => rest.get(s)?.y ?? 0);
    let k = 0;
    while (k < 2 && at.y > heights[k + 1]!) k++;
    const t = Math.min(1, Math.max(0, (at.y - heights[k]!) / (heights[k + 1]! - heights[k]!)));
    return [[steps[k]!, 1 - t], [steps[k + 1]!, t]];
  };
  const [ROWS, ROUND] = [22, 48];
  const [points, index]: [number[], number[]] = [[], []];
  for (let j = 0; j <= ROWS; j++) {
    const v = j / ROWS;
    const y = low + (high - low) * v;
    const g = girth(Math.min(y, high - 0.09));
    // towards the neck it closes over the shoulders
    const close = Math.max(0, (v - 0.8) / 0.2);
    for (let i = 0; i <= ROUND; i++) {
      const a = (i / ROUND) * 2 * Math.PI;
      const [s, c] = [Math.sin(a), Math.cos(a)]; // c > 0 = front
      const x = Math.sign(s) * Math.abs(s) ** 0.86 * (g.x * 0.93 + 0.016) * (1 - 0.42 * close ** 1.5);
      const front = c > 0;
      let z = Math.sign(c) * Math.abs(c) ** 0.86 * ((front ? g.front : g.back) + 0.014) * (1 - 0.3 * close ** 2);
      if (front) {
        const up = y - low;
        const muscles = 0.02 * (bump(Math.abs(x) - 0.072, up - 0.3, 0.062, 0.05) + 0.4 * bump(Math.abs(x) - 0.036, up - 0.2, 0.03, 0.026) + 0.4 * bump(Math.abs(x) - 0.036, up - 0.13, 0.03, 0.026) + 0.35 * bump(Math.abs(x) - 0.036, up - 0.065, 0.03, 0.026)) - 0.006 * bump(x, up - 0.18, 0.008, 0.16);
        z += muscles;
      }
      points.push(x, y, -z);
      if (i < ROUND && j < ROWS) {
        const k = j * (ROUND + 1) + i;
        index.push(k, k + ROUND + 1, k + 1, k + 1, k + ROUND + 1, k + ROUND + 2);
      }
    }
  }
  const plate = new THREE.BufferGeometry();
  plate.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  plate.setIndex(index);
  plate.computeVertexNormals();
  // which way round the faces look is easier seen than thought: outwards
  if (plate.getAttribute('normal').getZ(ROUND + 1) * -1 < 0) {
    plate.setIndex(index.map((_, i) => index[i - (i % 3) + (2 - (i % 3))]!));
    plate.computeVertexNormals();
  }
  hard.add(plate, (at) => (at.y < low + 0.022 || at.y > high - 0.018 ? GOLD : BRONZE), onSpine);
  // shoulder straps
  for (const k of [-1, 1]) hard.add(new THREE.TorusGeometry(0.105, 0.021, 6, 12, Math.PI), GOLD, () => [['Spine2', 1]], [k * 0.115, high - 0.045, 0.005], [0, Math.PI / 2, 0], [1, 0.85, 1.6]);
  // the officer's sash round the waist
  const waist = girth(low + 0.13);
  soft.add(new THREE.TorusGeometry(1, 0.13, 6, 30), RED, onSpine, [0, low + 0.125, 0], [Math.PI / 2, 0, 0], [waist.x * 0.93 + 0.026, (waist.front + waist.back) / 2 + 0.026, 0.16]);

  // the kilt: strips from the lower rim, the front ones lie on the thighs
  const hip = girth(low);
  for (const [layer, count, long] of [[0, 20, 0.27], [1, 20, 0.2]] as const) for (let i = 0; i < count; i++) {
    const a = ((i + layer * 0.5) / count) * 2 * Math.PI;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const r = [(hip.x * 0.96 + 0.018 + layer * 0.008) * s, -((c > 0 ? hip.front : hip.back) + 0.014 + layer * 0.008) * c] as const;
    const strip = new THREE.BoxGeometry(0.052, long, 0.007, 1, 5, 1).translate(0, -long / 2, 0);
    const leg = `${r[0] < 0 ? 'L' : 'R'}_Thigh`;
    const share = (at: THREE.Vector3): Share => {
      const t = Math.min(1, Math.max(0, (low + 0.01 - at.y) / 0.14)) * (0.35 + 0.65 * Math.max(0, c * 0.6 + Math.abs(s) * 0.6));
      return [['Pelvis', 1 - t], [leg, t]];
    };
    soft.add(strip, (at) => (at.y < low + 0.02 - long + 0.03 ? GOLD : layer ? STRAP : '#7c4a28'), share, [r[0], low + 0.02, r[1]], [c * 0.16, Math.PI - a, 0]);
  }
  // short strips over the shoulders
  for (const k of ['L', 'R']) {
    const [a, b] = [rest.get(`${k}_UpperArm`)!, rest.get(`${k}_Forearm`)!];
    const way = b.clone().sub(a).normalize();
    const side = new THREE.Vector3(0, 0, 1);
    const up = side.clone().cross(way).normalize().multiplyScalar(k === 'L' ? -1 : 1);
    if (up.y < 0) up.negate();
    for (let i = 0; i < 9; i++) {
      const t = ((i / 8) * 2 - 1) * 1.75;
      const out = up.clone().multiplyScalar(Math.cos(t)).addScaledVector(side, Math.sin(t));
      const m = new THREE.Matrix4().makeBasis(out.clone().cross(way), way.clone().negate(), out.clone()).setPosition(a.clone().addScaledVector(way, -0.005).addScaledVector(out, 0.077));
      const strip = new THREE.BoxGeometry(0.036, 0.13, 0.006).translate(0, -0.065, 0).applyMatrix4(m);
      soft.add(strip, (at) => (at.clone().sub(a).dot(way) > 0.1 ? GOLD : STRAP), () => [[`${k}_UpperArm`, 1]]);
    }
  }
  // neckerchief
  const neck = rest.get('Neck')!;
  soft.add(new THREE.TorusGeometry(0.078, 0.027, 7, 20), '#a8231f', () => [['Spine2', 0.5], ['Neck', 0.5]], [0, neck.y - 0.012, neck.z + 0.002], [Math.PI / 2 - 0.25, 0, 0], [1, 1.02, 1]);

  // helmet
  const head = rest.get('Head')!;
  const on = (): Share => [['Head', 1]];
  const [hx, hy, hz] = [head.x, head.y + 0.012, head.z + 0.004];
  const lathe = (list: readonly (readonly [number, number])[], n = 28): THREE.BufferGeometry => new THREE.LatheGeometry(list.map(([x, y]) => new THREE.Vector2(x, y)), n);
  hard.add(lathe([[0.134, 0.106], [0.125, 0.116], [0.122, 0.152], [0.108, 0.205], [0.082, 0.242], [0.045, 0.263], [0.001, 0.27]]), BRONZE, on, [hx, hy, hz], [0, 0, 0], [0.92, 1, 1.1]);
  hard.add(new THREE.TorusGeometry(0.126, 0.007, 6, 30), GOLD, on, [hx, hy + 0.122, hz], [Math.PI / 2, 0, 0], [0.93, 1.1, 1]);
  hard.add(new THREE.CylinderGeometry(0.128, 0.163, 0.016, 20, 1, false, Math.PI * 0.7, Math.PI * 0.6), GOLD, on, [hx, hy + 0.128, hz - 0.004], [0.1, 0, 0], [0.92, 1, 1.12]);
  hard.add(new THREE.CylinderGeometry(0.124, 0.168, 0.075, 20, 1, true, -Math.PI * 0.4, Math.PI * 0.8), BRONZE, on, [hx, hy + 0.074, hz + 0.004], [0, 0, 0], [0.92, 1, 1.06]);
  const cheek = new THREE.Shape([[-0.052, 0.115], [0.02, 0.115], [0.03, 0.06], [0.056, 0.02], [0.04, -0.03], [0.008, -0.03], [-0.03, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const k of [-1, 1]) hard.add(new THREE.ExtrudeGeometry(cheek, { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 1 }), BRONZE, on, [hx + k * 0.103, hy + 0.004, hz - 0.01], [0, Math.PI / 2, k * 0.13]);
  // crest of horsehair, from the brow to the nape: thin blades side by side
  hard.add(new THREE.TorusGeometry(0.124, 0.011, 5, 24, 2.5), GOLD, on, [hx, hy + 0.146, hz], [0, Math.PI / 2, 0.42], [1.12, 1.06, 1]);
  for (let i = 0; i <= 74; i++) {
    const a = -1.12 + (i / 74) * 2.65; // from the front over the top
    const long = 0.085 + 0.012 * Math.sin(i * 2.4) + 0.012 * Math.sin((i / 74) * Math.PI);
    const r = 0.13 + long / 2;
    soft.add(new THREE.BoxGeometry(0.034 - 0.006 * (i % 3), long, 0.0125), i % 4 === 0 ? '#7c0d12' : i % 4 === 2 ? '#c4232a' : '#a5151b', on, [hx, hy + 0.146 + Math.cos(a) * r * 1.03, hz + Math.sin(a) * r * 1.1], [a, 0, 0.05 * Math.sin(i * 5.1)]);
  }
  return [soft.done(cloth, 'officer cloth'), hard.done(metal, 'officer armour')];
}

/** Rags in browns and greys over whatever he wears, a hood round the neck. */
export function beggar(tailor: () => Tailor, cloth: THREE.Material): THREE.SkinnedMesh[] {
  const t = tailor();
  const rags = ['#4b3b2b', '#5a4a38', '#3f342a', '#635240', '#4a4238'];
  t.over((joint, at, along) => {
    if (/Head|Hand|Finger|Neck/.test(joint)) return null;
    const patch = rags[Math.abs(Math.floor(Math.sin(Math.floor(at.x * 11) * 3.7 + Math.floor(at.y * 9) * 5.3 + Math.floor(at.z * 8)) * 40)) % rags.length]!;
    if (joint === 'Calf') return { paint: along > 0.55 ? '#8f8672' : patch, off: 0.01 };
    if (/Foot|Toe/.test(joint)) return { paint: '#8f8672', off: 0.012 };
    return { paint: patch, off: 0.012 };
  });
  const neck = t.rest.get('Neck')!;
  t.add(new THREE.TorusGeometry(0.105, 0.048, 7, 18), '#5a4a38', () => [['Spine2', 0.8], ['Neck', 0.2]], [0, neck.y - 0.02, neck.z + 0.015], [Math.PI / 2 - 0.3, 0, 0], [1.1, 1, 1]);
  // the hood, open to the front
  const head = t.rest.get('Head')!;
  const hood = new THREE.SphereGeometry(0.135, 18, 12, -Math.PI * 0.18, Math.PI * 1.36, 0, Math.PI * 0.78);
  const inside = hood.clone().scale(0.97, 0.97, 0.97);
  inside.setIndex(Array.from(inside.index!.array).reverse());
  for (const [g, paint] of [[hood, '#54442f'], [inside, '#2c241a']] as const) t.add(g, paint, () => [['Head', 1]], [head.x, head.y + 0.115, head.z + 0.004], [0.12, 0, 0], [0.92, 1.12, 1.12]);
  return [t.done(cloth, 'beggar cloth')];
}
