// The galvanised quay ladder: one metre of it (two side rails, three rungs, a bracket to the wall), laid along every
// ladder again and again, and the hand grips that curve over the edge. Two instanced meshes with one material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lengthOf, pointAt, type Ladder } from './rules';

/** Half the width between the side rails. */
const HALF = 0.23;
const RAIL = 0.028;
/** Ladders farther than this are not drawn. */
const SEEN = 450;

const UP = new THREE.Vector3(0, 1, 0);

function rod(a: [number, number, number], b: [number, number, number], r: number, sides: number): THREE.BufferGeometry {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const g = new THREE.CylinderGeometry(r, r, p.distanceTo(q), sides, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize()));
  g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
  return g;
}

/** Own z points from the wall to the water; y along the ladder, 0..1. */
function segment(): THREE.BufferGeometry {
  return mergeGeometries([
    ...[-HALF, HALF].map((x) => rod([x, 0, 0], [x, 1, 0], RAIL, 6)),
    ...[1, 3, 5].map((k) => rod([-HALF, k / 6, 0], [HALF, k / 6, 0], 0.017, 5)),
    ...[-HALF, HALF].map((x) => rod([x, 0.5, 0], [x, 0.5, -0.16], 0.018, 4)),
  ]);
}

/** Both side rails go on over the edge and come down on the deck behind it. */
function grips(): THREE.BufferGeometry {
  const line: [number, number][] = [[-0.05, 0], [0.9, 0], [1.08, -0.12], [1.1, -0.28], [0.95, -0.46], [0, -0.5]];
  return mergeGeometries([-HALF, HALF].flatMap((x) => line.slice(1).map(([y, z], i) => rod([x, line[i]![0], line[i]![1]], [x, y, z], RAIL, 6))));
}

export class LadderModels {
  readonly group = new THREE.Group();
  private runs: THREE.InstancedMesh;
  private tops: THREE.InstancedMesh;
  private at = { x: Infinity, z: Infinity };
  private own: THREE.Matrix4[][];
  private caps: THREE.Matrix4[];

  constructor(private ladders: readonly Ladder[]) {
    const steel = new THREE.MeshStandardMaterial({ color: '#b9c0c4', metalness: 0.55, roughness: 0.48 });
    steel.name = 'quay ladder';
    this.own = ladders.map((l) => {
      const yaw = Math.atan2(l.out.x, l.out.z);
      const n = Math.ceil(lengthOf(l));
      return Array.from({ length: n }, (_, i) => {
        const [a, b] = [pointAt(l, i).p, pointAt(l, Math.min(lengthOf(l), i + 1)).p];
        const run = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
        const long = run.length();
        // lean it over from the upright towards the wall, as far as the run does
        const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.acos(THREE.MathUtils.clamp(run.y / (long || 1), -1, 1))));
        return new THREE.Matrix4().compose(new THREE.Vector3(a.x, a.y, a.z), q, new THREE.Vector3(1, long, 1));
      });
    });
    this.caps = ladders.map((l) => {
      const top = l.path[l.path.length - 1]!;
      return new THREE.Matrix4().compose(new THREE.Vector3(top.x, top.y, top.z), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(l.out.x, l.out.z)), new THREE.Vector3(1, 1, 1));
    });
    this.runs = new THREE.InstancedMesh(segment(), steel, Math.max(1, this.own.reduce((n, l) => n + l.length, 0)));
    this.tops = new THREE.InstancedMesh(grips(), steel, Math.max(1, ladders.length));
    for (const m of [this.runs, this.tops]) {
      m.name = 'quay ladders';
      m.count = 0;
      // the instances move with the player: a bounding sphere would be wrong
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  /** Those around the player are drawn; asked every picture, redone every hundred metres. */
  near(x: number, z: number): void {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 100) return;
    this.at = { x, z };
    let [runs, tops] = [0, 0];
    this.ladders.forEach((l, i) => {
      if (Math.hypot(l.stand.x - x, l.stand.z - z) > SEEN) return;
      for (const m of this.own[i]!) this.runs.setMatrixAt(runs++, m);
      this.tops.setMatrixAt(tops++, this.caps[i]!);
    });
    for (const [m, n] of [[this.runs, runs], [this.tops, tops]] as const) {
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  /** For the debug hook. */
  get drawn(): number {
    return this.tops.count;
  }
}
