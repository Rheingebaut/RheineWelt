// Turns arms and legs of the figure where a pose wants them, on top of the recorded movement: there is none for falling and
// hanging. A figure without these joints (the placeholder) stays as it is.
import * as THREE from 'three';

interface Joint {
  bone: THREE.Object3D;
  /** As the movement left it, and as it was turned here. */
  raw: THREE.Quaternion;
  posed: THREE.Quaternion;
}

export class Joints {
  private joints = new Map<string, Joint>();
  private root: THREE.Object3D | null = null;
  private v = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private p = new THREE.Quaternion();

  /** `more`: joints besides those of arms and legs. */
  constructor(private more: readonly string[] = []) {}

  /** Finds the joints of this figure; false when it has none. */
  protected settle(figure: THREE.Group): boolean {
    if (this.root !== figure.children[0]) this.find(figure);
    return this.joints.size > 0;
  }

  /** Gives the joints back to the recorded movement. */
  release(): void {
    for (const j of this.joints.values()) if (j.bone.quaternion.equals(j.posed)) j.bone.quaternion.copy(j.raw);
    this.joints.clear();
    this.root = null;
  }

  private find(figure: THREE.Group): void {
    this.release();
    this.root = figure.children[0] ?? null;
    for (const name of ['L_UpperArm', 'L_Forearm', 'L_Hand', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'R_Thigh', 'R_Calf', 'R_Foot', ...this.more]) {
      const bone = figure.getObjectByName(name);
      if (bone) this.joints.set(name, { bone, raw: bone.quaternion.clone(), posed: new THREE.Quaternion(NaN) });
    }
  }

  /** The joint without what was done to it here in the picture before (a still movement does not write it again). */
  private fresh(name: string): Joint | null {
    const j = this.joints.get(name);
    if (!j) return null;
    if (j.bone.quaternion.equals(j.posed)) j.bone.quaternion.copy(j.raw);
    else j.raw.copy(j.bone.quaternion);
    return j;
  }

  /** Turns a joint so that the next one lies in direction `dir` (figure's frame: right x, up y, back z). */
  protected point(figure: THREE.Group, name: string, next: string, dir: THREE.Vector3): void {
    const j = this.fresh(name);
    const end = this.joints.get(next)?.bone;
    if (!j || !end) return;
    j.bone.updateWorldMatrix(false, true);
    const now = end.getWorldPosition(this.v).sub(new THREE.Vector3().setFromMatrixPosition(j.bone.matrixWorld)).normalize();
    this.turn(j, this.q.setFromUnitVectors(now, dir.normalize().applyQuaternion(figure.quaternion)));
  }

  /** Turns a joint by a rotation given in the figure's axes. */
  protected rotate(figure: THREE.Group, name: string, by: THREE.Quaternion): void {
    const j = this.fresh(name);
    if (!j) return;
    j.bone.parent!.updateWorldMatrix(true, false);
    this.turn(j, this.q.copy(figure.quaternion).multiply(by).multiply(this.p.copy(figure.quaternion).invert()));
  }

  protected bone(name: string): THREE.Object3D | null {
    return this.joints.get(name)?.bone ?? null;
  }

  /** Metres from one joint to the next. */
  protected between(name: string, next: string): number {
    const [a, b] = [this.bone(name), this.bone(next)];
    return a && b ? new THREE.Vector3().setFromMatrixPosition(a.matrixWorld).distanceTo(this.v.setFromMatrixPosition(b.matrixWorld)) : 0.42;
  }

  /** Turns a joint by a rotation given in the world's axes. */
  private turn(j: Joint, world: THREE.Quaternion): void {
    const parent = j.bone.parent!.getWorldQuaternion(this.p);
    const local = parent.clone().invert().multiply(world).multiply(parent).multiply(j.raw);
    j.bone.quaternion.copy(local).normalize();
    j.posed.copy(j.bone.quaternion);
    j.bone.updateWorldMatrix(false, true);
  }
}
