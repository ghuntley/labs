// Roads that run north (-Z). The centre line is x = X(z) and its height is Y(z), so lookups are cheap.
import { route } from './geo.js';

export function makeRoad({ z0, z1, X = () => 0, Y = () => 0, half = 5 }) {
  const pts = []; for (let z = z0; z >= z1 - 0.01; z -= 10) pts.push([X(z), Y(z), z]);
  const R = route(pts, 2);
  // Signed sideways offset (+x side) corrected for the slope of the centre line.
  const off = (x, z) => { const s = (X(z + 1) - X(z - 1)) / 2; return (x - X(z)) / Math.sqrt(1 + s * s); };
  const dAt = z => R.near(X(z), z).d;
  return { z0, z1, X, Y, half, R, off, dAt, at: (z, dx = 0) => [X(z) + dx, Y(z), z] };
}
