// Kerbs that the tracks took out of the way (tram.ts): nothing may grow in their joints or lie in their gutter.
// Follows from the map alone, because what stands in the streets is planned without the tile's surfaces, in a worker.
import { nearestTrack, type Line } from './lines';

/** Where trams run: half a car and a hand's breadth to both sides, or `most` metres from the middle of a track. */
export function sweptBy(rails: readonly Line[], most = 1.6): (x: number, z: number) => boolean {
  const trams = rails.filter((r) => /^(tram|light_rail)$/.test(r.class ?? '') && !r.tunnel);
  if (!trams.length) return () => false;
  const track = nearestTrack(trams, most);
  return (x, z) => track(x, z) !== null;
}

/** `n` = from the kerb to the raised side. An island goes when a tram runs on its side of the kerb close by. */
export function kerbGone(rails: readonly Line[]): (k: { x: number; z: number; nx: number; nz: number }) => boolean {
  const trams = rails.filter((r) => /^(tram|light_rail)$/.test(r.class ?? '') && !r.tunnel);
  if (!trams.length) return () => false;
  const track = nearestTrack(trams, 4.6);
  return ({ x, z, nx, nz }) => {
    const t = track(x, z);
    if (!t) return false;
    const [dx, dz] = [t.at[0] - x, t.at[1] - z];
    return Math.hypot(dx, dz) < 1.6 || dx * nx + dz * nz > 0;
  };
}
