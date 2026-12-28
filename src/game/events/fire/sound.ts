// What one hears of it, made in code: the two-tone horn of the engine, the roar and crackle of the burning roof, the rush of the water.
// Nothing sounds before the first key press, and nothing at all when the browser has no sound.
const NOTES = [435, 580] as const;
/** Seconds of each note. */
const EACH = 0.8;

interface Voice {
  gain: GainNode;
  set(level: number, ease?: number): void;
}

export class FireSound {
  private made: { ctx: BaseAudioContext; horn: Voice; tone: OscillatorNode; fire: Voice; water: Voice } | null = null;
  private time = 0;
  private dead = false;

  constructor(private desk: () => { ctx: BaseAudioContext; effects: AudioNode } | null) {}

  /** Shares 0 … 1. */
  update(dt: number, horn: number, fire: number, water: number): void {
    if (this.dead || (!this.made && horn + fire + water < 0.01)) return;
    const desk = this.desk();
    if (!desk) return;
    try {
      const m = (this.made ??= this.make(desk));
      this.time += dt;
      m.tone.frequency.setValueAtTime(NOTES[this.time % (EACH * 2) < EACH ? 0 : 1], m.ctx.currentTime);
      m.horn.set(horn * 0.045, 0.06);
      // it does not burn evenly
      m.fire.set(fire * 0.16 * (0.85 + 0.15 * Math.sin(this.time * 2.3) * Math.sin(this.time * 0.7)), 0.25);
      m.water.set(water * 0.1, 0.15);
    } catch {
      this.dead = true;
    }
  }

  private make({ ctx, effects }: { ctx: BaseAudioContext; effects: AudioNode }): NonNullable<FireSound['made']> {
    const voice = (from: AudioNode, type: BiquadFilterType, hz: number, q = 0.7): Voice => {
      const [filter, gain] = [ctx.createBiquadFilter(), ctx.createGain()];
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      gain.gain.value = 0;
      from.connect(filter).connect(gain).connect(effects);
      return { gain, set: (level, ease = 0.1) => void gain.gain.setTargetAtTime(level, ctx.currentTime, ease) };
    };
    const noise = (sample: (i: number) => number): AudioBufferSourceNode => {
      const [source, buffer] = [ctx.createBufferSource(), ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)];
      const s = buffer.getChannelData(0);
      for (let i = 0; i < s.length; i++) s[i] = sample(i);
      source.buffer = buffer;
      source.loop = true;
      source.start();
      return source;
    };
    // a deep roar with cracks in it
    let [low, crack] = [0, 0];
    const roar = noise(() => {
      low += (Math.random() * 2 - 1 - low) * 0.04;
      crack = Math.random() < 0.00035 ? 0.5 + Math.random() * 0.5 : crack * 0.985;
      return low * 2.6 + crack * (Math.random() * 2 - 1);
    });
    const tone = ctx.createOscillator();
    tone.type = 'sawtooth';
    tone.start();
    return { ctx, tone, horn: voice(tone, 'lowpass', 1500), fire: voice(roar, 'lowpass', 2600), water: voice(noise(() => Math.random() * 2 - 1), 'bandpass', 1900, 0.5) };
  }
}
