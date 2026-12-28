// A large picture goes to the graphics card in strips, one in each picture of the game: in one piece it stops the game.
import * as THREE from 'three';
import { nextPicture } from './pace';

/** Only its room at first, then a strip in each picture (all at once behind the progress bar). The strips lie below one another and are closed. */
export async function inStrips(renderer: THREE.WebGLRenderer | null, strips: readonly ImageBitmap[], look: { srgb: boolean; anisotropy: number }): Promise<THREE.Texture> {
  const t = new THREE.Texture({ width: strips[0]!.width, height: strips.reduce((n, s) => n + s.height, 0) });
  if (look.srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = look.anisotropy;
  t.flipY = false; // the loader has turned it
  t.source.dataReady = false; // only its room for now
  t.needsUpdate = true;
  renderer?.initTexture(t);
  await writeStrips(renderer, strips, t);
  return t;
}

/** The strips into a texture that has its room, also one that is being shown; the rest is only closed once it is no longer `there`. */
export async function writeStrips(renderer: THREE.WebGLRenderer | null, strips: readonly ImageBitmap[], t: THREE.Texture | null, there = (): boolean => true): Promise<void> {
  const at = new THREE.Vector2();
  for (const [i, strip] of strips.entries()) {
    if (!t || !there()) {
      strip.close();
      continue;
    }
    t.generateMipmaps = i === strips.length - 1; // the smaller sizes once, at the end
    renderer?.copyTextureToTexture(new THREE.Texture(strip), t, null, at);
    at.y += strip.height;
    strip.close();
    await nextPicture();
  }
}
