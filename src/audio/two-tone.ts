// The two-tone horn of police, ambulance and fire engine, made in code: a and d, four fifths of a second each.
export interface TwoTone {
  /** `time`: seconds that run on; `level`: strength, 0 = silent; `pan`: −1 left … 1 right. */
  set(time: number, level: number, pan: number): void;
}

export function twoTone(a: AudioContext, out: AudioNode): TwoTone {
  const osc = a.createOscillator();
  osc.type = 'sawtooth';
  const soft = a.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 1500;
  const gain = a.createGain();
  gain.gain.value = 0;
  const side = a.createStereoPanner();
  osc.connect(soft).connect(gain).connect(side).connect(out);
  osc.start();
  return {
    set(time, level, pan) {
      const now = a.currentTime;
      osc.frequency.setValueAtTime(time % 1.6 < 0.8 ? 440 : 585, now);
      gain.gain.setTargetAtTime(level, now, 0.08);
      side.pan.setTargetAtTime(pan, now, 0.1);
    },
  };
}
