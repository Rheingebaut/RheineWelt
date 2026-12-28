// Horse and children on the way: the rider sets the pace of the horse, the children walk as fast as they can behind it.
// Whoever rides too fast leaves them behind. Pure rules, metres and seconds.
export const PACE = {
  /** The horse at a walk, m/s: what it does untouched, and at most. */
  walk: 1.15,
  most: 2.1,
  /** m/s² of the horse, and of the children. */
  gee: 0.8,
  kids: 1.2,
  /** The children at most, on a good and on a tired stretch. */
  brisk: 1.32,
  tired: 1.02,
  /** Metres the horse may be ahead before the children lose touch, and at most: then it waits by itself. */
  touch: 5,
  far: 14,
};

export class Together {
  /** m/s of the horse and of the children. */
  v = 0;
  walk = 0;
  /** Metres the horse is ahead of its place in the procession. */
  lead = 0;
  private gone = 0;
  private close = 0;

  /** `head` = metres of the way at which the procession has its head; `stop` = where the horse stands in the end. */
  constructor(public head: number, readonly stop: number) {}

  get horse(): number {
    return this.head + this.lead;
  }
  /** The children are right behind. */
  get touch(): boolean {
    return this.lead <= PACE.touch;
  }
  /** 0..1: the share of the way on which they were. */
  get share(): number {
    return this.gone > 0 ? this.close / this.gone : 1;
  }
  get arrived(): boolean {
    return this.stop - this.horse < 0.05 && this.v < 0.05;
  }
  /** How fast they can walk here, m/s. */
  limit(at = this.head): number {
    const { brisk, tired } = PACE;
    return (brisk + tired) / 2 + ((brisk - tired) / 2) * Math.sin(at / 31);
  }

  /** `wish` −1..1: rein in, or urge on; 0 = the horse walks as it likes. */
  step(dt: number, wish: number): void {
    const { walk, most, gee, kids, far } = PACE;
    let want = wish > 0 ? walk + (most - walk) * wish : walk * (1 + wish);
    const rest = Math.max(0, this.stop - this.horse);
    want = Math.min(want, Math.sqrt(2 * 0.5 * rest));
    // left alone it does not run away from them; urged on it does, up to a point
    if (this.lead > (wish > 0 ? far : 3)) want = Math.min(want, this.walk * (wish > 0 ? 1 : 0.95));
    this.v += Math.max(-gee * 2 * dt, Math.min(gee * dt, want - this.v));
    this.v = Math.max(0, Math.min(this.v, rest / Math.max(dt, 1e-6)));
    const goal = Math.max(0, Math.min(this.limit(), this.v + this.lead * 0.4));
    this.walk += Math.max(-kids * 2 * dt, Math.min(kids * dt, goal - this.walk));
    this.lead += (this.v - this.walk) * dt;
    if (this.lead < 0) {
      // nobody walks into the horse
      this.walk = Math.max(0, this.walk + this.lead / Math.max(dt, 1e-6));
      this.lead = 0;
    }
    const by = this.walk * dt;
    this.head += by;
    this.gone += by;
    if (this.touch) this.close += by;
  }
}
