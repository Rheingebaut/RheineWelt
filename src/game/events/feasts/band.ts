// What one hears of the procession: a small brass band that plays lantern songs, voices of children that join in while they keep
// up, and the hooves of the horse. All of it is made in code: each tune is worked out once, beside the game, and then played.
import { chord, hertz, read, TUNES, under, type Tune } from './tunes';

const RATE = 24000;
const TAIL = 0.9;
/** Verses of a tune before the next one comes. */
const VERSES = 2;
/** Metres at which the band is half as loud. */
const HALF = 26;
const LOUD = 0.34;

interface Piece {
  brass: AudioBuffer;
  voices: AudioBuffer;
  seconds: number;
}

function noise(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 77;
  for (let i = 0; i < d.length; i++) d[i] = ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return b;
}
const wave = (ctx: BaseAudioContext, parts: readonly number[]): PeriodicWave => ctx.createPeriodicWave(new Float32Array(parts.length + 1), new Float32Array([0, ...parts]));

/** Works a tune out: the band, and the voices alone. */
export async function render(tune: Tune): Promise<Piece> {
  const beat = 60 / tune.tempo;
  const { notes, long } = read(tune);
  const seconds = long * beat;
  const room = (): OfflineAudioContext => new OfflineAudioContext(1, Math.ceil((seconds + TAIL) * RATE), RATE);
  const [a, b] = [room(), room()];

  const blow = (ctx: OfflineAudioContext, to: AudioNode, w: PeriodicWave, key: number, at: number, len: number, loud: number, bright: number, off = 0): void => {
    const o = ctx.createOscillator();
    o.setPeriodicWave(w);
    o.frequency.value = hertz(key);
    o.detune.setValueAtTime(off - 28, at);
    o.detune.linearRampToValueAtTime(off, at + 0.05); // lips find the note
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 0.4;
    f.frequency.setValueAtTime(bright * 0.35, at);
    f.frequency.linearRampToValueAtTime(bright, at + 0.07);
    f.frequency.setTargetAtTime(bright * 0.6, at + 0.09, 0.15);
    const g = ctx.createGain();
    const end = at + Math.max(0.09, len * 0.9);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + 0.03);
    g.gain.setTargetAtTime(loud * 0.75, at + 0.05, 0.12);
    g.gain.setTargetAtTime(0, end, 0.035);
    o.connect(f).connect(g).connect(to);
    o.start(at);
    o.stop(end + 0.3);
  };

  // the street throws a little of it back
  const out = a.createGain();
  out.gain.value = 0.5;
  out.connect(a.destination);
  for (const [t, k] of [[0.043, 0.22], [0.097, 0.13], [0.171, 0.08]] as const) {
    const d = a.createDelay(0.3);
    d.delayTime.value = t;
    const g = a.createGain();
    g.gain.value = k;
    out.connect(d).connect(g).connect(a.destination);
  }
  const trumpet = wave(a, [1, 0.92, 0.8, 0.62, 0.47, 0.34, 0.24, 0.16, 0.1, 0.06]);
  const horn = wave(a, [1, 0.55, 0.3, 0.14, 0.07, 0.03]);
  const tuba = wave(a, [1, 0.62, 0.34, 0.2, 0.1, 0.05]);
  const bars = tune.chords.split(' ').map((c) => chord(c));
  const barAt = (beats: number): (typeof bars)[number] => bars[Math.max(0, Math.min(bars.length - 1, Math.floor((beats - tune.pickup) / tune.beats + 1e-6)))]!;
  for (const n of notes) {
    const [at, len] = [n.at * beat, n.long * beat];
    blow(a, out, trumpet, n.key, at, len, 0.17, 3600, 4);
    blow(a, out, trumpet, n.key, at + 0.011, len, 0.12, 3000, -6);
    blow(a, out, horn, under(n.key, barAt(n.at).keys), at + 0.006, len, 0.13, 1900);
  }
  const hiss = noise(a, 0.3);
  const hit = (at: number, tone: number, fall: number, loud: number, type: BiquadFilterType): void => {
    const s = a.createBufferSource();
    s.buffer = hiss;
    const f = a.createBiquadFilter();
    f.type = type;
    f.frequency.value = tone;
    const g = a.createGain();
    g.gain.setValueAtTime(loud, at);
    g.gain.exponentialRampToValueAtTime(0.0005, at + fall);
    s.connect(f).connect(g).connect(out);
    s.start(at);
    s.stop(at + fall);
  };
  const boom = (at: number): void => {
    const o = a.createOscillator();
    o.frequency.setValueAtTime(105, at);
    o.frequency.exponentialRampToValueAtTime(52, at + 0.11);
    const g = a.createGain();
    g.gain.setValueAtTime(0.5, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.28);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + 0.3);
    hit(at, 900, 0.03, 0.12, 'lowpass');
  };
  // tuba and big drum on the heavy beats, horns and side drum between them; the last bar is short by the notes before the first one
  const heavy = tune.beats === 6 ? 3 : 2;
  bars.forEach((c, i) => {
    for (let k = 0; k < tune.beats; k++) {
      const at = (tune.pickup + i * tune.beats + k) * beat;
      if (at >= seconds - 1e-6) return;
      if (k % heavy === 0) {
        blow(a, out, tuba, c.root + (k ? 7 : 0) - (k && c.root > 31 ? 12 : 0), at, beat * heavy * 0.6, 0.34, 900);
        boom(at);
      } else if (tune.beats !== 6 || k % 3 === 2) {
        for (const key of c.keys) blow(a, out, horn, key, at, beat * 0.45, 0.045, 1500);
        hit(at, 2600, 0.09, 0.1, 'highpass');
      }
    }
  });

  // children: three soft voices on "la", each a little beside the note, through the two loudest bands of an open vowel
  const mouth = b.createGain();
  for (const [f, k] of [[950, 1], [1500, 0.55], [2900, 0.12]] as const) {
    const p = b.createBiquadFilter();
    p.type = 'bandpass';
    p.frequency.value = f;
    p.Q.value = 3.2;
    const g = b.createGain();
    g.gain.value = k;
    mouth.connect(p).connect(g).connect(b.destination);
  }
  const throat = wave(b, Array.from({ length: 14 }, (_, i) => 1 / (i + 1) ** 1.15));
  const shake = b.createOscillator();
  shake.frequency.value = 5.3;
  const wide = b.createGain();
  wide.gain.value = 14;
  shake.connect(wide);
  shake.start();
  for (const n of notes) [-17, 3, 21].forEach((off, i) => {
    const at = n.at * beat + 0.02 + i * 0.017;
    const o = b.createOscillator();
    o.setPeriodicWave(throat);
    o.frequency.value = hertz(n.key);
    o.detune.value = off;
    wide.connect(o.detune);
    const g = b.createGain();
    const end = at + n.long * beat * 0.86;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.16, at + 0.05);
    g.gain.setTargetAtTime(0, end, 0.05);
    o.connect(g).connect(mouth);
    o.start(at);
    o.stop(end + 0.35);
  });
  const [brass, voices] = await Promise.all([a.startRendering(), b.startRendering()]);
  return { brass, voices, seconds };
}

export interface Heard {
  /** Where the band walks and where the player's ear is; heading of the ear. */
  band: { x: number; z: number };
  ear: { x: number; z: number; heading: number };
  /** 0..1: how many children sing. */
  voices: number;
  plays: boolean;
}

export class Band {
  private pieces = new Map<string, Piece>();
  private work: Promise<void> | null = null;
  private out: { level: GainNode; voices: GainNode; side: StereoPannerNode } | null = null;
  private playing: AudioBufferSourceNode[] = [];
  /** The context's time at which the next verse begins, and what it is. */
  private next = 0;
  private verse = 0;
  private only: string | null = null;
  private hoof: AudioBuffer | null = null;

  constructor(private desk: () => { ctx: BaseAudioContext; effects: AudioNode } | null, private tunes: readonly Tune[] = TUNES) {}

  /** Works out the tunes, one after the other. */
  prepare(): void {
    this.work ??= (async () => {
      for (const t of this.tunes) this.pieces.set(t.id, await render(t));
    })().catch((e: unknown) => console.warn('the band has no notes', e));
  }

  /** Only this tune from now on, at once; null = all in turn. */
  solo(id: string | null): void {
    if (id === this.only) return;
    this.only = id;
    this.quiet(0.5);
  }

  private quiet(fade: number): void {
    const now = this.out?.level.context.currentTime ?? 0;
    for (const s of this.playing) s.stop(now + fade);
    this.playing = [];
    this.next = 0;
  }

  update(h: Heard): void {
    const desk = this.desk();
    if (!desk || !this.pieces.size) return;
    const { ctx } = desk;
    if (!this.out) {
      const [level, voices, side] = [ctx.createGain(), ctx.createGain(), ctx.createStereoPanner()];
      level.gain.value = voices.gain.value = 0;
      voices.connect(level).connect(side).connect(desk.effects);
      this.out = { level, voices, side };
    }
    const [dx, dz] = [h.band.x - h.ear.x, h.band.z - h.ear.z];
    const far = Math.hypot(dx, dz);
    const loud = h.plays ? LOUD / (1 + (far / HALF) ** 2) : 0;
    const now = ctx.currentTime;
    const { level, voices, side } = this.out;
    level.gain.setTargetAtTime(loud, now, 0.25);
    voices.gain.setTargetAtTime(0.9 * h.voices, now, 0.8);
    side.pan.setTargetAtTime(far > 1 ? (0.6 * (dx * Math.cos(h.ear.heading) - dz * Math.sin(h.ear.heading))) / far : 0, now, 0.2);
    if (loud < 0.004) return void (this.playing.length && this.quiet(0.6));
    if (now < this.next - 0.25) return;
    const id = this.only ?? this.tunes[Math.floor(this.verse / VERSES) % this.tunes.length]!.id;
    const piece = this.pieces.get(id) ?? this.pieces.values().next().value!;
    const at = Math.max(now + 0.05, this.next);
    this.playing = [[piece.brass, level], [piece.voices, voices]].map(([buffer, to]) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer as AudioBuffer;
      s.connect(to as GainNode);
      s.start(at);
      return s;
    });
    this.next = at + piece.seconds;
    this.verse++;
  }

  /** One hoof on the paving. */
  step(gain: number, n: number): void {
    const desk = this.desk();
    if (!desk || gain < 0.01) return;
    const { ctx } = desk;
    if (!this.hoof) {
      const rate = ctx.sampleRate;
      this.hoof = ctx.createBuffer(1, Math.ceil(rate * 0.12), rate);
      const d = this.hoof.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / rate;
        d[i] = 0.55 * Math.sin(6.283 * 640 * t) * Math.exp(-t * 85) + 0.4 * Math.sin(6.283 * 1130 * t + 0.4) * Math.exp(-t * 120) + 0.3 * (Math.random() * 2 - 1) * Math.exp(-t * 260);
      }
    }
    const s = ctx.createBufferSource();
    s.buffer = this.hoof;
    s.playbackRate.value = [1, 0.88, 1.07, 0.94][n % 4]!;
    const g = ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(desk.effects);
    s.start();
  }

  /** One shot of a small-bore rifle, not far away. */
  crack(): void {
    const desk = this.desk();
    if (!desk) return;
    const { ctx } = desk;
    if (!this.shot) {
      const rate = ctx.sampleRate;
      this.shot = ctx.createBuffer(1, Math.ceil(rate * 0.5), rate);
      const d = this.shot.getChannelData(0);
      let low = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / rate;
        const n = Math.random() * 2 - 1;
        low += (n - low) * 0.09;
        // the snap, the push, and what comes back from the palace
        d[i] = 0.7 * n * Math.exp(-t * 210) + 1.6 * low * Math.exp(-t * 32) + (t > 0.13 ? 0.35 * low * Math.exp(-(t - 0.13) * 14) : 0);
      }
    }
    const s = ctx.createBufferSource();
    s.buffer = this.shot;
    s.playbackRate.value = 0.95 + 0.1 * Math.random();
    const g = ctx.createGain();
    g.gain.value = 0.4;
    s.connect(g).connect(desk.effects);
    s.start();
  }
  private shot: AudioBuffer | null = null;

  stop(): void {
    this.quiet(0.4);
    this.only = null;
    this.verse = 0;
    const { out } = this;
    this.out = null;
    if (out) setTimeout(() => out.side.disconnect(), 1500);
  }

  /** For tests: the tunes that are ready, and the loudest sample of each. */
  ready(): Record<string, { seconds: number; brass: number; voices: number }> {
    const peak = (b: AudioBuffer): number => b.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    return Object.fromEntries([...this.pieces].map(([id, p]) => [id, { seconds: p.seconds, brass: peak(p.brass), voices: peak(p.voices) }]));
  }
}
