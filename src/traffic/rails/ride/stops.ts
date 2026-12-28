// The stops ahead of whatever the player rides in, for choosing one and for being there at once.

export interface StopAhead {
  name: string;
  /** Metres of its line: only the vehicle's own side knows from where. */
  s: number;
  /** Seconds by the timetable until it gets there. */
  seconds: number;
  x: number;
  z: number;
}

/** "sofort", "3 Min." */
export const minutes = (seconds: number): string => (seconds < 30 ? 'gleich' : `${Math.max(1, Math.round(seconds / 60))} Min.`);
