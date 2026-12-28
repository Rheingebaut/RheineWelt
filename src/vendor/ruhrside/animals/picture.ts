// Draws the four-legged animals and the fowl: one mesh for each kind near by and one far off, their coat pictures, and fur on
// the nearest. After the mesh factory and the herd's view of ruhrside.com. Light, haze and shadow are the game's.
import * as THREE from 'three';
import { BEAST, Fur, FUR, FUR_REACH, HORSE_COAT, KINDS, SKIN_COAT, StepPicture, Steps, beastShape, bends, bentPoint, bonesOf, coatsOf, hairPicture, horseCoat, paintCoat, paintFur, photoCoat, readBodies, reliefOf, wearFur } from './beasts';
import type { Beast, Ground } from './types';

/** Out of sight only those nearer than this are drawn (for their shadow). */
const BEHIND = 40;
const FINE_BEHIND = 8;
const SHADOW = 60;
/** Most animals with real steps at once. */
const STEPPING = 64;
const NEVER = '#ffffff';

interface Part {
  mesh: THREE.InstancedMesh;
  pose: THREE.InstancedBufferAttribute;
  coat: THREE.InstancedBufferAttribute;
  n: number;
  near: boolean;
  close: [number, number, Beast][];
  pelt?: { mesh: THREE.Object3D };
}
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

export type { Beast };
export { KINDS, readBodies };

const blank = (rgb: readonly number[], srgb: boolean): THREE.Texture => {
  const t = new THREE.DataTexture(new Uint8Array([...rgb, 255]), 1, 1) as THREE.Texture;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

export class BeastPicture {
  readonly group = new THREE.Group();
  /** Drawn in the last picture. */
  drawn = 0;
  private kinds = new Map<string, { near: Part; far: Part }>();
  private steps = new StepPicture(STEPPING);
  private time = { value: 0 };
  private pictures = new Map<string, { texture: THREE.Texture; srgb: boolean; asked: boolean }>();
  private materials = new Map<string, THREE.MeshStandardMaterial>();
  private frustum = new THREE.Frustum();
  private m = new THREE.Matrix4();
  private ball = new THREE.Sphere(new THREE.Vector3(), 2.6);
  private tint = new THREE.Color();
  private leads: THREE.InstancedMesh;
  private leashed = 0;

  /** `most`: animals of each kind at once. `fetchPicture`: a coat by its name; asked when the first of its kind comes near. */
  constructor(most: Readonly<Record<string, number>>, private fetchPicture: (name: string) => Promise<ImageBitmap | null>) {
    this.group.name = 'animals';
    const depth = new THREE.MeshDepthMaterial();
    depth.onBeforeCompile = (s) => this.moves(s);
    depth.customProgramCacheKey = () => 'beast-depth';
    for (const [species, n] of Object.entries(most)) {
      const near = this.part(species, n, false, depth);
      const far = this.part(species, n, true, depth);
      if (FUR[species]) {
        const pelt = new Fur(near, far, this.furMaterial(species), FUR[species].shells) as { mesh: THREE.Object3D };
        near.pelt = pelt;
        this.group.add(pelt.mesh);
      }
      this.kinds.set(species, { near, far });
    }
    this.leads = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#2a1c14', roughness: 0.8 }), 8);
    this.leads.name = 'dog leads';
    this.leads.frustumCulled = false;
    this.leads.count = 0;
    this.leads.visible = false;
    this.group.add(this.leads);
  }

  private moves(s: Shader): void {
    s.uniforms['uBeastTime'] = this.time;
    s.uniforms['uSteps'] = { value: this.steps.texture };
    s.vertexShader = bends(s.vertexShader.replace('#include <common>', `#include <common>\n${BEAST}`));
  }

  private picture(name: string, srgb: boolean): THREE.Texture {
    let p = this.pictures.get(name);
    if (!p) this.pictures.set(name, (p = { srgb, asked: false, texture: blank(srgb ? [128, 118, 104] : name === 'horse_color' ? [0, 128, 128] : [128, 128, 255], srgb) }));
    return p.texture;
  }

  /** Fetches the coats of a kind when the first one comes near. The shader stays: only the picture changes. */
  private dress(species: string): void {
    const names = species === 'horse' ? ['horse_color', 'horse_normal'] : coatsOf(species) ? [...[coatsOf(species)].flat().map((c: string) => `${c}_color`), `${reliefOf(species)}_normal`] : [];
    for (const name of names) {
      const p = this.pictures.get(name);
      if (!p || p.asked) continue;
      p.asked = true;
      void this.fetchPicture(name).then((image) => {
        if (!image) return;
        const t = p.texture;
        t.dispose(); // the empty one on the graphics card
        t.image = image as unknown as typeof t.image;
        (t as unknown as { isDataTexture: boolean }).isDataTexture = false;
        t.format = THREE.RGBAFormat;
        t.flipY = false;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = p.srgb ? 8 : 4;
        t.needsUpdate = true;
      });
    }
  }

  private made(key: string, options: THREE.MeshStandardMaterialParameters, change: (s: Shader) => void): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0, ...options });
    m.name = key;
    m.customProgramCacheKey = () => key;
    m.onBeforeCompile = change;
    return m;
  }

  private material(species: string): THREE.MeshStandardMaterial {
    const bones = species === 'horse' ? null : bonesOf(species);
    const photo = species === 'horse' || coatsOf(species);
    const id = photo ? species : `hair ${bones.coat}`;
    const had = this.materials.get(id);
    if (had) return had;
    const make = (): THREE.MeshStandardMaterial => {
      if (species === 'horse') {
        const m = this.made('beast horse', { map: this.picture('horse_color', false), normalMap: this.picture('horse_normal', false), roughness: 0.62 }, (s) => (this.moves(s), paintCoat(s, HORSE_COAT)));
        m.normalScale.set(1, -1);
        return m;
      }
      if (!photo) return this.made('beast skin', { ...hairPicture(bones.coat), roughness: bones.coat === 'wool' ? 0.95 : 0.72 }, (s) => (this.moves(s), paintCoat(s, SKIN_COAT)));
      const [first, second] = [coatsOf(species)].flat().map((c: string) => this.picture(`${c}_color`, true));
      const coat = photoCoat(!!second, !!bones.collar);
      const m = this.made(`beast pictured ${!!second} ${!!bones.collar}`, { map: first!, normalMap: this.picture(`${reliefOf(species)}_normal`, false), roughness: 0.82 }, (s) => {
        if (second) s.uniforms['uOther'] = { value: second };
        this.moves(s);
        paintCoat(s, coat);
      });
      m.normalScale.set(1, -1);
      return m;
    };
    const m = make();
    this.materials.set(id, m);
    return m;
  }

  private furMaterial(species: string): THREE.MeshStandardMaterial {
    const f = FUR[species];
    const names = coatsOf(species) ? [coatsOf(species)].flat().map((c: string) => this.picture(`${c}_color`, true)) : [];
    const [first, second] = names;
    const coat = first ? photoCoat(!!second) : SKIN_COAT;
    return this.made(`beast fur ${!!first} ${!!second}`, { ...(first ? { map: first } : {}), roughness: 0.78 }, (s) => {
      if (second) s.uniforms['uOther'] = { value: second };
      s.uniforms['uFur'] = { value: new THREE.Vector4(1 / f.wide, f.curl, f.turns, f.thin) };
      s.uniforms['uLies'] = { value: new THREE.Vector2(1.1 / (bonesOf(species).hair ?? 1), f.locks ?? 0.9) };
      this.moves(s);
      paintFur(s, coat);
    });
  }

  private part(species: string, most: number, far: boolean, depth: THREE.Material): Part {
    const shape = beastShape(species, far) as THREE.BufferGeometry;
    shape.computeBoundingBox();
    const four = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    const [pose, coat] = [four(), four()];
    shape.setAttribute('aPose', pose).setAttribute('aCoat', coat);
    const mesh = new THREE.InstancedMesh(shape, this.material(species), most);
    mesh.name = `animals: ${species}${far ? ' far' : ''}`;
    mesh.customDepthMaterial = depth;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3);
    mesh.frustumCulled = false;
    mesh.castShadow = !far;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    this.group.add(mesh);
    return { mesh, pose, coat, n: 0, near: false, close: [] };
  }

  /** `fur`: 0 none, 1 some, 2 all of it. `held`: hands that hold a lead, by dog. */
  draw(dt: number, beasts: Iterable<Beast>, camera: THREE.Camera, ground: Ground, fur: number, held?: ReadonlyMap<Beast, { x: number; y: number; z: number }>): void {
    this.time.value += dt;
    this.drawn = 0;
    this.leashed = 0;
    const parts = [...this.kinds.values()].flatMap((k) => [k.near, k.far]);
    for (const p of parts) [p.n, p.near, p.close.length] = [0, false, 0];
    this.steps.begin();
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.matrixWorld.elements;
    for (const b of beasts) this.one(b, dt, eye[12]!, eye[13]!, eye[14]!, ground, held?.get(b));
    const furred = parts.filter((p) => p.pelt);
    if (fur > 0) wearFur(furred, fur);
    else for (const p of furred) p.pelt!.mesh.traverse((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && (o.visible = false)));
    for (const p of parts) {
      p.mesh.count = p.n;
      p.mesh.visible = p.n > 0;
      p.mesh.castShadow = p.near;
      this.drawn += p.n;
      if (p.n) for (const [a, size] of [[p.mesh.instanceMatrix, 16], [p.pose, 4]] as const) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, p.n * size);
        a.needsUpdate = true;
      }
    }
    this.leads.count = this.leashed;
    this.leads.visible = this.leashed > 0;
    if (this.leashed) this.leads.instanceMatrix.needsUpdate = true;
  }

  private one(b: Beast, dt: number, ex: number, ey: number, ez: number, ground: Ground, hand?: { x: number; y: number; z: number }): void {
    if (b.away || !Number.isFinite(b.x + b.y + b.z + b.h + b.size)) return;
    const kinds = this.kinds.get(b.species);
    if (!kinds) return;
    const far = Math.hypot(b.x - ex, b.z - ez);
    this.ball.center.set(b.x, b.y + 0.8, b.z);
    const seen = this.frustum.intersectsSphere(this.ball);
    this.dress(b.species);
    if (!seen && far > BEHIND) return void (b.steps = null);
    const part = far > b.kind.far || (!seen && far > FINE_BEHIND) ? kinds.far : kinds.near;
    const fine = part === kinds.near;
    if (part.n >= part.mesh.instanceMatrix.count) return;
    const { geometry } = part.mesh;
    const at = part.n * 16;
    const to = part.mesh.instanceMatrix.array as Float32Array;
    let row = 0;
    if (fine) {
      b.steps ??= new Steps(b, b.species) as unknown as NonNullable<Beast['steps']>;
      b.steps.update(b, dt, ground);
      row = this.steps.put(b.steps, geometry.userData['ear']);
    } else b.steps = null;
    const steps = row ? b.steps : null;
    if (steps) steps.matrix(b, to, at);
    else {
      const [s, c, up, along] = [Math.sin(b.h), Math.cos(b.h), Math.sin(b.pitch), Math.cos(b.pitch)];
      const k = b.size;
      const hop = b.kind.hops && b.swing > 0.05 ? Math.abs(Math.sin(b.phase)) * b.kind.hops : 0;
      to.set([c * k, 0, -s * k, 0, -s * up * k, along * k, -c * up * k, 0, s * along * k, up * k, c * along * k, 0, b.x, b.y + hop, b.z, 1], at);
    }
    const bent = b.lie === 1 ? b.graze : steps ? steps.bends(b.graze, geometry.userData['graze']) : b.graze + (b.kind.lie ? 0.12 * b.swing * Math.sin(b.phase * 2) : 0);
    const look = b.look + (steps?.sway ?? 0);
    part.pose.setXYZW(part.n, bent, b.phase, row || (b.lie ? -b.lie : b.swing), look);
    if (part.mesh.userData[part.n] !== b.no) {
      part.mesh.userData[part.n] = b.no;
      this.tint.set(b.species === 'horse' ? NEVER : b.tint).toArray(part.mesh.instanceColor!.array, part.n * 3);
      part.mesh.instanceColor!.needsUpdate = true;
      const [colour, w] = (b.species === 'horse' ? horseCoat(b.tint) : (b.coat ?? [b.kind.second?.[0] ?? NEVER, (b.kind.second?.[1] ?? 0) + 0.02 + ((b.no * 0.381) % 0.96)])) as [string, number];
      this.tint.set(colour).toArray(part.coat.array, part.n * 4);
      part.coat.array[part.n * 4 + 3] = w;
      part.coat.needsUpdate = true;
    }
    if (far < SHADOW) part.near = true;
    if (part.pelt && seen && far < FUR_REACH) part.close.push([part.n, Math.hypot(far, b.y + 0.5 - ey), b]);
    if (hand && steps && geometry.userData['collar']) this.lead(b, steps.carried(bentPoint(geometry.userData['collar'], bent, look)), hand);
    part.n++;
  }

  private lead(b: Beast, [x, y, z]: readonly [number, number, number], hand: { x: number; y: number; z: number }): void {
    if (this.leashed >= this.leads.instanceMatrix.count) return;
    const [s, c] = [Math.sin(b.h), Math.cos(b.h)];
    const to = new THREE.Vector3(b.x + (s * z + c * x) * b.size, b.y + y * b.size, b.z + (c * z - s * x) * b.size);
    const from = new THREE.Vector3(hand.x, hand.y, hand.z);
    const along = to.clone().sub(from);
    const long = along.length() || 1;
    this.leads.setMatrixAt(this.leashed++, this.m.compose(from, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.divideScalar(long)), new THREE.Vector3(1, long, 1)));
  }
}
