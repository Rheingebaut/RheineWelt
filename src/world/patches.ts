// Connected patches of one value in a square picture (ground-plan.ts, ground-reason.ts). Pure.

/** Gives every connected patch of one value a number; calls back with its pixels. */
export function patches(value: ArrayLike<number>, n: number, wanted: (v: number) => boolean, visit: (pixels: Int32Array, value: number) => void): void {
  const seen = new Uint8Array(n * n);
  const list = new Int32Array(n * n);
  for (let s = 0; s < n * n; s++) {
    if (seen[s] || !wanted(value[s]!)) continue;
    let [head, tail] = [0, 1];
    list[0] = s;
    seen[s] = 1;
    while (head < tail) {
      const k = list[head++]!;
      const i = k % n;
      for (let side = 0; side < 4; side++) {
        const q = side === 0 ? (i ? k - 1 : -1) : side === 1 ? (i < n - 1 ? k + 1 : -1) : side === 2 ? k - n : k + n;
        if (q < 0 || q >= n * n || seen[q] || value[q] !== value[s]) continue;
        seen[q] = 1;
        list[tail++] = q;
      }
    }
    visit(list.subarray(0, tail), value[s]!);
  }
}
