// The back road out of the crooked woods toward the city, for the flight from the Poison Apple.
// Runs north from z=240 to z=-240. Gnarled dead trees give way to farmland and then the city outskirts.
import { post, N, S } from './geo.js';
import { fbm, smooth, rng } from '../../../core/math.js';

export const roadX = z => 16 * Math.sin(z / 70) + 6 * Math.sin(z / 31 + 1);
export const roadY = z => 3 * Math.sin(z / 90) + 1.2 * Math.sin(z / 37);
export const ROAD = Array.from({ length: 25 }, (_, i) => { const z = 240 - i * 20; return [+roadX(z).toFixed(2), +roadY(z).toFixed(2), z]; });
// 0 in the crooked wood, 1 in open farmland.
export const openness = z => smooth((90 - z) / 80);

export function terrain(x, z) {
  const d = Math.abs(x - roadX(z)), y = roadY(z);
  if (d < 9) return y;
  const k = smooth((d - 9) / 40);
  return y + k * (4 + 16 * fbm(x / 60 + 3, z / 60, 3, 21)) * (1 - 0.5 * openness(z));
}

export const TREES = (() => {
  const r = rng(3811), out = [];
  for (let z = 260; z > -260; z -= 5) for (const s of [-1, 1]) {
    if (r() < openness(z) * 0.75) continue;
    const x = roadX(z) + s * r.range(10, 42);
    out.push([+x.toFixed(1), +z.toFixed(1), +r.range(0.7, 1.4).toFixed(2), openness(z) < 0.4 ? 'dead' : 'oak']);
  }
  return out;
})();

export default {
  id: 'bal-road', lighting: 'golden', ambience: 'forest', floor: 0, terrain, surface: 'grass', bounds: [-80, -20, -270, 80, 80, 270],
  surfaceAt: (x, z) => (Math.abs(x - roadX(z)) < 5 ? 'dirt' : 'grass'),
  solids: TREES.filter(([x, z]) => Math.abs(x - roadX(z)) < 16).map(([x, z, s]) => post(x, z, 0.5 * s, 8, { y: terrain(x, z) - 0.5, surface: 'wood', tag: 'tree' })),
  marks: { start: [...ROAD[0], N], wood: [...ROAD[5], N], farm: [...ROAD[12], N], outskirts: [...ROAD[20], N], end: [...ROAD[24], N] },
  props: {},
  emitters: [{ fx: 'leaves_fall', pos: [0, 6, 150], size: 40 }],
  env: { reverb: 'outdoor', sun: { dir: [-0.7, 0.35, -0.5] }, wind: [1, 0, 0.3] },
  view: () => import('../view/road.js'),
};
