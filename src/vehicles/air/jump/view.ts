// The jump in the picture: canopy, pack, cloth on the ground and the way he holds himself are taken over from ruhrside.com
// (src/vendor/ruhrside/parachute/). Here they are put on the game's own figure.
import * as THREE from 'three';
import { Canopy, type Hands } from '../../../vendor/ruhrside/parachute/canopy';
import { Diver, bendLeg } from '../../../vendor/ruhrside/parachute/pose';
import type { Floor } from '../../../vendor/ruhrside/parachute/wing';
import { Joints } from './joints';
import type { Jump } from './jump';

/** Of a figure without joints: height of its hips. */
const HIPS = 0.93;
const SPINE = [['Spine', 0.3], ['Spine1', 0.35], ['Spine2', 0.35]] as const;
/** Their body looks along +z, the game's along −z. */
const ROUND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const TURNED = new THREE.Matrix4().makeRotationFromQuaternion(ROUND);
const LEFT = new THREE.Vector3(-1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

class JumpPose extends Joints {
  private way = new THREE.Vector3();
  private leg: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
  private by = new THREE.Quaternion();
  private chest: { bone: THREE.Object3D; bind: THREE.Matrix4 } | null = null;

  constructor(private diver: Diver) {
    super(['Spine', 'Spine1', 'Spine2', 'Neck', 'Head']);
  }

  /** His joints; runs whenever the clips have moved them. */
  lay(figure: THREE.Group): void {
    if (!this.settle(figure)) return;
    const { held } = this.diver;
    figure.updateWorldMatrix(true, true);
    for (const [name, share] of SPINE) this.rotate(figure, name, this.by.setFromAxisAngle(LEFT, held.bend * share));
    for (const [name, share] of [['Neck', 0.4], ['Head', 0.6]] as const) {
      this.rotate(figure, name, this.by.setFromAxisAngle(UP, held.look * share).multiply(new THREE.Quaternion().setFromAxisAngle(LEFT, -held.nod * share)));
    }
    (['L', 'R'] as const).forEach((side, i) => {
      const n = i as 0 | 1;
      const to = (v: THREE.Vector3): THREE.Vector3 => this.way.set(-v.x, v.y, -v.z);
      this.point(figure, `${side}_UpperArm`, `${side}_Forearm`, to(held.upper[n]));
      this.point(figure, `${side}_Forearm`, `${side}_Hand`, to(held.fore[n]));
      bendLeg(held.foot[n], held.knee[n], this.between(`${side}_Thigh`, `${side}_Calf`), this.between(`${side}_Calf`, `${side}_Foot`), this.leg);
      this.point(figure, `${side}_Thigh`, `${side}_Calf`, to(this.leg[0]));
      this.point(figure, `${side}_Calf`, `${side}_Foot`, to(this.leg[1]));
      this.rotate(figure, `${side}_Foot`, this.by.setFromAxisAngle(LEFT, held.toes[n]));
    });
  }

  /** Height of his hips when he stands. */
  hips(figure: THREE.Group): number {
    return this.settle(figure) ? this.between('L_Thigh', 'L_Calf') + this.between('L_Calf', 'L_Foot') + 0.1 : HIPS;
  }

  /** Where the pack is: on his chest bone, as the figure was drawn standing. */
  back(figure: THREE.Group, out: THREE.Matrix4): void {
    if (!this.chest) figure.traverse((o) => {
      const { skeleton } = o as THREE.SkinnedMesh;
      const n = skeleton?.bones.findIndex((b) => b.name === 'Spine2') ?? -1;
      if (!this.chest && n >= 0) this.chest = { bone: skeleton.bones[n]!, bind: skeleton.boneInverses[n]!.clone().multiply(TURNED) };
    });
    if (this.chest) out.multiplyMatrices(this.chest.bone.matrixWorld, this.chest.bind);
    else out.multiplyMatrices(figure.matrixWorld, TURNED);
  }

  /** The palms, in the world. */
  hands(figure: THREE.Group): Hands {
    const palm = (side: 'L' | 'R'): THREE.Vector3 => {
      const [elbow, hand] = [this.bone(`${side}_Forearm`), this.bone(`${side}_Hand`)];
      if (!elbow || !hand) return new THREE.Vector3(side === 'L' ? -0.25 : 0.25, 1.9, -0.15).applyMatrix4(figure.matrixWorld);
      const at = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld);
      return at.addScaledVector(this.way.setFromMatrixPosition(elbow.matrixWorld).sub(at).normalize(), -0.08);
    };
    return { left: palm('L'), right: palm('R') };
  }

  override release(): void {
    super.release();
    this.chest = null;
  }
}

export class JumpView {
  readonly parachute: Canopy;
  private diver = new Diver();
  private pose = new JumpPose(this.diver);
  private figure: THREE.Group | null = null;

  constructor(scene: THREE.Object3D) {
    this.parachute = new Canopy(scene);
  }

  begin(): void {
    this.diver.reset();
    this.parachute.wear();
  }

  /** The figure and the wing, once per picture; `look`: heading of the camera. */
  draw(figure: THREE.Group, dt: number, jump: Jump, look: number): void {
    const { fall } = jump;
    const { x, y, z } = figure.position;
    this.figure = figure;
    const gaze = Math.atan2(Math.sin(look - fall.heading), Math.cos(look - fall.heading));
    const held = this.diver.pose(dt, fall, fall.goes, gaze);
    this.diver.stand(figure.position, x, y, z, this.pose.hips(figure));
    figure.quaternion.copy(held.turn).multiply(ROUND);
    this.parachute.fly(dt, fall, x, y, z, this.diver);
    this.strings(figure);
  }

  /** His joints, whenever the clips have moved them; the lines follow his hands. */
  lay(person: THREE.Object3D): void {
    this.pose.lay(person as THREE.Group);
    this.strings(person as THREE.Group);
  }

  private strings(figure: THREE.Group): void {
    figure.updateWorldMatrix(true, true);
    this.pose.back(figure, this.parachute.back);
    this.parachute.string(this.pose.hands(figure));
  }

  landed(jump: Jump | null, at: { x: number; y: number; z: number }, floor: Floor): void {
    this.pose.release();
    if (jump) this.parachute.land(jump.fall, at.x, at.y, at.z, floor);
    else this.parachute.hide();
  }

  /** The cloth comes down and lies there for a while. */
  update(dt: number, me: { x: number; y: number; z: number }, away: boolean): void {
    if (this.parachute.state !== 'lies') return;
    if (this.figure && !away) {
      this.figure.updateWorldMatrix(true, true);
      this.pose.back(this.figure, this.parachute.back);
    }
    this.parachute.update(dt, me, away);
  }
}
