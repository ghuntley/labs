// Night flight over Far Far Away. The route leaves the palace in the south and ends at the drive-through in the north.
import { route } from '../lib/geo.js';
import { rng } from '../../../core/math.js';

export const FLIGHT = route([[0, 45, 0], [10, 42, -60], [-15, 36, -130], [-30, 40, -200], [0, 34, -270], [25, 30, -340], [10, 18, -410], [0, 0, -460], [0, 0, -480]], 3);
export const STOP = [0, 0, -480];
// Rooftop blocks [x, z, w, h, d], kept below the flight path.
export const HOUSES = (() => {
  const r = rng(1510), out = [];
  for (let x = -180; x <= 180; x += 22) for (let z = 60; z > -560; z -= 22) {
    const px = x + r.range(-4, 4), pz = z + r.range(-4, 4), w = r.range(10, 16), d = r.range(10, 16); let h = r.range(8, 22);
    if (Math.hypot(px - STOP[0], pz - STOP[2]) < 45 || (pz > 20 && Math.abs(px) < 70)) continue;
    const n = r() < 0.12 ? 1.6 : 1; h *= n;
    if (Math.abs(px) < 70) { const q = FLIGHT.near(px, pz); if (Math.abs(q.off) < 22) h = Math.min(h, q.y - 12); }
    if (h > 5) out.push([+px.toFixed(1), +pz.toFixed(1), +w.toFixed(1), +h.toFixed(1), +d.toFixed(1)]);
  }
  return out;
})();
export default { id: 'arr-sky', lighting: 'city_night', ambience: 'wind', floor: 0, surface: 'stone', bounds: [-250, -10, -600, 250, 200, 150], solids: [],
  marks: { start: [0, 0, -470, Math.PI], stop: [0, 0, -480, Math.PI], air: [0, 45, 0, Math.PI] },
  env: { sun: { dir: [-0.4, 0.5, -0.7] }, wind: [1, 0, 0], reverb: 'outdoor' } };
