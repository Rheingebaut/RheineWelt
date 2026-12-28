// How the jet looks. Its airframe is taken over (public/vendor/ruhrside/jet, made by tools/vendor/jet_body.mjs; see CREDITS.md),
// drawn with the materials of the game's other aircraft; lamps, glow of the nozzle and the shadow are made here.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dataUrl } from '../../core/base';
import type { Car } from '../../player/car';
import { AIRFRAME, LAMPS, MOVED_BY, lit, type Controls, type Lamp } from '../../vendor/ruhrside/jet/airframe';
import type { Jet } from '../air/jet';
import { CarLens, CarMetal, whitePoints } from '../paint';
import { MAT, Sketch, groundShadow, paint } from '../sketch';
import { drawn, type VehicleView } from '../view';

const FILE = dataUrl('/vendor/ruhrside/jet/jet.glb');

interface Part {
  /** `body` or what the part is: `aileron`, `leg` … */
  part: string;
  material: string;
  geometry: THREE.BufferGeometry;
  at: THREE.Vector3;
  axis: THREE.Vector3;
  turn: number;
}
let parts: readonly Part[] | null = null;

/** The file's three mirrors on the windscreen bow are plain grey plates in black surrounds. No mirror of an aircraft shows
 *  anything here (switch `mirrors`), so they go. Middles x, y; metres. */
const PLATES: readonly (readonly [number, number])[] = [[-0.202, 2.861], [0, 2.915], [0.202, 2.861]];

function withoutPlates(g: THREE.BufferGeometry, at: THREE.Vector3): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const onPlate = (i: number): boolean => {
    const [x, y, z] = [p.getX(i) + at.x, p.getY(i) + at.y, p.getZ(i) + at.z];
    return z > -3.593 && z < -3.575 && PLATES.some(([px, py]) => Math.abs(x - px) < 0.06 && Math.abs(y - py) < 0.025);
  };
  const index = Array.from(g.index!.array);
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) if (![0, 1, 2].every((k) => onPlate(index[i + k]!))) kept.push(index[i]!, index[i + 1]!, index[i + 2]!);
  return kept.length < index.length ? g.setIndex(kept) : g;
}

/** From the bytes of the file. */
export async function readJet(bytes: ArrayBuffer): Promise<void> {
  const file = await new GLTFLoader().parseAsync(bytes, '');
  parts = file.scene.children.map((o) => {
    const mesh = o as THREE.Mesh;
    const extra = mesh.userData as { part?: string; axis?: [number, number, number]; turn?: number };
    return { part: extra.part ?? 'body', material: mesh.name.split('-')[1]!, geometry: withoutPlates(mesh.geometry, mesh.position), at: mesh.position.clone(), axis: new THREE.Vector3(...(extra.axis ?? [1, 0, 0])), turn: extra.turn ?? 0 };
  });
}

/** Before the first vehicle is made. Without the file a plain dart flies. */
export async function loadJet(): Promise<void> {
  try {
    const r = await fetch(FILE);
    if (!r.ok || (r.headers.get('content-type') ?? '').includes('html')) throw new Error(`status ${r.status}`);
    await readJet(await r.arrayBuffer());
  } catch (err) {
    console.warn('jet: no airframe in', FILE, err);
  }
}

// as the materials of cars from files are (vertex colours, both sides): no shader of their own
const matte = new CarMetal({ name: 'jet matte', vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
const metal = new CarMetal({ name: 'jet metal', vertexColors: true, roughness: 0.34, metalness: 0.85, side: THREE.DoubleSide });
const green = new CarLens({ color: 0x0f8a3c, roughness: 0.06, emissive: 0x19ff6a, emissiveIntensity: 0.12 });

/** One part of the file; paint gets points of its own, they are bent and scratched jet by jet. */
function mesh(p: Part, painted: THREE.Material): THREE.Mesh {
  const paintOn = p.material === 'paint';
  const look = paintOn ? painted : p.material === 'glass' ? MAT.glass : p.material === 'metal' ? metal : matte;
  const m = new THREE.Mesh(paintOn ? p.geometry.clone() : p.geometry, look);
  if (p.material === 'glass') m.renderOrder = 1;
  return m;
}

/** What flies without the file. */
function dart(s: Sketch, painted: THREE.Material): void {
  s.tube(painted, [0, 1.8, -7], [0, 1.8, 6.5], 0.15, 14, 0.8)
    .box(painted, [AIRFRAME.span * 2, 0.12, 2.2], [0, 1.7, 2], undefined, 0.05)
    .box(painted, [0.1, 2, 1.6], [0, 3, 5.2], undefined, 0.04);
  for (const w of [[-AIRFRAME.main.x, AIRFRAME.main.z], [AIRFRAME.main.x, AIRFRAME.main.z], [0, AIRFRAME.nose.z]] as const) s.drum(MAT.rubber, 0.3, 0.2, [w[0], 0.3, w[1]]).tube(MAT.dullSteel, [w[0], 0.3, w[1]], [w[0], 1.4, w[1]], 0.06);
}

const LAMP_LOOK: Readonly<Record<Lamp, THREE.Material>> = { red: MAT.lampRed, beacon: MAT.lampRed, green, strobe: MAT.lampWhite, landing: MAT.lampWhite, tail: MAT.lampWhite };

export function jetView(): VehicleView {
  const white = paint(0xffffff);
  white.side = THREE.DoubleSide;
  const body = new THREE.Group();
  body.name = 'jet';
  const moving: { node: THREE.Object3D; by: keyof Controls; axis: THREE.Vector3; turn: number }[] = [];
  const pivots = new Map<string, THREE.Group>();
  if (parts) {
    for (const p of parts) {
      if (p.part === 'body') {
        body.add(mesh(p, white));
        continue;
      }
      const key = p.at.toArray().join();
      let node = pivots.get(key);
      if (!node) {
        node = new THREE.Group();
        node.position.copy(p.at);
        pivots.set(key, node);
        body.add(node);
        moving.push({ node, by: MOVED_BY[p.part]!, axis: p.axis, turn: p.turn });
      }
      node.add(mesh(p, white));
    }
  } else {
    const s = new Sketch();
    dart(s, white);
    body.add(s.build('dart'));
  }
  const lamps = LAMPS.map(([x, y, z, kind]) => {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), LAMP_LOOK[kind]);
    whitePoints(ball.geometry);
    ball.position.set(x, y, z);
    ball.userData.shadow = 'none';
    body.add(ball);
    return { ball, kind };
  });
  // the same kind of material as the blur of a propeller: no shader of its own
  const fire = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(AIRFRAME.nozzle.r * 0.8, 3, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.5), fire);
  flame.position.set(...AIRFRAME.nozzle.at);
  flame.userData.shadow = 'none';
  flame.visible = false;
  body.add(flame);
  const ground = new THREE.Group();
  ground.add(groundShadow(9, 13));
  const now: Controls = { pitch: 0, roll: 0, yaw: 0, flaps: 0, folded: 0 };
  let time = 0;
  return drawn(
    { body, shadow: ground },
    {
      leanHeight: 0,
      animate(car: Car, dt: number) {
        const j = car as Jet;
        time += dt;
        const k = Math.min(1, dt * 6);
        const q = j.body.rotation();
        const w = j.body.angvel();
        // in the jet's own axes: how fast the nose rises and the right wing drops
        const own = new THREE.Vector3(w.x, w.y, w.z).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w).invert());
        now.pitch += (THREE.MathUtils.clamp(own.x * 2.5, -1, 1) - now.pitch) * k;
        now.roll += (THREE.MathUtils.clamp(own.z * 1.5, -1, 1) - now.roll) * k;
        now.yaw += (THREE.MathUtils.clamp(-own.y * 3, -1, 1) - now.yaw) * k;
        const slow = j.airborne() && j.forwardSpeed() < j.spec.rotate * 1.3;
        now.flaps += ((slow ? 1 : 0) - now.flaps) * Math.min(1, dt * 1.5);
        now.folded = j.folded;
        for (const m of moving) m.node.quaternion.setFromAxisAngle(m.axis, m.turn * now[m.by]);
        for (const l of lamps) l.ball.visible = j.prop > 0.05 ? lit(l.kind, time) : l.kind !== 'strobe' && l.kind !== 'beacon';
        const burn = j.prop * THREE.MathUtils.clamp((j.lever - 0.55) / 0.45, 0, 1);
        flame.visible = burn > 0.01;
        fire.opacity = 0.55 * burn;
        flame.scale.set(1, 1, burn * (0.9 + 0.1 * Math.sin(time * 47)));
        ground.quaternion.copy(body.parent!.quaternion).invert();
        ground.position.set(0, -j.height, 0).applyQuaternion(ground.quaternion);
        ground.visible = j.height < 40;
      },
    },
  );
}
