// Gerstner swell shared by the water shader and heightAt(). Pure logic.
// Each wave: [dirX, dirZ, amplitude, wavelength].
const BASE = [[1, 0.25, 0.32, 38], [0.7, -0.6, 0.2, 23], [0.95, 0.7, 0.12, 14], [0.3, 1, 0.07, 8.5], [-0.4, 0.9, 0.04, 5.3]];
export const STEEP = 0.6;

export function makeWaves(scale = 1, heading = 0, size = 1) {
  const c = Math.cos(heading), s = Math.sin(heading);
  return BASE.map(([x, z, a, l]) => { const n = Math.hypot(x, z); x /= n; z /= n; const L = l * size, k = 2 * Math.PI / L; return { x: x * c - z * s, z: x * s + z * c, a: a * scale * size, k, w: Math.sqrt(9.81 * k) }; });
}

// Vertical offset of the surface above (x, z) at time t. Inverts the horizontal Gerstner shift.
export function waveHeight(waves, x, z, t, gain = 1) {
  let px = x, pz = z;
  for (let it = 0; it < 3; it++) {
    let ox = 0, oz = 0;
    for (const w of waves) { const c = Math.cos(w.k * (w.x * px + w.z * pz) - w.w * t) * w.a * gain * STEEP; ox += w.x * c; oz += w.z * c; }
    px = x - ox; pz = z - oz;
  }
  let y = 0;
  for (const w of waves) y += w.a * gain * Math.sin(w.k * (w.x * px + w.z * pz) - w.w * t);
  return y;
}
