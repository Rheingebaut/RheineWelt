// Draws the clouds into a round map of the sky, a small piece with every picture, and fades from the last map to the new one.
// See ../README.md. The targets it draws into are made by `src/world/look.ts`.
import * as THREE from 'three';
import { between, clamp, mix } from '../sums';
import { FIELDS, MARCH } from './shaders';
import { PIECE, coarser, emptyPiece } from './shapes';
import type { ShapesAnswer, ShapesRequest } from './worker';

/** For each level: pixels of the map, shortest step in a cloud (m) and as a share of the way there, pixels of the fields, seconds for a map, rows drawn at once. */
const LEVELS = [
  [1280, 19, 0.0035, 1024, 8, 64],
  [1536, 10, 0.0027, 1280, 5.6, 128],
] as const;
/** Pixels of the tiles a map is drawn in. */
const TILE = 128;
/** Height of the clouds' base over the ground, metres. */
const BASE = 1650;
/** How much the clouds come nearer when the viewer climbs. */
const CLIMB = 0.5;
/** Seconds for a map when the weather or the hour was set and did not come by itself. */
const HURRY = 1.2;
/** The viewer moved farther than this at once: he was put there, and the clouds stay over him, metres. */
const JUMP = 60;

export interface CloudState {
  /** Eye of the viewer, and how high it is over the ground. */
  eye: THREE.Vector3;
  high: number;
  /** Way the wind has carried the clouds. */
  wind: { x: number; z: number };
  /** Direction their light comes from. */
  light: THREE.Vector3;
  /** 0.2 = a clear day, 1 = closed; how thick they are, metres; seconds they have been growing; rain 0 … 1. */
  cover: number;
  thick: number;
  age: number;
  rain: number;
}

type MakeTarget = (size: number, half: boolean) => THREE.WebGLRenderTarget;
interface Map { rt: THREE.WebGLRenderTarget; x: number; z: number; high: number }

/** Tiles that hold some of the round sky. */
const tilesOf = (size: number): [number, number][] =>
  Array.from({ length: (size / TILE) ** 2 }, (_, n): [number, number] => [n % (size / TILE), Math.floor((n * TILE) / size)]).filter(
    (t) => Math.hypot(...t.map((v) => Math.max(0, Math.abs(((2 * v + 1) * TILE) / size - 1) - TILE / size))) < 1.01,
  );

function volume(data: Uint8Array<ArrayBuffer>, across: number, up: number, format: THREE.PixelFormat, endless: boolean): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(data, across, up, across);
  t.format = format;
  t.wrapS = t.wrapR = THREE.RepeatWrapping;
  t.wrapT = endless ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.unpackAlignment = 1;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class CloudMap {
  /** For the shader of the sky (`CLOUDS_AT`). */
  readonly uniforms = {
    uCloudsWas: { value: null as THREE.Texture | null },
    uClouds: { value: null as THREE.Texture | null },
    uCloudsMoved: { value: new THREE.Vector4() },
    uCloudsHigh: { value: new THREE.Vector3() },
    uCloudsNew: { value: 1 },
  };
  /** Maps finished so far, and whether the shapes are there: for tests. */
  made = 0;
  ready = false;
  /** Settled once the shapes are there, or cannot be had: then the sky stays without heaps. */
  readonly shapes: Promise<void>;
  private maps: Map[];
  private fields: THREE.WebGLRenderTarget;
  private part = 0;
  private row = 0;
  private due = 0;
  private hurry = 0;
  private first = true;
  private at = { x: 0, z: 0 };
  private eye: THREE.Vector3 | null = null;
  private whole: Uint8Array<ArrayBuffer> = emptyPiece();
  private fine: boolean | null = null;
  private puffs: Uint8Array | null = null;
  private noiseData: Uint8Array | null = null;
  private u: Record<string, THREE.IUniform>;
  private marchScene = new THREE.Scene();
  private fieldScene = new THREE.Scene();
  private fieldSize: THREE.IUniform;
  private camera = new THREE.Camera();
  private tiles = new globalThis.Map<number, [number, number][]>();

  constructor(private renderer: THREE.WebGLRenderer, make: MakeTarget, file: string, private level: () => number) {
    const [size, , , fields] = LEVELS[level()]!;
    this.maps = [0, 1, 2].map(() => ({ rt: make(size, false), x: 0, z: 0, high: 0 }));
    this.fields = make(fields, true);
    const grey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1);
    grey.needsUpdate = true;
    const shared = {
      uShape: { value: volume(new Uint8Array(8 * 2).fill(128), 2, 2, THREE.RGFormat, true) },
      uPiece: { value: volume(coarser(this.whole), PIECE.N / 2, PIECE.M, THREE.RGBAFormat, false) },
      uNoise: { value: grey as THREE.Texture },
      uAt: { value: new THREE.Vector2() },
      uCover: { value: 0 },
      uThick: { value: 1 },
      uAge: { value: 0 },
      uLight: { value: new THREE.Vector3(0, 1, 0) },
    };
    this.u = {
      ...shared, uFields: { value: this.fields.texture }, uSize: { value: size }, uFine: { value: new THREE.Vector2() },
      uNear: { value: 1 }, uHigh: { value: 0 }, uRain: { value: 0 },
    };
    this.fieldSize = { value: fields };
    const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const sheet = (name: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines = {}): THREE.Mesh => {
      const m = new THREE.Mesh(shape, new THREE.ShaderMaterial({
        name, fragmentShader, uniforms, defines, vertexShader: 'void main() { gl_Position = vec4( position.xy, 1.0, 1.0 ); }', depthTest: false, depthWrite: false, toneMapped: false,
      }));
      m.frustumCulled = false;
      return m;
    };
    this.marchScene.add(sheet('clouds', MARCH, this.u, { MAPPED: 1 }));
    this.fieldScene.add(sheet('clouds-fields', FIELDS, { ...shared, uSize: this.fieldSize }));
    this.shapes = this.fetch(file);
  }

  private fetch(file: string): Promise<void> {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    return new Promise<void>((done) => {
      const end = (why?: string): void => {
        worker.terminate();
        if (why) console.warn('clouds:', why);
        done();
      };
      worker.onerror = (e) => end(e.message || 'the worker does not start');
      worker.onmessage = ({ data }: MessageEvent<ShapesAnswer>) => {
        if (!data.puffs || !data.noise || !data.piece) return end(data.error ?? 'no shapes');
        const u = this.u;
        (u.uShape!.value as THREE.Data3DTexture).dispose();
        u.uShape!.value = volume(data.puffs, 64, 64, THREE.RGFormat, true);
        const noise = new THREE.DataTexture(data.noise, 256, 256);
        noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
        noise.minFilter = THREE.LinearMipmapLinearFilter;
        noise.magFilter = THREE.LinearFilter;
        noise.generateMipmaps = true;
        noise.needsUpdate = true;
        (u.uNoise!.value as THREE.Texture).dispose();
        u.uNoise!.value = noise;
        [this.puffs, this.noiseData, this.whole] = [data.puffs, data.noise, data.piece];
        this.fine = null;
        this.first = this.ready = true;
        end();
      };
      worker.postMessage({ ticket: 1, url: new URL(file, globalThis.location.href).href } satisfies ShapesRequest);
    });
  }

  /** Once per picture, before it is drawn. */
  update(s: CloudState, dt: number): void {
    const level = clamp(this.level(), 0, LEVELS.length - 1);
    const [size, step, share, fields, seconds, rows] = LEVELS[level]!;
    const u = this.u;
    if (this.fine !== level > 0) {
      this.fine = level > 0;
      (u.uPiece!.value as THREE.Data3DTexture).dispose();
      u.uPiece!.value = this.fine ? volume(this.whole, PIECE.N, PIECE.M, THREE.RGBAFormat, false) : volume(coarser(this.whole), PIECE.N / 2, PIECE.M, THREE.RGBAFormat, false);
      this.part = this.row = 0;
    }
    if (this.eye && this.eye.distanceTo(s.eye) < JUMP) {
      this.at.x += s.eye.x - this.eye.x;
      this.at.z += s.eye.z - this.eye.z;
    }
    (this.eye ??= new THREE.Vector3()).copy(s.eye);
    const [x, z] = [this.at.x - s.wind.x, this.at.z - s.wind.z];
    const high = clamp(s.high * CLIMB, 0, BASE / 2);
    const next = this.maps[2]!;
    // set by hand: what is being drawn is out of date, and the sky has to follow within two short maps
    const far = Math.abs(s.cover - (u.uCover!.value as number)) > 0.06 || Math.abs(s.rain - (u.uRain!.value as number)) > 0.25 || s.light.angleTo(u.uLight!.value as THREE.Vector3) > 0.12;
    if (far && !this.first) {
      this.hurry = 2;
      this.part = this.row = 0;
    }
    if (this.part === 0 && this.row === 0) {
      if (next.rt.width !== size) next.rt.setSize(size, size);
      if (this.fields.width !== fields) this.fields.setSize(fields, fields);
      Object.assign(next, { x, z, high });
      u.uSize!.value = size;
      (u.uFine!.value as THREE.Vector2).set(step, share);
      u.uNear!.value = level > 0 ? 1 : 0;
      this.fieldSize.value = fields;
      (u.uAt!.value as THREE.Vector2).set(x, z);
      (u.uLight!.value as THREE.Vector3).copy(s.light);
      u.uCover!.value = s.cover;
      u.uThick!.value = s.thick;
      u.uAge!.value = s.age;
      u.uHigh!.value = high;
      u.uRain!.value = s.rain;
    }
    const strips = this.fields.width / TILE;
    let tiles = this.tiles.get(next.rt.width);
    if (!tiles) this.tiles.set(next.rt.width, (tiles = tilesOf(next.rt.width)));
    const steps = (tiles.length * TILE) / rows;
    const wait = (this.hurry > 0 ? HURRY : seconds) / steps;
    let finished = false;
    if (this.first) {
      this.draw(this.fields, this.fieldScene);
      this.draw(next.rt, this.marchScene);
      finished = true;
    } else if (dt > 0 && this.part < strips) {
      this.draw(this.fields, this.fieldScene, 0, TILE * this.part++, this.fields.width, TILE);
    } else if (dt > 0) {
      this.due += dt;
      // in a hurry several pieces in one picture, but never so many that it stands still
      for (let i = 0; i < (this.hurry > 0 ? 6 : 1) && this.due >= wait && this.part - strips < tiles.length; i++) {
        const [tx, tz] = tiles[this.part - strips]!;
        this.draw(next.rt, this.marchScene, tx * TILE, tz * TILE + this.row, TILE, rows);
        this.row += rows;
        if (this.row >= TILE) [this.row, this.part] = [0, this.part + 1];
        this.due -= wait;
      }
      this.due = Math.min(this.due, wait);
      finished = this.part === strips + tiles.length;
    }
    if (finished) {
      this.part = this.row = 0;
      this.maps.push(this.maps.shift()!);
      this.made++;
      this.hurry = Math.max(0, this.hurry - 1);
    }
    if (this.first) this.maps[0]!.x = NaN; // nothing to fade from
    this.first = false;
    const now = this.maps[1]!;
    const old = Number.isNaN(this.maps[0]!.x) ? now : this.maps[0]!;
    this.uniforms.uCloudsWas.value = old.rt.texture;
    this.uniforms.uClouds.value = now.rt.texture;
    this.uniforms.uCloudsMoved.value.set(x - old.x, z - old.z, x - now.x, z - now.z);
    this.uniforms.uCloudsHigh.value.set(old.high, now.high, high);
    this.uniforms.uCloudsNew.value = this.part < strips ? 0 : Math.min(1, (this.part - strips + (this.row + rows * Math.min(1, this.due / wait)) / TILE) / tiles.length);
  }

  /** How much of the sun the clouds before it take, 0 … 1: the same sum along a ray as in the shader. */
  before(sun: THREE.Vector3, s: CloudState): number {
    if (!this.puffs || !this.noiseData) return 0;
    const [noise, shape, piece] = [this.noiseData, this.puffs, this.whole];
    const { N, M, W, H, K } = PIECE;
    const [x0, z0] = [this.at.x - s.wind.x, this.at.z - s.wind.z];
    const up = Math.max(sun.y, 0.08);
    const shut = between(0.5, 0.8, s.cover);
    const around = (v: number, n: number): number => ((v % n) + n) % n;
    const texel = (x: number, y: number): number => noise[(around(y, 256) * 256 + around(x, 256)) * 4]! / 255;
    const n2 = (px: number, pz: number): number => {
      const [a, b] = [px * 256 - 0.5, pz * 256 - 0.5];
      const [i, j] = [Math.floor(a), Math.floor(b)];
      return mix(mix(texel(i, j), texel(i + 1, j), a - i), mix(texel(i, j + 1), texel(i + 1, j + 1), a - i), b - j);
    };
    const cell = (v: number): number => around(Math.floor(v * 64), 64);
    const metres = (b: number): number => {
      const t = b / 127.5 - 1;
      return (K * t) / (1 - Math.abs(t));
    };
    const body = (x: number, h: number, z: number): number => {
      const kind = n2(x / 43e3 + 0.13, z / 43e3 + 0.13);
      const tall = mix((mix(0.8, 1, between(0.25, 0.75, kind)) * s.thick) / 1500, mix(0.34, 1, between(0.35, 0.75, kind)), shut);
      let v = 0;
      if (shut < 1) {
        const crowd = mix((n2((x + s.age * 3) / 8e4 + 0.24, (z - s.age * 2.5) / 8e4 + 0.24) - 0.5) * 1.1 + (s.cover - 0.2) * 3.2 + 0.36, 0.9, 0.85 * between(6e3, 17e3, Math.hypot(x - x0, z - z0)));
        const l = [
          ((x + 2400 * Math.sin(z / 9100 + 1.5 * Math.sin(x / 13700))) / W + 0.35) * N - 0.5,
          clamp((h / tall / H) * M - 0.5, 0, M - 1.01),
          ((z + 2400 * Math.sin(x / 8300 + 1.5 * Math.sin(z / 11900))) / W + 0.35) * N - 0.5,
        ] as const;
        const f = l.map(Math.floor) as [number, number, number];
        let [few, many] = [0, 0];
        for (let e = 0; e < 8; e++) {
          const t = [e & 1, (e >> 1) & 1, e >> 2] as const;
          const w = t.reduce<number>((sum, on, n) => sum * (on ? l[n]! - f[n]! : 1 - l[n]! + f[n]!), 1);
          const r = ((around(f[2] + t[2], N) * M + f[1] + t[1]) * N + around(f[0] + t[0], N)) * 4;
          few += w * piece[r]!;
          many += w * piece[r + 1]!;
        }
        v = ((mix(metres(few), metres(many), clamp(crowd, 0, 1)) + 250 * Math.min(crowd, 0) + 90 * Math.max(crowd - 1, 0)) * Math.min(tall, 1)) / 600;
      }
      if (shut > 0) {
        const o = n2(x / 15e3, z / 15e3) * 0.62 + kind * 0.35 + n2(x / 5200 + 0.37, z / 5200 + 0.37) * 0.23;
        const g = h / s.thick / tall;
        const c = shape[((cell(z / 2400) * 64 + cell(((h + BASE) * 0.75 + x * 0.13 + z * 0.19 - 0.5 * s.age) / 2400)) * 64 + cell(x / 2400)) * 2]! / 255 - 0.5;
        v = mix(v, Math.min((o - mix(0.86, 0.12, s.cover)) * mix(3.2, 2.2, s.cover), 1) - g * (0.35 + 0.6 * g) + c * 0.9 * mix(0.15, 1, between(0, 0.5, g)), shut);
      }
      return v;
    };
    const step = (0.8 * s.thick) / up / 16;
    let sum = 0;
    for (let t = 0; t < 16 && sum < 400; t++) {
      const l = BASE / up + (t + 0.5) * step;
      sum += step * clamp(body(x0 + sun.x * l, up * l - BASE, z0 + sun.z * l) * 6, 0, 1);
    }
    return 1 - Math.exp(-sum * 0.012);
  }

  private draw(to: THREE.WebGLRenderTarget, scene: THREE.Scene, ...part: [number, number, number, number] | []): void {
    const r = this.renderer;
    const [clear, was] = [r.autoClear, r.getRenderTarget()];
    r.autoClear = false;
    to.scissorTest = part.length > 0;
    if (part.length) to.scissor.set(...part);
    r.setRenderTarget(to);
    r.render(scene, this.camera);
    r.setRenderTarget(was);
    r.autoClear = clear;
  }
}
