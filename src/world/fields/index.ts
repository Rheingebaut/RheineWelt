// The farm fields (switch `fields`): real outlines and crops of the region, painted into the ground pictures of near and
// far tiles, with rows and relief in the ground's shader and low plants round the camera. docs/dev/fields.md.
import * as THREE from 'three';
import type { GroundAt } from '../../core/types';
import { Crops } from './crops';
import { fieldsIn, readFields, type Field, type FieldFile } from './data';
import { fieldPicture, fieldPlaces } from './ground';
import { fieldsShown, layFields, liftFields } from './tiles';

/** The region's fields; null = it has none. */
async function regionFields(): Promise<Field[] | null> {
  const load = Object.values(import.meta.glob<FieldFile>('@region/content/fields.json', { import: 'default' }))[0];
  return load ? readFields(await load()) : null;
}

export class Fields {
  readonly crops: Crops;
  private tiles = new Map<string, Field[]>();
  /** What the ground's shader knows of the tiles that are there. */
  private places = new Map<string, THREE.Vector4[]>();

  static async load(groundAt: GroundAt): Promise<Fields | null> {
    const all = await regionFields().catch((e: unknown) => {
      console.warn('world: no fields', e);
      return null;
    });
    return all && new Fields(all, groundAt);
  }

  constructor(private all: Field[], groundAt: GroundAt) {
    this.crops = new Crops(groundAt);
  }

  /** Those that reach into a tile. */
  readonly inTile = (x0: number, z0: number, size = 500): Field[] => {
    const key = `${x0},${z0}`;
    let list = this.tiles.get(key);
    if (!list) this.tiles.set(key, (list = fieldsIn(this.all, x0, z0, size)));
    return list;
  };

  /** A tile comes: its picture of classes and fields, and what the ground's shader has to know of them. */
  lay(x0: number, z0: number, map: Uint8Array): { picture: THREE.DataTexture; places: THREE.Vector4[] } {
    const fields = this.inTile(x0, z0);
    layFields(x0, z0, map, fields);
    this.crops.forget();
    const places = fieldPlaces([]);
    this.places.set(`${x0},${z0}`, places);
    this.show(x0, z0);
    return { picture: fieldPicture(map), places };
  }

  /** The season has changed and the photo of the tile with it: its rows come or go too. */
  show(x0: number, z0: number): void {
    const now = fieldPlaces(fieldsShown() ? this.inTile(x0, z0) : []);
    this.places.get(`${x0},${z0}`)?.forEach((p, i) => p.copy(now[i]!));
    this.crops.forget();
  }

  lift(x0: number, z0: number): void {
    this.places.delete(`${x0},${z0}`);
    if (liftFields(x0, z0)) this.crops.forget();
  }

  update(camera: THREE.PerspectiveCamera, share: number): void {
    this.crops.update(camera, share);
  }
}
