// Outside the Fairy Godmother's works. A forest trail runs north to a clearing where a storybook cottage
// sits in front of an enormous factory. A stream crosses at z=8 under an arched footbridge.
import { B, block, post, invisible, lineDist, rectDist, N, S, E, W } from './util.js';
import { fbm, smooth, rng } from '../../../core/math.js';

export const TRAIL = [[-3, 70], [2, 52], [-2, 38], [1, 26], [0, 14], [0, 2], [0.5, -4], [0, -9]];
export const streamZ = x => 8 + 1.6 * Math.sin(x / 9) * smooth(Math.abs(x) / 8);
export const COTTAGE = { x: 0, z: -14, w: 9, d: 7, h: 4 };
export const WHEEL = [6.2, -12.5];
export const WILLOW = [-12, -9];
export const FACTORY = { x0: -60, x1: 60, z: -78, h: 28 };
// Chimney tops [x, y, z, smoke colour].
export const STACKS = [[-34, 58, -90, '#ff70c0'], [-24, 60, -90, '#70d0ff'], [-14, 58, -90, '#ffe060'], [-4, 59, -90, '#b080ff'], [30, 52, -96, '#90ff80'], [44, 48, -104, '#ff9060']];
const CLEAR = [-20, -28, 20, 24];

export function terrain(x, z) {
  const out = Math.min(rectDist(x, z, CLEAR), lineDist(x, z, TRAIL) - 5, rectDist(x, z, [-120, -200, 120, -26]));
  let y = out > 0 ? smooth(out / 20) * (1.5 + 6 * fbm(x / 30 + 3, z / 30, 3, 21)) : 0;
  const s = Math.abs(z - streamZ(x));
  if (s < 3.2 && Math.abs(x) < 60) y -= 0.7 * smooth(1 - s / 3.2);
  return y;
}

export const TREES = (() => {
  const r = rng(2400), out = [];
  for (let i = 0; i < 1500 && out.length < 110; i++) {
    const x = r.range(-60, 60), z = r.range(-28, 90), rad = r.range(0.5, 1.2);
    if (rectDist(x, z, [-17, -30, 17, 20]) < 1 || lineDist(x, z, TRAIL) < 4 + rad || Math.abs(z - streamZ(x)) < 4) continue;
    if (Math.abs(x - 3) < 12 + Math.max(0, 40 - z) * 0.25 && z < 44) continue; // keeps the reveal crane clear
    if (out.some(t => Math.hypot(t[0] - x, t[1] - z) < 6)) continue;
    out.push([+x.toFixed(1), +z.toFixed(1), +rad.toFixed(2), r.int(0, 2)]);
  }
  return out;
})();

export default {
  id: 'pot-works', lighting: 'day', ambience: 'forest', floor: 0, terrain, surface: 'grass',
  surfaceAt: (x, z) => (Math.abs(z - streamZ(x)) < 1.8 && Math.abs(x) > 1.3 ? 'water' : lineDist(x, z, TRAIL) < 1.6 ? 'dirt' : 'grass'),
  bounds: [-30, -5, -30, 30, 80, 66],
  solids: [
    B(-COTTAGE.w / 2, 0, COTTAGE.z - COTTAGE.d / 2, COTTAGE.w / 2, 6, COTTAGE.z + COTTAGE.d / 2, { tag: 'cottage' }),
    block(WHEEL[0], WHEEL[1], 1.2, 3.4, 3.6, { surface: 'wood', tag: 'wheel' }),
    post(WILLOW[0], WILLOW[1], 0.9, 8, { surface: 'wood', tag: 'willow' }),
    // Footbridge deck.
    B(-1.3, -1, 4.6, 1.3, 0.25, 11.4, { surface: 'wood', tag: 'bridge' }),
    B(-1.5, 0, 5, -1.3, 1.2, 11, { cam: false, hidden: true }), B(1.3, 0, 5, 1.5, 1.2, 11, { cam: false, hidden: true }),
    invisible(-30, 0, -26, 30, 10, -25),
    ...TREES.filter(t => Math.abs(t[0]) < 32 && t[2] !== undefined && t[1] < 68).map(([x, z, r]) => post(x, z, r, 12, { surface: 'wood', tag: 'tree', y: terrain(x, z) - 0.5 })),
  ],
  marks: {
    start: [1.5, 0, 54, N], bend: [-2, 0, 38, N], edge: [1, 0, 24, N], bridge: [0, 0.25, 8, N],
    lawn: [0, 0, -1, N], door: [0, 0, -9.0, N], wheel: [8.2, 0, -12, W], willow: [-10.2, 0, -7.5, W],
  },
  props: { door: { kind: 'door', pos: [0, 0.1, -10.25], yaw: S, size: [1.5, 2.4, 0.1], state: 0 } },
  emitters: [
    { fx: 'pollen', pos: [0, 2, 20], size: 24 },
  ],
  env: { sun: { dir: [-0.6, 0.65, 0.45] }, wind: [0.8, 0, 0.2], gaps: 0.5, reverb: 'outdoor' },
  assets: ['assets/potion/works.glb', 'assets/potion/nature.glb'],
  view: () => import('../view/works.js'),
};
