// Adds many pictures of the same moment up to one: targets and shaders of the photo mode (docs/dev/photo-mode.md).
// Made by look.ts only while a photo is taken, and let go of completely afterwards.
//
// The pictures are averaged as the eye would see them, not as light: each one is pressed into 0 … 1 first
// (c / (1 + e · brightest channel)) and spread again at the end. Otherwise one glint of the sun would outweigh
// all others at its pixel, and every bright edge would stay jagged.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, add = false): FullScreenQuad =>
  new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
      ...(add && { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }),
    }),
  );

/** The sum of the pictures of one piece. */
export class Sum {
  readonly target: THREE.WebGLRenderTarget;
  /** The finished light of the piece, with the glow. */
  readonly light: THREE.WebGLRenderTarget;
  private count = 0;
  private adder: FullScreenQuad;
  private spread: FullScreenQuad;
  private u = {
    tFrame: { value: null as THREE.Texture | null },
    from: { value: new THREE.Vector2() },
    sharp: { value: 1 },
    exposure: { value: 1 },
  };
  private v = {
    tSum: { value: null as THREE.Texture | null },
    tGlow: { value: null as THREE.Texture | null },
    glow: { value: 0 },
    /** Where this piece lies in the whole picture: corner and size, 0 … 1, from below. */
    place: { value: new THREE.Vector4(0, 0, 1, 1) },
    count: { value: 1 },
    exposure: this.u.exposure,
  };

  constructor(private renderer: THREE.WebGLRenderer, width: number, height: number) {
    // whole numbers of 32 bits: 16 would show steps in the sky after some dozen pictures
    const fine = renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('EXT_float_blend');
    const plain = { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
    this.target = new THREE.WebGLRenderTarget(width, height, { ...plain, type: fine ? THREE.FloatType : THREE.HalfFloatType });
    this.light = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false });
    this.adder = quad(
      `uniform sampler2D tFrame; uniform vec2 from; uniform int sharp; uniform float exposure;
      void main() {
        ivec2 p = ivec2( from ) + ivec2( gl_FragCoord.xy ) * sharp;
        vec3 sum = vec3( 0.0 );
        for ( int y = 0; y < sharp; y ++ ) for ( int x = 0; x < sharp; x ++ ) {
          vec3 c = clamp( texelFetch( tFrame, p + ivec2( x, y ), 0 ).rgb, 0.0, 6.0e4 );
          sum += c / ( 1.0 + exposure * max( c.r, max( c.g, c.b ) ) );
        }
        gl_FragColor = vec4( sum / float( sharp * sharp ), 1.0 );
      }`, this.u, true);
    this.spread = quad(
      `varying vec2 vUv; uniform sampler2D tSum, tGlow; uniform float glow, count, exposure; uniform vec4 place;
      void main() {
        vec3 c = texture2D( tSum, vUv ).rgb / count;
        c /= max( 1.0 - exposure * max( c.r, max( c.g, c.b ) ), 1.0e-4 );
        if ( glow > 0.0 ) c += glow * texture2D( tGlow, place.xy + vUv * place.zw ).rgb;
        gl_FragColor = vec4( c, 1.0 );
      }`, this.v);
  }

  clear(exposure: number): void {
    this.count = 0;
    this.u.exposure.value = exposure;
    const [colour, alpha] = [this.renderer.getClearColor(new THREE.Color()), this.renderer.getClearAlpha()];
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear(true, false, false);
    this.renderer.setClearColor(colour, alpha);
  }

  /** `fromX`, `fromY`: the lower left pixel of the piece in the picture just drawn, which has `sharp` × `sharp` for each of ours. */
  add(frame: THREE.Texture, fromX: number, fromY: number, sharp: number): void {
    this.u.tFrame.value = frame;
    this.u.from.value.set(fromX, fromY);
    this.u.sharp.value = sharp;
    const auto = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.renderer.setRenderTarget(this.target);
    this.adder.render(this.renderer);
    this.renderer.autoClear = auto;
    this.count++;
  }

  /** The average as light again, with the glow of the whole picture laid over it. */
  finish(glow: THREE.Texture | null, place: readonly [number, number, number, number] = [0, 0, 1, 1]): THREE.WebGLRenderTarget {
    this.v.tSum.value = this.target.texture;
    this.v.tGlow.value = glow;
    this.v.glow.value = glow ? 1 : 0;
    this.v.count.value = Math.max(1, this.count);
    this.v.place.value.set(...place);
    this.renderer.setRenderTarget(this.light);
    this.spread.render(this.renderer);
    return this.light;
  }

  dispose(): void {
    this.target.dispose();
    this.light.dispose();
    for (const q of [this.adder, this.spread]) {
      (q.material as THREE.Material).dispose();
      q.dispose();
    }
  }
}

/** The glow round bright things, worked out once from the whole picture, so that no piece ends in a seam. */
export class Glow {
  private pass: UnrealBloomPass;
  constructor(private renderer: THREE.WebGLRenderer, width: number, height: number, strength: number, radius: number, threshold: number) {
    this.pass = new UnrealBloomPass(new THREE.Vector2(width, height), strength, radius, threshold);
  }
  /** Uses up what is in `picture`: the pass lays its glow over it. */
  of(picture: THREE.WebGLRenderTarget): THREE.Texture {
    this.pass.render(this.renderer, picture, picture, 0, false);
    return this.pass.renderTargetsHorizontal[0]!.texture;
  }
  dispose(): void {
    this.pass.dispose();
  }
}
