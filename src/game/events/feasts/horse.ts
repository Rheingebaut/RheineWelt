// A horse one can put into the scene: skin and joints of horse-shape.ts as one skinned mesh. `go` moves its feet with
// the way it is led; whoever rides or drives it sets `root`.
import * as THREE from 'three';
import { sculpt } from '../shared/sculpt';
import { tack as dressUp } from './tack';
import { horseSculpture, JOINTS, newPose, PIVOTS, STRIDE, walkPose, weightsAt, type Coat, type Tack } from './horse-shape';

/** Width of the skin's mesh, metres. */
const CELL = 0.025;
const made = new Map<string, THREE.BufferGeometry>();

function skinOf(coat: Coat, tack: Tack): THREE.BufferGeometry {
  const key = `${coat} ${tack}`;
  const was = made.get(key);
  if (was) return was;
  const s = sculpt(horseSculpture(coat, tack), CELL);
  const n = s.position.length / 3;
  const [index, weight] = [new Uint8Array(n * 4), new Float32Array(n * 4)];
  for (let i = 0; i < n; i++) {
    const w = weightsAt(s.position[i * 3]!, s.position[i * 3 + 1]!, s.position[i * 3 + 2]!);
    index.set(w.joints, i * 4);
    weight.set(w.shares, i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(s.color, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  g.setIndex(new THREE.BufferAttribute(s.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 1.9);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.6, 0, -1.8), new THREE.Vector3(0.6, 2.5, 1.5));
  made.set(key, g);
  return g;
}

/** Short hair and faint dapples over the skin, darker towards the hooves. Cloth gets the hair as its weave. */
const COAT = `
float hh(vec3 p) { return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.55); }
float hs(vec3 p) { vec3 f = fract(p); f = f * f * (3. - 2. * f); float a = 0.;
  for (int i = 0; i < 8; i++) { vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2); vec3 w = mix(1. - f, f, o); a += w.x * w.y * w.z * hh(p + o); } return a; }
float hair(vec3 p) {
  float strands = hs(p * vec3(170., 170., 45.));
  float spots = smoothstep(.42, .62, hs(p * 13.)) * .1;
  return (.86 + .2 * strands) * (1. - spots) * mix(.72, 1., smoothstep(.1, .75, p.y));
}`;

/** Also for clothes with joints (dress.ts): the same program for all of them. */
let coatMaterial: THREE.MeshStandardMaterial | null = null;
export const jointed = (): THREE.MeshStandardMaterial => (coatMaterial ??= coated('horse', 0.62, 0));
/** A material of its own values and the same program. Made afresh, not cloned: a clone loses what follows, and look.ts has laid its own over it by then. */
export const coated = (name: string, roughness: number, metalness: number): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  m.name = name;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${COAT}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= hair(vRest);');
  };
  m.customProgramCacheKey = () => 'feast horse';
  return m;
};

export class Horse {
  /** Origin on the ground under its middle, looking towards −z. */
  readonly root = new THREE.Group();
  /** Metres it has gone. */
  way: number;
  private bones = JOINTS.map(() => new THREE.Bone());
  private pose = newPose();
  /** Rings of the bit, in the frame of the resting horse; null without a saddle. */
  readonly bit: readonly [THREE.Vector3, THREE.Vector3] | null = null;
  private going = 0;
  private t: number;

  constructor(coat: Coat, tack: Tack, readonly seed = 0) {
    this.way = seed * STRIDE;
    this.t = seed * 9;
    const mesh = new THREE.SkinnedMesh(skinOf(coat, tack), jointed());
    mesh.name = `horse ${coat}`;
    mesh.userData.shadow = 'both';
    this.bones.forEach((b, j) => b.position.set(0, PIVOTS[j]![0], PIVOTS[j]![1]));
    this.root.add(mesh, ...this.bones);
    this.root.updateMatrixWorld(true);
    // bound where it stands: the joints lie side by side in it, none hangs on another
    mesh.bind(new THREE.Skeleton(this.bones, PIVOTS.map(([y, z]) => new THREE.Matrix4().makeTranslation(0, -y, -z))), new THREE.Matrix4());
    if (tack === 'saddle') {
      const { onHead, onBody, bit } = dressUp(mesh.geometry);
      this.bone('head').add(onHead);
      // the trunk's joint stands at 1.2 m
      onBody.position.set(0, -PIVOTS[0]![0], -PIVOTS[0]![1]);
      this.bone('body').add(onBody);
      this.bit = bit;
    }
    this.root.name = 'horse';
    this.step(0, 0);
  }

  /** `v` = m/s over ground. */
  step(dt: number, v: number): void {
    this.t += dt;
    this.way += v * dt;
    this.going += (Math.min(1, Math.abs(v) / 0.7) - this.going) * Math.min(1, dt * 4);
    walkPose(this.pose, this.way / STRIDE, this.going, this.t);
    this.write();
  }

  /** For a picture: in the middle of a step. */
  freeze(phase: number): void {
    this.going = 1;
    this.way = phase * STRIDE;
    this.step(0, 1);
  }

  /** The joint in the frame of `root`, for what is fastened to it. */
  bone(name: (typeof JOINTS)[number]): THREE.Bone {
    return this.bones[JOINTS.indexOf(name)]!;
  }

  private write(): void {
    const { list } = this.pose;
    this.bones.forEach((b, j) => {
      b.position.y = list[j * 3]!;
      b.position.z = list[j * 3 + 1]!;
      b.rotation.x = list[j * 3 + 2]!;
    });
  }

  drop(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose());
  }
}
