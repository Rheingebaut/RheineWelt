// Dressing for a still picture of the St Martin's evening, off while playing: the light of every lantern on faces, hands and
// ground, a tall fire with sparks, breath in the cold air, fallen leaves, and what stands about at such a fire.
// It builds shader programs of its own when it is switched on, which the playing game must never do.
import * as THREE from 'three';
import DEF from '@region/content/feasts/martin.json';
import { dark, NIGHT_EXPOSURE } from '../../../world/night/dark';
import { fireLight } from '../../../world/night/fire-light';
import type { Reveller } from '../shared/crowd';
import { Flames, type Flame } from './flames';
import { dice, Pieces, piecesMaterial } from './pieces';

/** Lights nearest to the camera, and how far each reaches, metres. */
const MOST = 72;
const REACH = 2.7;
const lamps = { fpAt: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, fpLight: { value: new THREE.Color(0, 0, 0) } };

/** Adds the lanterns' light to a lit material, after the way of `fireShader` (world/night/fire-light.ts). */
function lit(material: THREE.Material): void {
  if (material.userData.lanterns) return;
  material.userData.lanterns = true;
  const [before, key] = [material.onBeforeCompile.bind(material), material.customProgramCacheKey.bind(material)];
  material.onBeforeCompile = (s, r) => {
    before(s, r);
    Object.assign(s.uniforms, lamps);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 fpAt[${MOST}]; uniform vec3 fpLight;`).replace('#include <lights_fragment_maps>', `
#ifdef RE_Direct
for (int i = 0; i < ${MOST}; i++) {
  vec3 to = fpAt[i].xyz - geometryPosition; float far2 = dot(to, to);
  if (far2 < ${(REACH * REACH).toFixed(2)}) {
    float rim = 1. - far2 / ${(REACH * REACH).toFixed(2)};
    directLight.direction = normalize(to); directLight.visible = true;
    directLight.color = fpLight * fpAt[i].w * (rim * rim / (.12 + far2));
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}
#endif
#include <lights_fragment_maps>`);
  };
  material.customProgramCacheKey = () => `${key()} lanterns`;
  material.needsUpdate = true;
}

/** Things that stand about, in the frame x east, z south, the fire at the origin. */
function things(): THREE.Mesh {
  const p = new Pieces();
  const random = dice(5);
  // rope on iron posts round the fire
  const posts = Array.from({ length: 9 }, (_, i) => [Math.sin((i / 9) * 6.283) * 1.75, Math.cos((i / 9) * 6.283) * 1.45] as const);
  posts.forEach(([x, z], i) => {
    p.place(x, 0, z).rod([0, 0, 0], [0, 0.62, 0], 0.012, '#3b3d42').add(new THREE.TorusGeometry(0.022, 0.006, 5, 10), '#3b3d42', [0, 0.63, 0]);
    const [u, w] = posts[(i + 1) % 9]!;
    for (let k = 0; k < 8; k++) {
      const at = (t: number): number[] => [(u - x) * t, 0.6 - 0.36 * t * (1 - t), (w - z) * t];
      p.rod(at(k / 8), at((k + 1) / 8), 0.009, k % 2 ? '#c42b22' : '#e9e4da', 5);
    }
  });
  // split logs, a basket of kindling, two buckets of water, an extinguisher
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) p.place(2.35, 0, 0.5).rod([-0.3, 0.075 + r * 0.115, (i - (5 - r) / 2) * 0.135], [0.3 + 0.05 * random(), 0.075 + r * 0.115, (i - (5 - r) / 2) * 0.135], 0.064, ['#6b4a2e', '#7d5a38', '#573b25'][Math.floor(random() * 3)]!, 7).rod([0.3, 0.075 + r * 0.115, (i - (5 - r) / 2) * 0.135], [0.356, 0.075 + r * 0.115, (i - (5 - r) / 2) * 0.135], 0.058, '#c9a273', 7);
  for (const [x, z] of [[-1.95, 0.75], [-2.25, 0.5]] as const) p.place(x, 0, z).lathe([[0.1, 0.01], [0.145, 0.29], [0.152, 0.295]], '#8f959b').add(new THREE.CircleGeometry(0.135, 16).rotateX(-Math.PI / 2), '#1c2732', [0, 0.25, 0]).add(new THREE.TorusGeometry(0.145, 0.005, 5, 18, Math.PI), '#6c7177', [0, 0.29, 0], [1.2, 0, 0]);
  p.place(2.75, 0, 1.0).lathe([[0.001, 0.52], [0.05, 0.5], [0.075, 0.44], [0.078, 0.03], [0.07, 0]], '#b81d1a').rod([0, 0.52, 0], [0, 0.6, 0], 0.018, '#1a1a1c').rod([0, 0.56, 0], [0.09, 0.3, 0.06], 0.009, '#1a1a1c', 5);
  // loudspeaker on its stand with the cable over the ground
  p.place(-3.4, 0, 1.3, [0, 0.5, 0]).box(0.36, 0.56, 0.3, '#1b1c1f', [0, 1.75, 0]).add(new THREE.CircleGeometry(0.13, 20), '#34363b', [0, 1.67, -0.152], [0, Math.PI, 0]).add(new THREE.CircleGeometry(0.05, 16), '#34363b', [0, 1.9, -0.152], [0, Math.PI, 0]).rod([0, 0.5, 0], [0, 1.48, 0], 0.018, '#26272b');
  for (let i = 0; i < 3; i++) p.rod([0, 0.62, 0], [Math.sin(i * 2.094) * 0.42, 0.01, Math.cos(i * 2.094) * 0.42], 0.013, '#26272b');
  const cable = new THREE.CatmullRomCurve3([[0, 1.5, 0.1], [0.05, 0.4, 0.15], [0.2, 0.012, 0.3], [0.9, 0.012, 0.1], [1.6, 0.012, 0.5], [3, 0.012, 0.6]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  p.add(new THREE.TubeGeometry(cable, 40, 0.008, 5), '#161618');
  return p.mesh('photo things');
}

/** Fallen leaves of lime and plane, a little curled. */
function leaves(count: number, height: (x: number, z: number) => number): THREE.InstancedMesh {
  // lobed, with a stalk
  const edge = Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * 6.283; const r = 0.03 * (0.72 + 0.28 * Math.abs(Math.cos(a * 2.5))) * (1 + 0.1 * Math.sin(a * 13)); return new THREE.Vector2(Math.sin(a) * r, -Math.cos(a) * r); });
  edge.splice(15, 1, new THREE.Vector2(0.0015, 0.055), new THREE.Vector2(-0.0015, 0.055));
  const g = new THREE.ShapeGeometry(new THREE.Shape(edge)).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.75, 9 * p.getX(i) ** 2 + 0.003, p.getZ(i));
  const mesh = new THREE.InstancedMesh(new Pieces().add(g, '#a8702c').geometry(), piecesMaterial(), count);
  const random = dice(404);
  const [m, q, e, v, s] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3()];
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // they gather in drifts
    const [cx, cz] = [DEF.fire.x - 9 + 20 * random(), DEF.fire.z - 11 + 11 * random()];
    const drift = random() < 0.55 ? 0.5 : 2.6;
    const [x, z] = [cx + (random() - 0.5) * drift, Math.min(DEF.fire.z + 0.6, cz + (random() - 0.5) * drift)];
    q.setFromEuler(e.set((random() - 0.5) * 0.7, random() * 6.283, (random() - 0.5) * 0.7));
    mesh.setMatrixAt(i, m.compose(v.set(x, height(x, z) + 0.008, z), q, s.setScalar(0.6 + 0.8 * random())));
    mesh.setColorAt(i, tint.setHSL(0.05 + 0.07 * random(), 0.55, 0.25 + 0.4 * random()));
  }
  mesh.name = 'photo leaves';
  mesh.userData.shadow = 'receive';
  mesh.frustumCulled = false;
  return mesh;
}

function points(name: string, at: readonly number[], size: number, colour: THREE.Color, map: THREE.Texture | null, blending: THREE.Blending, opacity: number): THREE.Points {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color: colour, size, map, transparent: true, depthWrite: false, blending, opacity }));
  m.name = name;
  m.frustumCulled = false;
  m.renderOrder = 24;
  m.userData.shadow = 'none';
  return m;
}

function smudge(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const p = c.getContext('2d')!;
  const g = p.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.5)');
  g.addColorStop(0.5, 'rgba(255,255,255,.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  p.fillStyle = g;
  p.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class PhotoDressing {
  readonly root = new THREE.Group();
  private flames = new Flames(26, 'photo fire', 0.75);
  private sheets: Flame[] = [];

  constructor(crowd: readonly THREE.Object3D[], people: readonly Reveller[], height: (x: number, z: number) => number) {
    const f = DEF.fire;
    const y = height(f.x, f.z);
    const random = dice(31);
    this.root.name = 'photo dressing';
    const set = things();
    set.position.set(f.x, y, f.z);
    this.root.add(set, leaves(3400, height), this.flames.mesh);
    for (let i = 0; i < 24; i++) {
      const [a, r] = [random() * 6.283, 0.42 * Math.sqrt(random())];
      this.sheets.push({ x: f.x + Math.sin(a) * r, y: y + 0.12, z: f.z + Math.cos(a) * r, wide: 0.5 + 0.35 * random(), high: (1.75 - 2.1 * r) * (0.6 + 0.6 * random()), lean: 0.12 + 0.3 * random(), seed: random() * 9 });
    }
    // sparks: streaks that rise in a leaning column and scatter
    const sparks: number[] = [];
    for (let i = 0; i < 260; i++) {
      const h = 0.7 + 4.6 * random() ** 1.5;
      const [sx, sz] = [f.x + 0.22 * h + (random() - 0.5) * (0.35 + 0.42 * h), f.z + (random() - 0.5) * (0.35 + 0.42 * h)];
      const [dx, dy, dz] = [(random() - 0.4) * 0.05, 0.03 + 0.05 * random(), (random() - 0.5) * 0.05];
      sparks.push(sx, y + h, sz, sx + dx, y + h + dy * 1.3, sz + dz);
    }
    const open = 1 / (1 + (NIGHT_EXPOSURE - 1) * dark.open);
    const streaks = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sparks, 3)), new THREE.LineBasicMaterial({ color: new THREE.Color(5 * open, 1.5 * open, 0.25 * open), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    streaks.name = 'photo sparks';
    streaks.frustumCulled = false;
    streaks.renderOrder = 24;
    streaks.userData.shadow = 'none';
    this.root.add(streaks);
    const soft = smudge();
    const smoke: number[] = [];
    for (let i = 0; i < 260; i++) {
      const h = 1.5 + 6 * random();
      smoke.push(f.x + 0.3 * h + (random() - 0.5) * 0.4 * h, y + h, f.z + (random() - 0.5) * 0.4 * h);
    }
    this.root.add(points('photo smoke', smoke, 1.5, new THREE.Color(0.2, 0.12, 0.075).multiplyScalar(open), soft, THREE.NormalBlending, 0.032));
    // breath before every third mouth
    const breath: number[] = [];
    people.forEach((p, i) => {
      if (i % 3) return;
      const s = p.size ?? 1;
      for (let k = 0; k < 4; k++) breath.push(p.x - Math.sin(p.heading) * (0.17 + 0.05 * k), p.y + (1.57 + 0.018 * k) * s, p.z - Math.cos(p.heading) * (0.17 + 0.05 * k));
    });
    this.root.add(points('photo breath', breath, 0.2, new THREE.Color(0.55, 0.5, 0.45).multiplyScalar(open), soft, THREE.NormalBlending, 0.08));
    for (const o of crowd) o.traverse((m) => {
      const { material } = m as THREE.Mesh;
      for (const one of Array.isArray(material) ? material : material ? [material] : []) if ((one as THREE.MeshStandardMaterial).isMeshStandardMaterial) lit(one);
    });
    lit(piecesMaterial());
  }

  /** Before each picture: the lights nearest to the eye. `tips` = place and turn of the lanterns, `torches` their flames. */
  draw(dt: number, camera: THREE.Camera, tips: Float32Array, torches: readonly Flame[]): void {
    this.flames.update(dt, this.sheets);
    const f = DEF.fire;
    fireLight.set(f.x, this.sheets[0]!.y + 0.95, f.z, 0.85 * dark.value);
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const all: { x: number; y: number; z: number; w: number; far: number }[] = [];
    const add = (x: number, y: number, z: number, w: number): void => void all.push({ x, y, z, w, far: Math.hypot(x - eye.x, y - eye.y, z - eye.z) / w });
    for (let i = 0; i < tips.length; i += 4) if (tips[i + 1]! !== 0) add(tips[i]!, tips[i + 1]! - 0.3, tips[i + 2]!, 1);
    for (const t of torches) add(t.x, t.y + 0.14, t.z, 2.2);
    all.sort((a, b) => a.far - b.far);
    camera.updateMatrixWorld();
    const v = new THREE.Vector3();
    lamps.fpAt.value.forEach((to, i) => {
      const l = all[i];
      if (l) v.set(l.x, l.y, l.z).applyMatrix4(camera.matrixWorldInverse);
      to.set(l ? v.x : 0, l ? v.y : -999, l ? v.z : 0, l?.w ?? 0);
    });
    lamps.fpLight.value.setRGB(0.85, 0.4, 0.13).multiplyScalar(Math.min(1, dark.value * 1.6));
  }

  drop(): void {
    this.root.removeFromParent();
    this.flames.drop();
  }
}
