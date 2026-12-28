// The train's sound in the audio thread: gets what the train does, gives what one hears.
import { RAIL_KINDS } from './kinds';
import { RailVoice, type RailBody, type RailState } from './voice';

interface Scope {
  sampleRate: number;
  registerProcessor(name: string, processor: unknown): void;
  AudioWorkletProcessor: new () => { port: MessagePort };
}
const scope = globalThis as unknown as Scope;

export type RailMessage = { body: RailBody } | { state: RailState } | { puff: [number, number] } | { end: true };

scope.registerProcessor(
  'rail-voice',
  class extends scope.AudioWorkletProcessor {
    private voice: RailVoice | null = null;
    private over = false;
    constructor(o: { processorOptions: { kind: string } }) {
      super();
      const kind = RAIL_KINDS[o.processorOptions.kind]!;
      this.port.onmessage = ({ data }: MessageEvent<RailMessage>) => {
        if ('body' in data) this.voice = new RailVoice(scope.sampleRate, kind, data.body);
        else if ('state' in data) this.voice?.set(data.state);
        else if ('puff' in data) this.voice?.puff(...data.puff);
        else this.over = true;
      };
    }
    process(_: unknown, [out]: Float32Array[][]): boolean {
      if (this.over) return false;
      const [l, r] = out!;
      if (l && this.voice) this.voice.render(l, r ?? new Float32Array(l.length));
      return true;
    }
  },
);
