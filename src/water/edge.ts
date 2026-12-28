// Where water ends, when its edge is no line of the map: searched for in rings.
type P = { x: number; z: number };

/** The nearest place where water ends (from the water) or begins (from the land). */
export function edgeNear(x: number, z: number, reach: number, wet: (x: number, z: number) => boolean): (P & { distance: number }) | null {
  const inside = wet(x, z);
  for (let r = 0.5; r <= reach; r += r < 4 ? 0.5 : r < 16 ? 1.5 : 5) {
    const n = Math.max(8, Math.min(28, Math.round(r * 3)));
    for (let k = 0; k < n; k++) {
      const [c, s] = [Math.cos((k / n) * 2 * Math.PI), Math.sin((k / n) * 2 * Math.PI)];
      if (wet(x + c * r, z + s * r) === inside) continue;
      let [a, b] = [0, r];
      for (let i = 0; i < 5; i++) {
        const m = (a + b) / 2;
        if (wet(x + c * m, z + s * m) === inside) a = m;
        else b = m;
      }
      const d = (a + b) / 2;
      return { x: x + c * d, z: z + s * d, distance: d };
    }
  }
  return null;
}
