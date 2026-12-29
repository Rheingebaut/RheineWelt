// Switch `modelTrees`: broadleaf trees grown in Blender (tools/assets/trees) in place of the older models. Trunk, boughs and
// branches are geometry; only the sprays at the tips are pictures: twigs in winter, leaves in summer, on the same cards.
// They have a manifest of their own that is laid over the common one, so nothing of this is loaded while the switch is off.
import * as THREE from 'three';
import { isOn } from '../../core/switches';
import { barkMaterial, foliageMaterial, loadGeometry, twigsMaterial, type Part, type Species } from './foliage';
import type { VegetationManifest } from './pick-tree';
import { lowerTip } from './trunk-tip';

export const modelled = (): boolean => isOn('modelTrees');

type Variant = VegetationManifest['species'][string]['variants'][number] & {
  /** How much larger the cards are in leaf than bare, per level. */
  leaf?: number[];
  /**
   * Below high quality the near tree is drawn with so many corners of its wood, thickest first, and so many of its cards: pictures of
   * whole branches in place of wood thinner than a pixel. At high quality the cards after those are drawn; the third number is how much larger
   * they are in leaf, the fourth how many of their corners are drawn below high quality too.
   */
  medium?: [number, number, number, number];
};

interface ModelManifest {
  species: Record<string, Omit<VegetationManifest['species'][string], 'variants'> & { twigs: string; /** Kinds whose bark and leaves these are. */ bark?: string; leaves?: string; /** The file of the large trees. */ large?: string; variants: Variant[] }>;
  far: { color: string; normal: string; views: number; rows: number; blocks: number; /** Rows of the older species in this sheet. */ kept: Record<string, number> };
}

export interface ModelTrees {
  manifest: VegetationManifest;
  /** Kinds that come from here. */
  ids: ReadonlySet<string>;
  far: ModelManifest['far'];
  load(id: string): Promise<{ bare: () => Promise<Species>; leafy: () => Promise<Species> }>;
}

/** Trees the register or the map names, and where a tree without a name may be a Norway maple. */
const LATIN: Record<string, string> = { Acer: 'maple' };
const MAPLES: Record<string, number> = { street: 2, park: 2, garden: 1 };

/** The common manifest with these trees in it. */
export async function loadModelTrees(base: string, common: VegetationManifest): Promise<ModelTrees> {
  const r = await fetch(`${base}trees/manifest.json`);
  if (!r.ok) throw new Error('trees/manifest.json: not found');
  const own = (await r.json()) as ModelManifest;
  const species = { ...common.species };
  for (const [id, s] of Object.entries(species)) species[id] = { ...s, variants: s.variants.map((v) => (v.impostor ? { ...v, impostor: { ...v.impostor, row: own.far.kept[v.id] ?? 0 } } : v)) };
  Object.assign(species, own.species);
  const { latin, rules } = common.treeRules;
  const known = own.species['maple'] !== undefined;
  const manifest: VegetationManifest = {
    ...common,
    species,
    treeRules: {
      latin: known ? { ...latin, ...LATIN } : latin,
      rules: rules.map((q) => {
        const n = known && (q.kind ?? 'broadleaf') === 'broadleaf' && q.h[0] >= 7.5 && !q.slim ? (q.setting ? Math.max(0, ...q.setting.map((s) => MAPLES[s] ?? 0)) : MAPLES['garden']!) : 0;
        return n ? { ...q, models: [...q.models, ['maple', n] as [string, number]] } : q;
      }),
    },
  };
  const picture = pictures(`${base}trees/textures/`);
  const load = async (id: string): ReturnType<ModelTrees['load']> => {
    const m = own.species[id]!;
    const [parts, bark, barkN] = await Promise.all([Promise.all([m.file, ...(m.large ? [m.large] : [])].map((f) => loadGeometry(base + f))).then((all) => new Map(all.flatMap((q) => [...q].map(([n, list]) => [n, list.map(metres)] as const)))), picture.plain(`bark_${m.bark ?? id}`, true), picture.plain(`bark_${m.bark ?? id}_n`, false)]);
    for (const v of m.variants) lowerTip(v.nodes.map((n) => parts.get(n)!));
    for (const t of [bark, barkN]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const like = (o: object): THREE.MeshStandardMaterial => o as THREE.MeshStandardMaterial;
    const wood = barkMaterial(like({ name: `wood_${id}`, map: bark, normalMap: barkN, normalScale: new THREE.Vector2(1, 1), userData: {} }));
    const made = (cards: THREE.MeshLambertMaterial, inLeaf: boolean): Species => ({
      id,
      variants: m.variants.map((v) => ({
        ...v,
        lods: v.nodes.map((n, level) =>
          parts.get(n)!.map((geometry, k): Part => {
            const near = !level && v.medium;
            const shown = !inLeaf ? geometry : k ? larger(geometry, v.leaf?.[level] ?? 1, near ? near[1] / 1.5 : Infinity, near ? near[2] : 1) : near ? same(geometry) : geometry;
            // [first corner, corners] below high quality and at high quality; in leaf the finest wood is hidden, so it is not drawn
            if (near) shown.userData['parts'] = k ? [[0, near[1] + near[3]], [near[1], Infinity]] : [[0, near[0]], [0, inLeaf ? near[0] : Infinity]];
            return { geometry: shown, material: k ? cards : wood };
          }),
        ),
      })),
    });
    let [bare, leafy]: (Promise<Species> | null)[] = [null, null];
    return {
      bare: () =>
        (bare ??= Promise.all([picture.levelled(`twig_${m.twigs}`), picture.levelled(`twig_${m.twigs}_cut`)]).then(([map, shadowMap]) =>
          made(twigsMaterial(like({ name: `twigs_${id}`, map, normalMap: picture.flat, normalScale: new THREE.Vector2(1, 1), userData: { translucency: 0, shadowCut: 0.45, shadowMap, shadowless: m.variants.some((v) => v.medium) } })), false),
        )),
      leafy: () =>
        (leafy ??= Promise.all([picture.levelled(`leaf_${m.leaves ?? id}`), picture.plain(`leaf_${m.leaves ?? id}_n`, false)]).then(([map, normalMap]) =>
          made(foliageMaterial(like({ name: `leaves_${id}`, map, normalMap, normalScale: new THREE.Vector2(0.6, 0.6), userData: { foliage: true, turns: true } })), true),
        )),
    };
  };
  return { manifest, ids: new Set(Object.keys(own.species)), far: own.far, load };
}

/** Places and picture coordinates come as whole numbers (pack.mjs). */
export function metres(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const [name, n, by] of [['position', 3, 1 / 512], ['uv', 2, 1 / 1024]] as const) {
    const from = g.getAttribute(name);
    if (!(from.array instanceof Int16Array)) continue;
    const to = new Float32Array(from.count * n);
    for (let i = 0; i < from.count; i++) for (let k = 0; k < n; k++) to[i * n + k] = from.getComponent(i, k) * by;
    g.setAttribute(name, new THREE.BufferAttribute(to, n));
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** The same cards, each grown about its foot (its first two corners): small twigs in winter, a closed crown in summer. */
/** The first `n` corners grow by `by`, the rest by `rest`. */
function larger(cards: THREE.BufferGeometry, by: number, n: number, rest: number): THREE.BufferGeometry {
  const from = cards.getAttribute('position');
  const to = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i += 4)
    for (let k = 0; k < 3; k++) {
      const foot = (from.getComponent(i, k) + from.getComponent(i + 1, k)) / 2;
      for (let j = i; j < i + 4; j++) to[j * 3 + k] = foot + (from.getComponent(j, k) - foot) * (i < n ? by : rest);
    }
  const g = same(cards);
  g.setAttribute('position', new THREE.BufferAttribute(to, 3));
  g.computeBoundingSphere();
  return g;
}

/** The same corners once more, to draw another part of them. */
function same(from: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(from.attributes)) g.setAttribute(name, a);
  return g.setIndex(from.index);
}

/** Loads each picture once. */
function pictures(base: string) {
  const got = new Map<string, Promise<THREE.Texture>>();
  const once = (name: string, make: () => Promise<THREE.Texture>): Promise<THREE.Texture> => {
    let t = got.get(name);
    if (!t) got.set(name, (t = make()));
    return t;
  };
  const asIs = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const;
  const decode = async (name: string): Promise<ImageBitmap> => {
    const r = await fetch(`${base}${name}.webp`);
    if (!r.ok) throw new Error(`${name}.webp: not found`);
    return createImageBitmap(await r.blob(), asIs);
  };
  const texture = (image: ImageBitmap, srgb: boolean): THREE.Texture => {
    const t = new THREE.Texture(image as unknown as HTMLImageElement);
    t.flipY = false;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  flat.needsUpdate = true;
  return {
    flat,
    plain: (name: string, srgb: boolean) => once(name, async () => texture(await decode(name), srgb)),
    /** A sheet that brings its own small levels: the picture at the left, the levels stacked at its right side. */
    levelled: (name: string) =>
      once(name, async () => {
        const all = await decode(name);
        const [w, h] = [(all.width * 2) / 3, all.height];
        const levels = [createImageBitmap(all, 0, 0, w, h, asIs)];
        for (let y = 0, a = w / 2, b = h / 2; b >= 1; y += b, a /= 2, b /= 2) levels.push(createImageBitmap(all, w, y, a, b, asIs));
        const made = await Promise.all(levels);
        all.close();
        const t = texture(made[0]!, true);
        t.mipmaps = made as unknown as typeof t.mipmaps;
        t.generateMipmaps = false;
        return t;
      }),
  };
}
