// The table with the pastry beside the fire: sweet dough men in crates, an urn and cups. One can take a dough man.
import * as THREE from 'three';
import { Pieces, piecesMaterial } from './pieces';

/** Places of the dough men in the frame of the table. */
const MEN = [-0.62, -0.1].flatMap((x) => Array.from({ length: 6 }, (_, i) => [x - 0.16 + (i % 3) * 0.16, 0.88, -0.06 + Math.floor(i / 3) * 0.15] as const));

function table(): THREE.Mesh {
  // paper cloth over trestles
  const p = new Pieces().box(1.9, 0.03, 0.7, '#efe9dc', [0, 0.76, 0]).box(1.9, 0.2, 0.004, '#efe9dc', [0, 0.66, 0.352]).box(1.9, 0.2, 0.004, '#e4dccb', [0, 0.66, -0.352]);
  for (const x of [-0.7, 0.7]) for (const z of [-0.25, 0.25]) p.rod([x, 0, z], [x * 0.95, 0.75, z * 0.6], 0.018, '#8a6a45');
  for (const x of [-0.62, -0.1]) p.box(0.46, 0.09, 0.34, '#a5835a', [x, 0.82, 0.02]);
  p.lathe([[0.001, 0.46], [0.06, 0.45], [0.13, 0.4], [0.13, 0.02], [0.14, 0]], '#aeb3b8', [0.48, 0.775, 0]).rod([0.48, 0.86, -0.13], [0.48, 0.86, -0.19], 0.012, '#1a1a1c');
  for (let i = 0; i < 14; i++) p.lathe([[0.026, 0], [0.036, 0.09]], ['#e9e4da', '#c42b22', '#e9e4da'][i % 3]!, [0.68 + (i % 4) * 0.075, 0.775, -0.2 + Math.floor(i / 4) * 0.09]);
  return p.mesh('pastry table');
}

export class PastryTable {
  readonly root = new THREE.Group();
  private men: THREE.InstancedMesh;

  constructor() {
    // head, body, raisins for eyes
    const man = new Pieces().ball(0.028, '#a8622a', [0, 0.005, -0.055], [1, 0.6, 1]).ball(0.042, '#b26a2e', [0, 0, 0.01], [0.95, 0.5, 1.3]).ball(0.005, '#2a1710', [-0.009, 0.022, -0.06]).ball(0.005, '#2a1710', [0.009, 0.022, -0.06]);
    this.men = new THREE.InstancedMesh(man.geometry(), piecesMaterial(), MEN.length);
    this.men.name = 'dough men';
    this.men.userData.shadow = 'none';
    const m = new THREE.Matrix4();
    MEN.forEach((at, i) => this.men.setMatrixAt(i, m.makeTranslation(...at)));
    this.root.add(table(), this.men);
  }

  get left(): number {
    return this.men.count;
  }
  take(): boolean {
    if (!this.men.count) return false;
    this.men.count--;
    return true;
  }
  fill(): void {
    this.men.count = MEN.length;
  }
}
