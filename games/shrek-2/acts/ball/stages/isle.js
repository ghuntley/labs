// The island prison at night. North is -Z.
// A causeway runs north from the shore (z 60) over the water to the island yard (x -16..16, z -6..26).
// The great tower rises behind the yard. A guard hut stands west; a rope net hangs down the south
// face of the east annex (z=-6), whose roof at y=9 holds the hatch.
import { B, inv, post, block, N, S, E, W } from './geo.js';
import { fbm, smooth } from '../../../core/math.js';
import { rectOut } from './geo.js';

export const ISLE = { water: -4, tower: [0, -17, 9], roof: 9, net: [12, -6] };
export const CRATES = [[-6, 18, 1.6], [5, 14, 1.8], [-3, 8, 1.6], [7, 4, 1.5], [-9, 12, 1.4], [1, 21, 1.3]];

export function terrain(x, z) {
  const isle = rectOut(x, z, -17.5, -30.5, 17.5, 27.5), shore = rectOut(x, z, -80, 58, 80, 200), way = rectOut(x, z, -2.5, 20, 2.5, 62);
  if (way <= 0) return 0;
  if (isle <= 0) return 0;
  if (shore <= 0) { const up = Math.max(0, z - 80) + Math.max(0, Math.abs(x) - 32); return up > 0 ? smooth(up / 40) * (8 + 14 * fbm(x / 40, z / 40, 3, 5)) : 0; }
  const a = -9 * smooth(isle / 5), b = -9 * smooth(shore / 9);
  const d = Math.min(isle, shore);
  return Math.max(a, b) + (fbm(x / 6, z / 6, 2, 3) - 0.5) * 1.5 * smooth(d / 3);
}

export default {
  id: 'bal-isle', lighting: 'moonlit', ambience: 'wind', floor: 0, terrain, water: ISLE.water, fallY: -6, surface: 'stone', bounds: [-30, -12, -34, 30, 80, 80],
  surfaceAt: (x, z) => (z > 58 ? 'dirt' : 'stone'),
  solids: [
    post(0, -17, 9, 60, { tag: 'tower' }),
    // causeway rails and island edge
    B(-3, 0, 27, -2.5, 1, 58, { tag: 'rail', cam: false }), B(2.5, 0, 27, 3, 1, 58, { tag: 'rail', cam: false }),
    inv(-18, -2, 27, -2.5, 6, 28), inv(2.5, -2, 27, 18, 6, 28), inv(-18, -2, -31, -17, 6, 28), inv(17, -2, -31, 18, 6, 28), inv(-18, -2, -31, 18, 6, -30),
    inv(-30, -2, 78, 30, 8, 79), inv(-30, -2, 57, -2.5, 6, 58), inv(2.5, -2, 57, 30, 6, 58),
    // gate posts
    block(-4, 26, 2, 6, 2, { tag: 'gatepost' }), block(4, 26, 2, 6, 2, { tag: 'gatepost' }),
    // guard hut
    B(-16, 0, -4, -10, 4, 3, { tag: 'hut', surface: 'wood' }),
    ...CRATES.map(([x, z, s]) => block(x, z, s, s, s, { tag: 'crate', surface: 'wood' })),
    // annex with the hatch on its roof
    B(4, 0, -24, 16, ISLE.roof, ISLE.net[1], { tag: 'roof' }),
    post(-13, 20, 1, 2.5, { tag: 'well' }),
  ],
  marks: {
    start: [0, 0, 66, N], shore: [3, 0, 62, N], way: [0, 0, 42, N], gate: [0, 0, 24, N], yard: [0, 0, 12, N],
    hut: [-9, 0, -0.5, W], stash: [-12, 0, 4.2, N], foot: [12, 0, -4, N], roof: [12, ISLE.roof, -8, N], hatch: [12, ISLE.roof, -11.5, N],
    p1: [-8, 0, 16, E], p2: [8, 0, 18, W], p3: [2, 0, 4, S], p4: [-6, 0, 2, E], hide: [14, 0, 22, W],
  },
  props: { hatch: { kind: 'grate', pos: [12, ISLE.roof, -13], size: [2.4, 0.2, 2.4] } },
  emitters: [{ fx: 'torch', pos: [-4, 4.6, 27.5] }, { fx: 'torch', pos: [4, 4.6, 27.5] }, { fx: 'chimney', pos: [-14.5, 7.5, -2] }],
  env: { reverb: 'outdoor', autoLights: false, sun: { dir: [0.6, 0.6, 0.45], color: '#9ab0ff', intensity: 1.8 }, sky: { top: '#080e28', mid: '#16244e', horizon: '#2e3e6a', clouds: 0.55, cloudColor: '#56648e', cloudShade: '#10162e', moonDir: [-0.62, 0.36, -0.7], moonSize: 5 },
    ambient: { color: '#6078c0', intensity: 0.4 }, fog: { color: '#22305a', density: 0.004, falloff: 0.03, start: 15 }, wind: [1.5, 0, 0.5] },
  assets: ['assets/ball/isle.glb'],
  view: () => import('../view/isle.js'),
};
