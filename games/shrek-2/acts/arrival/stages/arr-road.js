// The long road to Far Far Away. Each variant is one leg running north from z=0 to z=-300.
import { fbm, smooth, rng, lerp } from '../../../core/math.js';
import { NORTH as N } from '../../../core/collide.js';
import { makeRoad } from '../lib/road.js';

// falls: the road crosses an arched bridge over a gorge between z=-110 and z=-170.
export const GORGE = [-170, -110];
const LEGS = {
  country: { X: z => 16 * Math.sin(z / 60) + 5 * Math.sin(z / 27), Y: z => 3 * Math.sin(z / 70), half: 4.5,
    side: (x, z, o) => smooth(o / 50) * (1 + 16 * fbm(x / 80, z / 80, 3, 31)) + smooth(o / 6) * 0.8 * fbm(x / 12, z / 12, 2, 1) },
  rain: { X: z => 12 * Math.sin(z / 50), Y: z => -z * 0.06 + 1.5 * Math.sin(z / 30), half: 4.5,
    side: (x, z, o, s) => smooth(o / 35) * (s < 0 ? 40 : 22) * (0.5 + fbm(x / 40, z / 40, 4, 7)) + smooth(o / 4) * 1.2 * fbm(x / 6, z / 6, 2, 3) },
  snow: { X: z => 14 * Math.sin(z / 65), Y: z => -z * 0.03, half: 4.5,
    side: (x, z, o, s) => (s < 0 ? smooth(o / 25) * (45 * (0.6 + 0.8 * fbm(x / 35, z / 35, 4, 13))) : -smooth(o / 30) * 50 + smooth(o / 30) * 10 * fbm(x / 40, z / 40, 3, 2)) },
  falls: { X: z => 6 * Math.sin(z / 80), Y: z => { const u = (z - GORGE[1]) / (GORGE[0] - GORGE[1]); return u > 0 && u < 1 ? 5 * Math.sin(u * Math.PI) : 0; }, half: 4,
    side: (x, z, o, s) => (s < 0 ? smooth(o / 30) * (50 + 20 * fbm(x / 40, z / 40, 3, 4)) : smooth(o / 40) * 8 * fbm(x / 40, z / 40, 3, 5)) },
};
export const ROADS = {};
for (const [k, L] of Object.entries(LEGS)) {
  const r = makeRoad({ z0: 10, z1: -310, X: L.X, Y: L.Y, half: L.half });
  r.terrain = (x, z) => {
    const s = r.off(x, z), o = Math.max(0, Math.abs(s) - L.half - 1);
    if (k === 'falls') {
      const g = smooth((GORGE[1] + 4 - z) / 10) * smooth((z - GORGE[0] + 4) / 10) * smooth((s + 45) / 15);
      const base = o > 0 ? L.side(x, z, o, s) : 0;
      return lerp(base, -30, g);
    }
    return L.Y(z) + (o > 0 ? L.side(x, z, o, s) : 0);
  };
  const q = rng(k.length * 131 + k.charCodeAt(0)); r.blocks = [];
  for (let d = 50; d < r.R.len - 30; d += q.range(20, 30)) {
    const p = r.R.at(d); if (k === 'falls' && p[2] < GORGE[1] + 5 && p[2] > GORGE[0] - 5) continue;
    r.blocks.push([+d.toFixed(1), +q.range(-2.8, 2.8).toFixed(1), q.chance(0.5) ? 'low' : 'high']);
  }
  ROADS[k] = r;
}
const leg = (k, lighting, ambience, surface, emitters, env) => {
  const r = ROADS[k];
  return { lighting, ambience, surface, terrain: r.terrain, emitters, env, ownSolids: true, solids: [], marks: { start: [...r.at(0), N], end: [...r.at(-300), N] } };
};
const V = {
  country: leg('country', 'day', 'meadow', 'dirt', [{ fx: 'pollen', pos: [0, 3, -150], size: [40, 5, 300] }], { sun: { dir: [0.6, 0.6, 0.3] }, wind: [1, 0, 0.3], fog: { color: '#c8d4dc', density: 0.0015, falloff: 0.01 }, vol: 0.5 }),
  rain: leg('rain', 'storm', 'rain', 'mud', [{ fx: 'rain' }], { wind: [2, 0, 0.5], fog: { color: '#4a4c60', density: 0.012 }, ambient: { color: '#8890b0', intensity: 0.6 }, sky: { top: '#2a2c3c', mid: '#3e4054', horizon: '#5a5c70' } }),
  snow: leg('snow', 'snow', 'wind', 'snow', [{ fx: 'snow' }], { wind: [1.5, 0, 0], fog: { color: '#8a94b0', density: 0.006, falloff: 0.004, height: -50 }, sky: { top: '#5a6480', mid: '#7a84a0', horizon: '#a0a8c0' } }),
  falls: leg('falls', 'day', 'forest', 'dirt', [{ fx: 'waterfall', pos: [-38, 10, -140], size: [30, 70, 5] }, { fx: 'fog', pos: [-10, -25, -140], size: [60, 8, 50] }], { sun: { dir: [0.6, 0.7, 0.2], intensity: 3 }, fog: { color: '#b8c8d4', density: 0.003, height: -28, falloff: 0.01 }, sky: { clouds: 0.6 } }),
};
for (const v of Object.values(V)) v.env.reverb = 'outdoor';
export default { id: 'arr-road',
  assets: ['assets/arrival/wilds.glb', 'assets/arrival/arr-road.glb'], view: () => import('./arr-road.view.js'),
  bounds: [-60, -80, -330, 60, 80, 30], floor: 0, ...V.country, env: { reverb: 'outdoor' }, variants: V };
