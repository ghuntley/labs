// Night flight over Far Far Away. The route leaves the palace in the south and lands at the drive-through in the north.
import { route } from '../lib/geo.js';
import { rng } from '../../../core/math.js';

export const FLIGHT = route([[0, 45, 0], [10, 42, -60], [-15, 36, -130], [-30, 34, -200], [0, 32, -270], [25, 30, -340], [10, 18, -410], [0, 3, -455], [0, 0, -475], [0, 0, -490]], 3);
export const STOP = [0, 0, -488];
// Drive-through: hatch wall on x = EATERY[0], facing west.
export const EATERY = [3.5, 0, -488], FRIAR = [-11, 0, -480];
export const ARCH = 200; // distance along the route of the triumphal arch
// Landmarks [kind, x, z, clearance]
export const LANDMARKS = [['clock', 48, -150, 16], ['dome', -85, -270, 28], ['spire', 70, -250, 14], ['spire', -70, -90, 14], ['spire', 75, -380, 14], ['spire', -60, -400, 14], ['dome', 130, -60, 28], ['clock', -120, -180, 16], ['spire', 60, -560, 14], ['clock', -70, -600, 16]];
// Wall height and total height of each house in the kit.
export const KINDS = [[8, 14], [12, 18], [12, 18], [16, 24], [20, 32], [16, 28]];
export const GRID = 60; // streets run along multiples of GRID
// Houses [kind, x, z, yaw, scale].
export const HOUSES = (() => {
  const r = rng(1510), out = [], A = FLIGHT.at(ARCH);
  for (let bx = -240; bx < 240; bx += GRID) for (let bz = -660; bz < 120; bz += GRID) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const x = bx + 14 + i * 16 + r.range(-1, 1), z = bz + 14 + j * 16 + r.range(-1, 1), pick = r(), s = r.range(0.95, 1.15), yaw = r.int(0, 3) * Math.PI / 2;
      if (i === 1 && j === 1 && pick < 0.6) continue;
      if (Math.hypot(x - STOP[0], z - STOP[2]) < 42 || (z > 10 && Math.abs(x) < 80) || Math.hypot(x - A[0], z - A[2]) < 40) continue;
      if (LANDMARKS.some(l => Math.hypot(x - l[1], z - l[2]) < l[3] + 6)) continue;
      let kind = Math.floor(r() * KINDS.length);
      const q = FLIGHT.near(x, z);
      if (Math.abs(q.off) < 26) { const room = q.y - 10; if (KINDS[kind][1] * s > room) { const ok = KINDS.map((k, n) => n).filter(n => KINDS[n][1] * s <= room); if (!ok.length) continue; kind = ok[Math.floor(pick * ok.length)]; } }
      out.push([kind, x, z, yaw, s]);
    }
  }
  return out;
})();
export default { id: 'arr-sky',
  assets: ['assets/arrival/arr-sky.glb', 'assets/arrival/kingdom.glb'], view: () => import('./arr-sky.view.js'),
  lighting: 'moonlit', ambience: 'wind', floor: 0, surface: 'stone', bounds: [-250, -10, -600, 250, 200, 150], solids: [],
  marks: { start: [0, 0, -470, Math.PI], stop: [0, 0, -488, Math.PI], air: [0, 45, 0, Math.PI] },
  env: { sun: { dir: [-0.5, 0.6, 0.45], intensity: 2.0 }, sky: { moonDir: [0.25, 0.24, -0.94], moonSize: 6, sun: false, clouds: 0.3 }, ambient: { intensity: 0.42 }, bounce: { color: '#ff9a50', intensity: 0.25 },
    fog: { density: 0.0016, falloff: 0.01, max: 0.75 }, wind: [1, 0, 0], reverb: 'outdoor', shadowRange: 80 } };
