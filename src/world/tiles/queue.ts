// Requests to a worker wait here, not in the worker: what is needed first goes first, also when it was asked for last.

export class Waiting<Q> {
  private waiting: Q[] = [];
  private out = 0;

  /** `atOnce`: so many are with the worker at a time: one in work, the next one reading its files. */
  constructor(private send: (q: Q) => void, private rank: (q: Q) => number, private atOnce = 2) {}

  add(q: Q): void {
    this.waiting.push(q);
    this.next();
  }

  /** Nobody needs it any more: true when it had not gone to the worker yet. */
  take(which: (q: Q) => boolean): boolean {
    const n = this.waiting.findIndex(which);
    return n >= 0 && !!this.waiting.splice(n, 1);
  }

  /** The worker has answered one. */
  answered(): void {
    this.out = Math.max(0, this.out - 1);
    this.next();
  }

  /** Nothing waits and nothing is out any more: a new worker begins. */
  clear(): void {
    this.waiting = [];
    this.out = 0;
  }

  private next(): void {
    while (this.out < this.atOnce && this.waiting.length) {
      let first = 0;
      let least = Infinity;
      this.waiting.forEach((q, i) => {
        const r = this.rank(q);
        if (r < least) [first, least] = [i, r];
      });
      this.out++;
      this.send(this.waiting.splice(first, 1)[0]!);
    }
  }
}
