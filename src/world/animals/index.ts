// The animals of the town (switch `animals`): herds and farm animals, deer, rabbits, horses and dogs, water birds, crows and
// gulls. Who lives where: places.ts. Bodies, coats, steps and behaviour: src/vendor/ruhrside/animals/. They run from people
// and cars; who does not get away in time is simply gone. Without the files of the bodies only the birds are there.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import sites from '@region/content/animals/sites.json';
import statue from '@region/content/animals/statue.json';
import { dataUrl } from '../../core/base';
import type { TileData } from '../../core/types';
import type { Physics } from '../../player/physics';
import type { BeastPicture as Picture } from '../../vendor/ruhrside/animals/picture';
import type { Beast, BirdPictureOf, BoatNear, HerdsOf, WaterBirdsOf, Who } from '../../vendor/ruhrside/animals/types';
import { hash, insideRing, seeded } from '../../vendor/ruhrside/animals/sums';
import { BirdPicture } from '../../vendor/ruhrside/birds/look';
import { AnimalGround, type WorldNear } from './ground';
import { Flocks, FLOCK } from './flocks';
import { CYGNETS, MOST, pensOf, skyAt, type Site } from './places';

/** An address in the folder of the bodies and coats. */
const fileAt = (name: string): string => dataUrl(`/vendor/ruhrside/animals/${name}`);
const plain = (p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial(p);
/** Metres round the player in which tiles are asked for animals. */
const TILES = 320;
/** Metres in which cars and people count. */
const NEAR = 60;
/** Metres between a car's side and an animal at which the animal is gone. */
const BUMPER = 0.7;
/** Metres at which the heron of bronze is drawn. */
const STATUE = 140;
/** Walkers with a dog: share, most at once, metres. */
const WALKED = { share: 0.07, most: 6, reach: 45 };

export interface Mover { x: number; y: number; z: number; speed: number; heading?: number; halfLength?: number; halfWidth?: number }
interface Walking { id: number; x: number; y: number; z: number; heading: number; vx: number; vz: number }

interface Options {
  scene: THREE.Object3D;
  camera: THREE.Camera;
  world: WorldNear & { mapTiles: readonly TileData[] };
  physics: Physics;
  me(): { x: number; y: number; z: number; speed: number; car: boolean; flying: boolean; boat: BoatNear | null };
  cars(x: number, z: number, reach: number): readonly Mover[];
  walkers(): readonly Walking[];
  date(): { month: number; day: number; hour: number };
  quality(): 'low' | 'medium' | 'high';
}

const missing = async (url: string): Promise<Response | null> => {
  const r = await fetch(url).catch(() => null);
  // a server that answers every path with its start page has no file either
  return r?.ok && !(r.headers.get('content-type') ?? '').includes('text/html') ? r : null;
};

const keys = new WeakMap<TileData, string>();
/** Name of the square of 500 m a tile fills. */
function keyOf(t: TileData): string | null {
  let k = keys.get(t);
  if (k) return k;
  const b = t.square;
  const ring = b ? null : t.areas?.find((a) => a.rings[0]?.length)?.rings[0];
  const [x, z] = b ? [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2] : ring ? [(ring[0]! + ring[2]! + ring[4]!) / 3, (ring[1]! + ring[3]! + ring[5]!) / 3] : [NaN, NaN];
  if (Number.isNaN(x)) return null;
  keys.set(t, (k = `${Math.floor(x / 500)}_${Math.floor(z / 500)}`));
  return k;
}

export class Animals {
  /** Settles when bodies are made or known to be missing. */
  readonly ready: Promise<void>;
  private ground: AnimalGround;
  private picture: Picture | null = null;
  private herds: HerdsOf | null = null;
  private water: WaterBirdsOf | null = null;
  private waterPicture: BirdPictureOf | null = null;
  private dogKinds: typeof import('../../vendor/ruhrside/animals/dogs') | null = null;
  private kinds: Record<string, Beast['kind']> = {};
  private flocks: Flocks;
  private flockPicture: BirdPicture;
  private dogs = new Map<number, Beast>();
  private wait = 0;
  private month = 0;
  private gone = 0;
  private look = 0;

  constructor(private o: Options) {
    this.ground = new AnimalGround(o.world, o.physics);
    const { ground } = this;
    this.flockPicture = new BirdPicture(o.scene, FLOCK.most);
    this.flockPicture.mesh.name = 'crows and gulls';
    const wet = (x: number, z: number): boolean => ground.surfaceAt(x, z) === 7;
    this.flocks = new Flocks({
      kind: (x, z) => {
        const water = this.riverAt(x, z);
        return water ? 'river' : !wet(x, z) && (ground.surfaceAt(x, z) === 6 || ground.surfaceAt(x, z) === 1) && this.openField(x, z) ? 'field' : null;
      },
      height: (x, z) => ground.groundAt(x, z) - (wet(x, z) ? 0.11 : 0),
      free: (x, z) => !ground.touches(x, z, 0.3),
      ready: ground.ready,
    }, {
      free: (p, heading) => o.physics.castRay(p.x, p.y + 0.4, p.z, Math.sin(heading) * 0.93, 0.36, Math.cos(heading) * 0.93, 26, 0x0002) ?? 26,
      stand: (x, z) => (ground.touches(x, z, 0.3) ? null : ground.groundAt(x, z) - (wet(x, z) ? 0.11 : 0)),
    });
    this.ready = this.load();
  }

  /** The river itself or a harbour, not a pond. */
  private riverAt(x: number, z: number): boolean {
    if (this.ground.surfaceAt(x, z) !== 7) return false;
    return this.ground.at(x, z)?.waters.some((w) => w.kind === 'river' || w.kind === 'harbour') ?? false; // none: he has just jumped away
  }
  private openField(x: number, z: number): boolean {
    const tile = this.tileAt.get(`${Math.floor(x / 500)}_${Math.floor(z / 500)}`);
    return !!tile?.areas?.some((a) => (a.kind === 'farmland' || a.kind === 'meadow') && a.rings[0] && insideRing(a.rings[0], x, z));
  }
  private tileAt = new Map<string, TileData>();

  private async load(): Promise<void> {
    const [birds, bodies] = await Promise.all([import('../../vendor/ruhrside/animals/water-birds'), missing(fileAt('bodies.bin'))]);
    const { o, ground } = this;
    await this.cast();
    this.waterPicture = new birds.BirdPicture(plain, 80) as BirdPictureOf;
    o.scene.add(this.waterPicture.group);
    this.water = new birds.WaterBirds(ground, { seed: 211, ready: ground.ready }) as unknown as WaterBirdsOf;
    birds.FLOW.at = (x: number, z: number, out: number[]) => {
      out[0] = this.riverAt(x, z) ? 0.03 : 0;
      out[1] = out[2] = 0;
      return out;
    };
    if (!bodies?.body) return;
    // The file is gzipped on disk. Whether the server unpacked it on the way shows in its first two bytes, not in a header.
    const got = await bodies.arrayBuffer();
    const head = new Uint8Array(got, 0, Math.min(2, got.byteLength));
    const raw = head[0] === 0x1f && head[1] === 0x8b ? await new Response(new Blob([got]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : got;
    const [picture, herds, dogs] = await Promise.all([import('../../vendor/ruhrside/animals/picture'), import('../../vendor/ruhrside/animals/herds'), import('../../vendor/ruhrside/animals/dogs')]);
    picture.readBodies(raw);
    const kinds = picture.KINDS as unknown as Record<string, Beast['kind']>;
    kinds['rabbit']!.dusk = true;
    this.kinds = kinds;
    Object.assign(herds.MOST, MOST);
    this.dogKinds = dogs;
    this.picture = new picture.BeastPicture(MOST, async (name) => {
      const r = await missing(fileAt(`${name}.webp`));
      return r ? createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) : null;
    });
    o.scene.add(this.picture.group);
    this.herds = new herds.Herds(ground, { seed: 211, ready: ground.ready }) as unknown as HerdsOf;
  }

  /** The heron of bronze at a pond; it stays hidden until its ground is there. */
  private async cast(): Promise<void> {
    const file = await missing(fileAt('heron.glb'));
    if (!file) return;
    const { scene } = await new GLTFLoader().parseAsync(await file.arrayBuffer(), '');
    const body = scene.getObjectByProperty('isMesh', true) as THREE.Mesh | undefined;
    if (!body) return;
    this.heron = new THREE.Mesh(body.geometry, new THREE.MeshStandardMaterial({ name: 'bronze heron', vertexColors: true, roughness: 0.45, metalness: 0.6 }));
    this.heron.name = 'bronze heron';
    this.heron.castShadow = this.heron.receiveShadow = true;
    this.heron.visible = false;
    this.o.scene.add(this.heron);
  }
  private heron: THREE.Mesh | null = null;
  private stand(x: number, z: number): void {
    if (!this.heron) return;
    const near = Math.hypot(statue.x - x, statue.z - z) < STATUE && this.ground.ready(statue.x, statue.z);
    if (near && !this.heron.visible) {
      this.heron.position.set(statue.x, this.ground.groundAt(statue.x, statue.z), statue.z);
      this.heron.rotation.y = statue.heading;
    }
    this.heron.visible = near;
  }

  /** Tiles come and go with the player; a new month changes who is outdoors. */
  private settle(x: number, z: number, month: number): void {
    if (month !== this.month) {
      this.month = month;
      this.ground.keep(() => false);
      this.ground.cygnets = month >= CYGNETS[0] && month <= CYGNETS[1];
    }
    const near = new Set<string>();
    for (const [dx, dz] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) near.add(`${Math.floor((x + dx * TILES) / 500)}_${Math.floor((z + dz * TILES) / 500)}`);
    this.ground.keep((k) => near.has(k));
    for (const k of this.tileAt.keys()) if (!near.has(k)) this.tileAt.delete(k);
    for (const t of this.o.world.mapTiles) {
      const k = keyOf(t);
      if (!k || !near.has(k) || this.ground.has(k)) continue;
      this.tileAt.set(k, t);
      const [ix, iz] = k.split('_').map(Number) as [number, number];
      const here = (sites as unknown as Site[]).filter((s) => {
        const [sx, sz] = [s.ring.filter((_, i) => !(i % 2)), s.ring.filter((_, i) => i % 2)].map((l) => (Math.min(...l) + Math.max(...l)) / 2) as [number, number];
        return Math.floor(sx / 500) === ix && Math.floor(sz / 500) === iz;
      });
      this.ground.square(k, t, this.herds ? pensOf(t, month, here, this.dogKinds!.breedFor) : []);
      return; // one in each look
    }
  }

  update(dt: number): void {
    const { o } = this;
    if (!this.water || dt <= 0) return;
    const step = Math.min(dt, 0.1);
    const me = o.me();
    const eye = o.camera.position;
    const { month, hour } = o.date();
    const sky = skyAt(hour, month);
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.25;
      this.settle(eye.x, eye.z, month);
      this.stand(eye.x, eye.z);
    }
    const cars = o.cars(eye.x, eye.z, NEAR);
    const who: Who = { x: me.x, y: me.y, z: me.z, v: Math.abs(me.speed), car: me.car, there: !me.flying };
    const comes = [...(me.flying ? [] : [{ x: me.x, y: me.y, z: me.z, speed: Math.abs(me.speed), car: me.car }]), ...cars.map((c) => ({ x: c.x, y: c.y, z: c.z, speed: Math.abs(c.speed), car: true }))];

    this.water.update(step, eye, { who: comes.map((c) => ({ x: c.x, y: c.y, z: c.z, v: c.speed, car: c.car, swims: !!me.boat && c.x === me.x })), boats: me.boat ? [me.boat] : [], day: sky.day });
    const view = this.waterPicture!;
    view.start();
    for (const g of this.water.groups) for (const b of g.birds) if (Number.isFinite(b.x + b.y + b.z)) view.add(b, Math.hypot(b.x - eye.x, b.z - eye.z));
    view.done();

    this.flocks.update(step, eye, comes, sky.day);
    this.flockPicture.draw(this.flocks.birds);

    const { herds, picture } = this;
    if (!herds || !picture) return;
    const walkers = o.walkers();
    const round = walkers.filter((w) => Math.hypot(w.x - eye.x, w.z - eye.z) < NEAR);
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = 0.4;
      // the town's own cars frighten them as well, and people in a hurry
      for (const c of cars) if (Math.abs(c.speed) > 4) herds.scare(c.x, c.z, 6, c.y);
    }
    herds.dusk = sky.dusk;
    herds.update(step, who, sky.day, eye, [...(me.car || me.flying ? [] : [{ x: me.x, z: me.z, r: 0.4 }]), ...round.map((w) => ({ x: w.x, z: w.z, r: 0.35 }))]);
    this.spare(herds, cars, me);
    const held = this.walkDogs(step, walkers, eye, sky.day);
    const beasts: Beast[] = herds.pens.flatMap((p) => p.animals ?? []);
    for (const b of beasts) if (b.kind.dog) b.sit = b.mode === 'stand' && b.no % 3 === 0 ? 1 : 0;
    picture.draw(step, [...beasts, ...this.dogs.values()], o.camera, this.ground, o.quality() === 'high' ? 2 : o.quality() === 'medium' ? 1 : 0, held);
  }

  /** Nobody is run over: an animal a car would touch is gone, and stays away until the place is built anew. */
  private spare(herds: HerdsOf, cars: readonly Mover[], me: ReturnType<Options['me']>): void {
    const all: Mover[] = me.car ? [...cars, me] : [...cars];
    for (const c of all) {
      if (Math.abs(c.speed) < 0.4) continue;
      const ahead = (c.halfLength ?? 2.4) + BUMPER + Math.min(3, Math.abs(c.speed) * 0.12);
      const side = (c.halfWidth ?? 1) + BUMPER;
      for (const p of herds.pens) {
        if (c.x < p.box.x0 - 8 || c.x > p.box.x1 + 8 || c.z < p.box.z0 - 8 || c.z > p.box.z1 + 8) continue;
        for (const b of [...(p.animals ?? [])]) {
          const [dx, dz] = [b.x - c.x, b.z - c.z];
          const far = Math.hypot(dx, dz);
          if (far > ahead + 1.5 || Math.abs(b.y - c.y) > 3) continue;
          const r = b.kind.r + b.kind.long / 2;
          // headings differ between player and traffic: the longer half counts all round unless it is known
          const hit = c.heading === undefined ? far < ahead + r : Math.abs(dx * Math.sin(c.heading) + dz * Math.cos(c.heading)) < ahead + r && Math.abs(dx * Math.cos(c.heading) - dz * Math.sin(c.heading)) < side + r;
          if (!hit) continue;
          herds.take(b);
          this.gone++;
        }
      }
    }
  }

  /** Some walkers have a dog on a lead: always the same ones, at their left side. */
  private walkDogs(dt: number, walkers: readonly Walking[], eye: { x: number; z: number }, day: number): Map<Beast, { x: number; y: number; z: number }> {
    const held = new Map<Beast, { x: number; y: number; z: number }>();
    const there = new Set<number>();
    for (const w of walkers) {
      const far = Math.hypot(w.x - eye.x, w.z - eye.z);
      const had = this.dogs.get(w.id);
      if (far > WALKED.reach + (had ? 15 : 0) || (!had && (this.dogs.size >= WALKED.most || day < 0.1))) continue;
      const luck = seeded(hash(`dog ${w.id}`));
      if (luck() > WALKED.share) continue;
      there.add(w.id);
      const ahead = w.heading + Math.PI; // walkers count from north, animals from south
      const [s, c] = [Math.sin(ahead), Math.cos(ahead)];
      // half a step ahead, on the left
      const [x, z] = [w.x + s * 0.55 + c * 0.55, w.z + c * 0.55 - s * 0.55];
      let d = had;
      if (!d) {
        const species = this.dogKinds!.breedFor(luck());
        const kind = this.kinds[species]!;
        d = { no: 1e6 + w.id, home: `walker ${w.id}`, species, kind, x, y: w.y, z, h: ahead, pitch: 0, size: 0.94 + luck() * 0.12, v: 0, graze: 0, look: 0, lie: 0, sit: 0, swing: 0, phase: 0, tint: kind.tints[Math.floor(luck() * kind.tints.length)]!, coat: ['#ffffff', 0.05 + luck() * 0.9], mode: 'walk', away: false };
        this.dogs.set(w.id, d);
      }
      const k = 1 - Math.exp(-5 * dt);
      const pace = Math.hypot(w.vx, w.vz);
      if (Math.hypot(x - d.x, z - d.z) > 4) [d.x, d.z, d.steps] = [x, z, null];
      d.x += (x - d.x) * k + w.vx * dt * (1 - k);
      d.z += (z - d.z) * k + w.vz * dt * (1 - k);
      const turn = Math.atan2(Math.sin(ahead - d.h), Math.cos(ahead - d.h));
      d.h += turn * (1 - Math.exp(-4 * dt));
      d.y = this.ground.groundAt(d.x, d.z, w.y);
      if (Math.abs(d.y - w.y) > 0.6) d.y = w.y; // on a bridge, on stairs
      d.v = pace;
      d.sit = pace < 0.05 ? 1 : 0;
      d.swing = Math.min(0.4, pace * 0.25);
      d.phase = (d.phase + (pace * dt) / Math.max(0.1, d.kind.leg)) % (2 * Math.PI);
      held.set(d, { x: w.x + c * 0.27 + s * 0.12, y: w.y + 0.86, z: w.z - s * 0.27 + c * 0.12 });
    }
    for (const id of this.dogs.keys()) if (!there.has(id)) this.dogs.delete(id);
    return held;
  }

  /** What is there now, for tests and pictures. `files`: the bodies are there. */
  state(): { files: boolean; statue: { x: number; y: number; z: number } | null; drawn: number; gone: number; dogs: number; led: { species: string; x: number; y: number; z: number }[]; animals: { species: string; x: number; y: number; z: number; mode: string; away: boolean; pen: string }[]; water: { species: string; x: number; z: number; n: number }[]; flocks: Flocks['list']; pens: { key: string; herd: string[]; x: number; z: number; there: number; room: number | null }[] } {
    return {
      statue: this.heron?.visible ? { x: this.heron.position.x, y: this.heron.position.y, z: this.heron.position.z } : null,
      files: !!this.picture, drawn: this.picture?.drawn ?? 0, gone: this.gone, dogs: this.dogs.size, led: [...this.dogs.values()].map((b) => ({ species: b.species, x: b.x, y: b.y, z: b.z })),
      animals: (this.herds?.pens ?? []).flatMap((p) => (p.animals ?? []).map((b) => ({ species: b.species, x: b.x, y: b.y, z: b.z, mode: b.mode, away: b.away, pen: p.key }))),
      water: (this.water?.groups ?? []).map((g) => ({ species: g.species, x: g.x, z: g.z, n: g.birds.length })),
      flocks: this.flocks.list,
      pens: this.ground.areas.flatMap((a) => a.pens.map((p) => ({ key: p.key, herd: p.herd, x: p.x, z: p.z, there: p.animals?.length ?? 0, room: (p as { ground?: number }).ground ?? null }))),
    };
  }
}
