// Who waits on the platforms: the town's own figures, frozen as they stand and sit, each look drawn all at once. Only in the
// stations near the player, and only for somebody below.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { frozen } from '../../people/frozen';
import type { FigureLibrary } from '../../people/library';
import { EDGE, worldOf, type Station } from './plan';
import { waiting } from './style';

const STAND = ['man_denim', 'woman_coat', 'man_office', 'woman_pink', 'man_senior', 'woman_leather'];
const SIT = ['woman_senior', 'man_red', 'woman_coat'];
const MOST = 40;
/** Under the lamps, against the light of the street that a figure has by day and by night. */
const UNDER = { day: new THREE.Color(0.75, 0.75, 0.75), night: new THREE.Color(2.4, 2.2, 1.9) };

/** Somebody who waits: his place, where he looks, and a number of his own between 0 and 1. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  heading: number;
  sits: boolean;
  roll: number;
}
/** The people of a station of the light rail. */
export const spotsOf = (s: Station): Spot[] => s.levels.flatMap((l) => l.platforms.flatMap((p) => waiting(s, l, p).map((w): Spot => ({
  ...worldOf(s, w.t, w.u), y: l.rail + EDGE, sits: w.sits, roll: w.roll,
  // across the platform is (−dz, dx); a figure looks along −z of its own; who stands turns a little to where the train comes from
  heading: Math.atan2(s.dz * w.way, -s.dx * w.way) + (w.sits ? 0 : (w.roll - 0.5) * 1.6),
}))));

export class Waiters {
  private stand: THREE.InstancedMesh[][] = [];
  private sit: THREE.InstancedMesh[][] = [];
  private shown: unknown = null;
  private lit = -1;

  constructor(private group: THREE.Group, private figures: FigureLibrary, private night: { value: number }) {
    void this.load();
  }

  private async load(): Promise<void> {
    for (const [looks, pose, into] of [[STAND, 'idle', this.stand], [SIT, 'sit', this.sit]] as const) for (const [i, id] of looks.entries()) {
      const info = this.figures.list().find((f) => f.id === id);
      if (!info) continue;
      const { file } = info.lod.far;
      const [gltf, clips] = await Promise.all([this.figures.file(file), this.figures.clips(info)]);
      const clip = clips.get(pose);
      if (!gltf || !clip) continue;
      const body = cloneSkinned(gltf.scene);
      const mixer = new THREE.AnimationMixer(body);
      mixer.clipAction(clip.far).play();
      mixer.setTime(i * 0.9 + 0.3);
      body.updateMatrixWorld(true);
      const meshes: THREE.InstancedMesh[] = [];
      body.traverse((o) => {
        const skin = o as THREE.SkinnedMesh;
        if (!skin.isSkinnedMesh || (skin.material as THREE.Material).name === 'gear') return;
        skin.skeleton.update();
        const mesh = new THREE.InstancedMesh(frozen(skin), this.figures.material(file, skin.material as THREE.MeshStandardMaterial, 0), MOST);
        mesh.setColorAt(0, UNDER.day);
        mesh.count = 0;
        mesh.visible = false;
        mesh.frustumCulled = false; // spread over a whole platform
        mesh.userData.shadow = 'none';
        this.group.add(mesh);
        meshes.push(mesh);
      });
      into.push(meshes);
    }
    this.shown = null;
  }

  /** The people of this place, or of none; `spots` is asked only when the place is another one. */
  show<T extends object>(s: T | null, spots: (of: T) => readonly Spot[]): void {
    const night = Math.round(this.night.value * 8) / 8;
    if (s === this.shown && night === this.lit) return;
    if (s && !this.stand.length) return;
    [this.shown, this.lit] = [s, night];
    const all = [...this.stand, ...this.sit].flat();
    for (const m of all) m.count = 0;
    if (s) {
      const colour = UNDER.day.clone().lerp(UNDER.night, night);
      const [at, turn, one, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1), new THREE.Vector3(0, 1, 0)];
      for (const w of spots(s)) {
        const list = w.sits ? this.sit : this.stand;
        at.compose(new THREE.Vector3(w.x, w.y, w.z), turn.setFromAxisAngle(up, w.heading), one);
        for (const m of list[Math.floor(w.roll * 97) % (list.length || 1)] ?? []) {
          if (m.count >= MOST) continue;
          m.setMatrixAt(m.count, at);
          m.setColorAt(m.count++, colour);
        }
      }
    }
    for (const m of all) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
    }
  }

  get count(): number {
    return [...this.stand, ...this.sit].reduce((n, l) => n + (l[0]?.count ?? 0), 0);
  }
}
