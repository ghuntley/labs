// Light shafts where daylight or lamps cut through the air of each set. Pure data for R.addVolume.
// `tier` is the lowest quality detail that draws one; `when` names the state that drives its strength.
import { OFFICE as O, LOBBY as L, SHAFT as H, ROOF as F, AIR } from './layout.js';
import { ROOF_SUN, AIR_SUN, OFFICE_ENV } from './looks.js';

const unit = v => { const l = Math.hypot(...v); return v.map(c => c / l); };
const along = (p, d, k) => p.map((c, i) => c + d[i] * k);
const down = sun => unit(sun).map(c => -c);

const day = down(OFFICE_ENV.sun.dir), bay = [0, 1.7, O.bay.z + 0.2], hall = [6, 1.6, O.corr.z0 + 0.1];
const hut = [F.hut.x, 2.0, F.hut.z - F.hut.sz / 2 - 2.6], door = (AIR.plant.z0 + AIR.plant.z1) / 2 - 4;

// Strength is roughly intensity x density x the metres of beam the eye looks through, so narrow beams
// need far more density than broad ones. Beams also thin out within 3 m of the lens.
export const BEAMS = {
  'gov-office': {
    bay: { type: 'blinds', pos: bay, target: along(bay, day, 7), size: [4.8, 2.4], slats: 1, open: 1, panes: 5, color: '#dcecf0', intensity: 1.1, density: 0.16, soft: 0.5, falloff: 1.3, noise: 0.6, when: 'day' },
    hall: { type: 'shaft', pos: hall, target: [6.6, 0.2, -1.5], size: [2.2, 2.2], color: '#dcecf0', intensity: 1.4, density: 0.2, soft: 0.6, when: 'day', tier: 2 },
    top: { type: 'cone', pos: [0.2, 3.25, 0.3], target: [0, 0, -0.2], r0: 0.2, radius: 1.2, color: '#e8f4f0', intensity: 1.0, density: 0.9, soft: 0.8, falloff: 0.6, aniso: 0.3, when: 'mood', tier: 2 },
  },
  // The same room inside gov-air, where the sprinklers fill the air.
  'air-office': {
    bay: { type: 'shaft', pos: bay, target: [0.8, 0.3, -1.5], size: [4.8, 2.4], color: '#d8ecf0', intensity: 1.2, density: 0.14, soft: 0.6, falloff: 1.2, noise: 0.6, when: 'inside' },
    holes: { type: 'holes', pos: [O.x1 - 0.02, 1.4, -3], target: [O.x1 - 5, 1.2, -3], size: [5, 1.1], grid: [24, 6], fill: 0.22, color: '#d8ecf4', intensity: 1.6, density: 4, falloff: 1.2, spread: 1.05, when: 'holes' },
  },
  'gov-lobby': {
    west: { type: 'blinds', pos: [-5.35, 4.2, L.z1 - 0.2], sun: true, length: 13, size: [4.4, 6], slats: 4, open: 0.92, panes: 4, color: '#fff0c8', intensity: 0.7, density: 0.12, soft: 0.4 },
    east: { type: 'blinds', pos: [5.35, 4.2, L.z1 - 0.2], sun: true, length: 13, size: [4.4, 6], slats: 4, open: 0.92, panes: 4, color: '#fff0c8', intensity: 0.7, density: 0.12, soft: 0.4 },
    transom: { type: 'shaft', pos: [0, 5.6, L.z1 - 0.2], sun: true, length: 14, size: [4, 3.6], color: '#fff0c8', intensity: 0.45, density: 0.1, soft: 0.5, tier: 2 },
    ...Object.fromEntries(L.sideDoors.flatMap((z, i) => [-1, 1].map(s => [`door${i}${s < 0 ? 'w' : 'e'}`, { type: 'shaft', pos: [s * (L.x + 1.2), 2.3, z], target: [s * (L.x - 2.6), 0, z], size: [1.6, 1.4], color: '#d8ece4', intensity: 1.2, density: 0.4, soft: 0.7, tier: 3 }]))),
  },
  'gov-shaft': {
    landing: { type: 'shaft', pos: [0, H.landingY + 1.2, H.z1 - 0.1], target: [0, H.landingY + 0.6, H.z1 - 3.4], size: [1.1, 2.1], spread: 1.8, color: '#e0f4ec', intensity: 1.5, density: 0.5, soft: 0.5, falloff: 1.0, aniso: 0.3, when: 'landing' },
    head: { type: 'shaft', pos: [0, H.y1 - 0.1, 0.9], target: [0, H.y1 - 22, 0.4], size: [1.4, 0.8], spread: 3, color: '#d8ecf0', intensity: 1.2, density: 0.2, soft: 0.7, falloff: 1.2 },
    hatch: { type: 'shaft', pos: [H.hatch[0], H.car.roof, H.hatch[1]], target: [H.hatch[0], H.car.roof + 2.6, H.hatch[1]], size: [0.55, 0.55], spread: 2.2, color: '#d0ece4', intensity: 1.5, density: 2.5, soft: 0.7, falloff: 1.4, aniso: 0.2, when: 'hatch', tier: 2 },
  },
  'gov-roof': {
    // Sun through the smoke rolling out of the hut.
    smoke: { type: 'shaft', pos: along(hut, down(ROOF_SUN), -7), target: along(hut, down(ROOF_SUN), 3.5), size: [5, 4], color: '#fff0d8', intensity: 2.5, density: 0.2, soft: 0.8, falloff: 0.6, noise: 0.9, noiseScale: 0.8, when: 'smoke', tier: 2 },
  },
  'gov-air': {
    // Dust hanging in the sun over the landing roof.
    dust: { type: 'shaft', pos: along([37, AIR.land.y + 2, door], down(AIR_SUN), -14), target: along([37, AIR.land.y + 2, door], down(AIR_SUN), 3), size: [10, 8], color: '#fff0d8', intensity: 4, density: 0.25, soft: 0.9, falloff: 0.5, noise: 0.9, noiseScale: 0.5, when: 'after', tier: 2 },
  },
};

// The beams of a set this quality tier draws.
// Phones on medium draw what the low tier does.
export function beamsFor(id, q) {
  const d = q.handheld && q.detail === 2 ? 1 : q.detail;
  return q.detail < 1 ? [] : Object.entries(BEAMS[id] || {}).filter(([, b]) => (b.tier || 1) <= d);
}
