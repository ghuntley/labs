// Charming's gallop. Each variant is one leg of the road, running north from z=0 to z=-260.
import { fbm, smooth, rng } from '../../../core/math.js';
import { NORTH as N } from '../../../core/collide.js';
import { makeRoad } from '../lib/road.js';

const LEGS = {
  forest: { X: z => 9 * Math.sin(z / 45) + 4 * Math.sin(z / 19), Y: z => 1.5 * Math.sin(z / 50), half: 6,
    side: (x, z, o) => smooth(o / 30) * (3 + 8 * fbm(x / 40, z / 40, 3, 3)) + smooth(o / 4) * 0.6 * fbm(x / 5, z / 5, 2, 8) },
  snow: { X: z => 12 * Math.sin(z / 55), Y: z => -z * 0.09, half: 6,
    side: (x, z, o, s) => smooth(o / 40) * (s > 0 ? 34 : 14) * (0.6 + 0.8 * fbm(x / 50, z / 50, 3, 5)) + smooth(o / 5) * 0.8 * fbm(x / 8, z / 8, 2, 2) },
  desert: { X: z => 7 * Math.sin(z / 60), Y: z => 1.2 * Math.sin(z / 40), half: 7,
    // The western horizon stays low so the sun and moon sit behind the rider.
    side: (x, z, o, s) => (s < 0 ? 0.15 : 1) * smooth(o / 45) * (2 + 14 * fbm(x / 70 + z / 140, z / 45, 3, 9)) + smooth(o / 8) * 0.5 * Math.sin(x / 6 + z / 9) },
};
export const ROADS = {};
for (const [k, L] of Object.entries(LEGS)) {
  const r = makeRoad({ z0: 10, z1: -270, X: L.X, Y: L.Y, half: L.half });
  r.terrain = (x, z) => { const s = r.off(x, z), o = Math.max(0, Math.abs(s) - L.half - 1); return L.Y(z) + (o > 0 ? L.side(x, z, o, s) : 0); };
  // Obstacles on the road: [d, side, kind]. kind 'low' can be jumped, 'high' must be avoided.
  const q = rng(k.length * 77); r.blocks = [];
  for (let d = 45; d < r.R.len - 25; d += q.range(16, 24)) { const low = q.chance(0.45); r.blocks.push([+d.toFixed(1), low ? +q.range(-2, 2).toFixed(1) : +q.range(-3.5, 3.5).toFixed(1), low ? 'low' : 'high']); }
  ROADS[k] = r;
}
const leg = (k, lighting, ambience, surface, emitters, env) => {
  const r = ROADS[k];
  return { lighting, ambience, surface, terrain: r.terrain, emitters, env, ownSolids: true, solids: [],
    marks: { start: [...r.at(0), N], end: [...r.at(-260), N] } };
};
const V = {
  forest: leg('forest', 'forest', 'forest', 'dirt', [{ fx: 'fog', pos: [0, 1, -120], size: [60, 3, 240] }, { fx: 'pollen', pos: [0, 3, -120], size: [30, 5, 240] }], { sun: { dir: [0.5, 0.6, -0.4], color: '#d8f0ff', intensity: 2.6 }, ambient: { color: '#70a8b8', intensity: 0.5, ground: '#284a40' }, fog: { color: '#3e7a88', density: 0.016, falloff: 0.03, start: 6 }, sky: { top: '#4a8090', mid: '#78a8b0', horizon: '#a8c8c8' }, rim: { color: '#a0e0f0', intensity: 0.8 }, vol: 1.8, reverb: 'forest' }),
  snow: leg('snow', 'blizzard', 'blizzard', 'snow', [{ fx: 'blizzard', rate: 0.45 }], { wind: [3, 0, 1], fog: { density: 0.018, max: 0.9 }, reverb: 'outdoor' }),
  desert: leg('desert', 'sunset', 'desert', 'sand', [{ fx: 'sand_blow', pos: [0, 1, -120], size: [40, 2, 240] }], { sun: { dir: [-1, 0.2, 0], disc: 0 }, sky: { moon: 0, clouds: 0.1 }, fog: { density: 0.0012, sun: 0.4 }, vol: 0.3, rays: 0.2, wind: [1.5, 0, 0], reverb: 'outdoor' }),
};
export default { id: 'arr-ride',
  assets: ['assets/arrival/wilds.glb'], view: () => import('./arr-ride.view.js'),
 
  bounds: [-60, -20, -290, 60, 80, 30], floor: 0, ...V.forest, env: {}, variants: V };
