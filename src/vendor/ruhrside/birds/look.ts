// Draws the birds in one call, with the shape and the plumage from ruhrside.com. Light, haze and shadow are the game's.
import * as THREE from 'three';
import { drawOnce } from '../once';
import type { FlyingBird } from './flock';
import { BIRD_SHAPE, PLUMAGE } from './shaders';
import { HIP, LOOKS, PARTS, PART_AT, birdShape } from './shape';

const VARYINGS = /* glsl */ `
varying vec3 vBird, vBar, vTip, vRest;
varying vec4 vSkin;
varying vec2 vLook;
`;

function materials(): [THREE.MeshStandardMaterial, THREE.MeshDepthMaterial] {
  const own = {
    uWing: { value: LOOKS.map(([, wide]) => wide) },
    uLook: { value: LOOKS.flatMap(([colours]) => colours.map((c) => new THREE.Color(`#${c}`))) },
  };
  const look = new THREE.MeshStandardMaterial({ name: 'birds', roughness: 0.75, side: THREE.DoubleSide });
  look.customProgramCacheKey = () => 'bird';
  look.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${BIRD_SHAPE}\nuniform vec3 uLook[${LOOKS.length * PARTS}];${VARYINGS}`)
      .replace('#include <beginnormal_vertex>', 'beat = aPose.y; tips = aKind.w;\nvec3 objectNormal = normalize(birdAt(normal, aSpreadN, true));')
      .replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = birdAt(position, aSpread, false);
int row = int(aKind.x + 0.5) * ${PARTS};
vBird = uLook[row + (aInfo.x > 2.5 ? ${PART_AT.tail} : min(int(aInfo.w + 0.5), ${PARTS - 1}))];
vBar = uLook[row + ${PART_AT.bar}]; vTip = uLook[row + (aInfo.x > 2.5 ? ${PART_AT.tailTip} : ${PART_AT.tip})];
vLook = vec2(aKind.x, aPose.x); vRest = position;
vSkin = vec4(aInfo.w > ${PARTS - 0.5} ? 5.0 : aInfo.x < 0.5 && int(aInfo.w + 0.5) == ${PART_AT.beak} ? 4.0 : aInfo.x, aGrid, aInfo.y);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>${VARYINGS}${PLUMAGE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat gloss;\ndiffuseColor.rgb *= plumage(normalize(vViewPosition), normalize(vNormal), gloss);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gloss;');
  };
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  depth.customProgramCacheKey = () => 'bird-depth';
  depth.onBeforeCompile = (s) => {
    s.uniforms['uWing'] = own.uWing;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BIRD_SHAPE}`).replace('#include <begin_vertex>', 'beat = aPose.y; tips = aKind.w;\nvec3 transformed = birdAt(position, aSpread, false);');
  };
  return [look, depth];
}

export class BirdPicture {
  readonly mesh: THREE.InstancedMesh;
  private pose: THREE.InstancedBufferAttribute;
  private kind: THREE.InstancedBufferAttribute;
  private m = new THREE.Matrix4();
  private at = new THREE.Vector3();
  private size = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(scene: THREE.Object3D, readonly most: number) {
    const shape = birdShape();
    const [look, depth] = materials();
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('aPose', this.pose).setAttribute('aKind', this.kind);
    const make = (n: number): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(shape, look, n);
      m.customDepthMaterial = depth;
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      return m;
    };
    this.mesh = make(most);
    this.mesh.name = 'startled birds';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.visible = false;
    scene.add(this.mesh);
    const first = make(1);
    first.setMatrixAt(0, this.m);
    drawOnce(scene, first);
  }

  draw(birds: Iterable<FlyingBird>): void {
    let n = 0;
    for (const b of birds) {
      if (b.hidden || n >= this.most || !Number.isFinite(b.x + b.y + b.z + b.h)) continue;
      // soles on the ground: the shape is built round its hips
      this.m.compose(this.at.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(-b.pitch, b.h, b.bank)), this.size.setScalar(b.size));
      this.mesh.setMatrixAt(n, this.m);
      this.pose.setXYZW(n, b.spread, b.flap, b.stance, b.peck);
      this.kind.setXYZW(n, b.look, b.bob, b.step, b.tips);
      n++;
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    for (const a of [this.mesh.instanceMatrix, this.pose, this.kind]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
export { HIP };
