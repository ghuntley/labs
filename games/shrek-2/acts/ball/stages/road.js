// The back road out of the crooked woods toward the city, for the flight from the Poison Apple.
// Runs north from z=240 to z=-240. Gnarled dead trees give way to farmland and then the city outskirts.
import { post, block, N } from './geo.js';
import { fbm, smooth, rng, lerp } from '../../../core/math.js';

export const roadX = z => 16 * Math.sin(z / 70) + 6 * Math.sin(z / 31 + 1);
export const roadY = z => 3 * Math.sin(z / 90) + 1.2 * Math.sin(z / 37);
export const ROAD = Array.from({ length: 25 }, (_, i) => { const z = 240 - i * 20; return [+roadX(z).toFixed(2), +roadY(z).toFixed(2), z]; });
// 0 in the crooked wood, 1 in open farmland.
export const openness = z => smooth((90 - z) / 80);

// Buildings beside the road: [kind, offset from the road, z].
export const SITES = [['cottage', 24, 20], ['barn', -28, -10], ['cottage2', 26, -45], ['mill', -34, -70], ['cottage', -22, -110], ['barn', 30, -125],
  ['house', -19, -165], ['house2', 19, -172], ['house2', -20, -190], ['house', 20, -198], ['house', -19, -215], ['house2', 19, -224], ['house2', -20, -240], ['house', 20, -250]]
  .map(([kind, o, z]) => ({ kind, x: +(roadX(z) + o).toFixed(2), z, y: +roadY(z).toFixed(2), yaw: o > 0 ? -Math.PI / 2 : Math.PI / 2 }));
// Wheat fields: [side, z0, z1].
export const FIELDS = [[-1, 10, 50], [1, -100, -62], [-1, -150, -125], [1, -150, -140]];
export const field = (x, z) => { const o = x - roadX(z); return FIELDS.some(([s, a, b]) => z > a && z < b && o * s > 11 && o * s < 45); };

export function terrain(x, z) {
  const d = Math.abs(x - roadX(z)), y = roadY(z);
  if (d < 8) return y;
  const k = smooth((d - 8) / 40), open = openness(z);
  let h = y + k * (4 + 16 * fbm(x / 60 + 3, z / 60, 3, 21)) * (1 - 0.6 * open);
  if (open > 0.5) for (const s of SITES) { const e = Math.hypot(x - s.x, z - s.z); if (e < 20) h = lerp(s.y, h, smooth((e - 8) / 12)); }
  return h;
}

export const TREES = (() => {
  const r = rng(3811), out = [];
  for (let z = 280; z > -260; z -= 5) for (const s of [-1, 1]) {
    if (r() < openness(z) * 0.75) continue;
    const x = roadX(z) + s * r.range(10, 42), k = +r.range(0.7, 1.4).toFixed(2);
    if (SITES.some(q => Math.hypot(q.x - x, q.z - z) < 12) || field(x, z) || (z < -150 && Math.abs(x - roadX(z)) < 30)) continue;
    out.push([+x.toFixed(1), +z.toFixed(1), k, openness(z) < 0.4 ? 'dead' : 'oak']);
  }
  return out;
})();

// Two looks: murky under the dead boughs, golden once the road breaks out.
export const MURK = { sun: { dir: [-0.7, 0.5, -0.4], color: '#ffc890', intensity: 2.6 }, ambient: { color: '#8a9480', intensity: 0.42, ground: '#3a3424' },
  sky: { top: '#4a6088', mid: '#8a90a0', horizon: '#c8a888', cloudColor: '#d0b098', cloudShade: '#5a5a68' },
  fog: { color: '#5e5c48', density: 0.012, falloff: 0.05, start: 10, sun: 0.5, max: 0.85 }, dapple: 0.5, vol: 0.8, rays: 0.4, grade: { vignette: 0.42, saturation: 0.95 } };

export default {
  id: 'bal-road', lighting: 'golden', ambience: 'forest', floor: 0, terrain, surface: 'grass', bounds: [-80, -20, -270, 80, 80, 270],
  surfaceAt: (x, z) => (Math.abs(x - roadX(z)) < 4.5 ? (z < -150 ? 'stone' : 'dirt') : 'grass'),
  solids: [...TREES.filter(([x, z]) => Math.abs(x - roadX(z)) < 16).map(([x, z, s]) => post(x, z, 0.5 * s, 8, { y: terrain(x, z) - 0.5, surface: 'wood', tag: 'tree' })),
    ...SITES.map(s => block(s.x, s.z, 7, 8, 7, { y: s.y - 1, tag: 'house' }))],
  marks: { start: [...ROAD[0], N], wood: [...ROAD[5], N], farm: [...ROAD[12], N], outskirts: [...ROAD[20], N], end: [...ROAD[24], N] },
  props: {},
  emitters: [{ fx: 'leaves_fall', pos: [roadX(150), 6, 150], size: 40 }, { fx: 'leaves_fall', pos: [roadX(210), 6, 210], size: 40 }, ...SITES.filter(s => s.kind === 'cottage').map(s => ({ fx: 'chimney', pos: [s.x, s.y + 9.5, s.z + (s.yaw > 0 ? -2 : 2)] }))],
  env: { reverb: 'outdoor', autoLights: false, sun: { dir: [-0.7, 0.32, -0.5] }, fog: { density: 0.0035, falloff: 0.02, start: 10 }, wind: [1, 0, 0.3], shadowRange: 60 },
  assets: ['assets/ball/road.glb'],
  view: () => import('../view/road.js'),
};
