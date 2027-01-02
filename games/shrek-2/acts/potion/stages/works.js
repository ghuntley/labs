// Outside the Fairy Godmother's works. A forest trail runs north to a clearing where a storybook cottage
// sits in front of an enormous factory. A stream crosses at z=8 under an arched footbridge.
import { B, block, post, invisible, lineDist, rectDist, N, S, E, W } from './util.js';
import { fbm, smooth, rng } from '../../../core/math.js';

export const TRAIL = [[-3, 70], [2, 52], [-2, 38], [1, 26], [0, 14], [0, 2], [0.5, -4], [0, -9]];
// The paved walk from the bridge to the door.
export const WALK = [[0, 4.4], [-0.6, 1.5], [-1.4, -2], [-1.0, -5.5], [0, -8], [0, -10.4]];
export const streamZ = x => 8 + 1.6 * Math.sin(x / 9) * smooth(Math.abs(x) / 8);
export const COTTAGE = { x: 0, z: -14, w: 9, d: 7, h: 4 };
export const WHEEL = [8.6, -8.6];
export const WHEEL_YAW = -0.75; // the wheel's face turns toward the bridge
export const SLAB = [6.5, 1.6];
export const WELL = [-15.5, -1.5];
export const WILLOW = [-12, -9];
// The great range, its front wall centred on x, z and turned by `yaw` degrees so its gable end comes forward.
export const FACTORY = { x: 8, z: -64, yaw: -26, len: 84, d: 20, h: 25, rise: 9, k: 1.15 };
const onWorks = (lx, lz) => { const a = (FACTORY.yaw * Math.PI) / 180, c = Math.cos(a) * FACTORY.k, s = Math.sin(a) * FACTORY.k; return [+(FACTORY.x + lx * c + lz * s).toFixed(2), +(FACTORY.z - lx * s + lz * c).toFixed(2)]; };
// Chimney tops [x, y, z, smoke colour], and where each stands in the range's own frame [lx, lz, radius].
export const FLUES = [[-30, -10, 60, '#e8607a', 2.8], [-20.5, -10, 61, '#78c860', 2.8], [-11, -10, 60.5, '#5a98e0', 2.8], [-1.5, -10, 62, '#a070d8', 2.8],
  [41, -10, 47, '#6e6a70', 2.5], [-70, -14, 64, '#6e6a70', 1.8], [-65, -18, 66, '#6e6a70', 1.8], [66, -34, 40, '#88c870', 1.8], [74, -40, 38, '#d878a8', 1.8], [82, -44, 36, '#e0a060', 1.8]];
export const STACKS = FLUES.map(([lx, lz, y, c]) => { const [x, z] = onWorks(lx, lz); return [x, +(y * FACTORY.k).toFixed(2), z, c]; });
// Great trunks that frame the view from the edge of the clearing [x, z, scale, kind].
export const FRAMERS = [[-6.5, 29, 1.15, 0], [7, 31, 1.0, 1]];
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
    block(WHEEL[0], WHEEL[1], 3.6, 3.6, 1.3, { surface: 'wood', tag: 'wheel', yaw: WHEEL_YAW }),
    B(4.5, 0, -17.5, 6.4, 6, -12.2, { tag: 'cottage' }),
    post(WELL[0], WELL[1], 1.05, 3, { tag: 'well', cam: false }),
    post(3.5, -21, 1.4, 10, { surface: 'wood', tag: 'tree' }),
    post(WILLOW[0], WILLOW[1], 0.9, 8, { surface: 'wood', tag: 'willow' }),
    // Footbridge deck.
    B(-1.3, -1, 4.6, 1.3, 0.25, 11.4, { surface: 'wood', tag: 'bridge' }),
    B(-1.5, 0, 5, -1.3, 1.2, 11, { cam: false, hidden: true }), B(1.3, 0, 5, 1.5, 1.2, 11, { cam: false, hidden: true }),
    invisible(-30, 0, -26, 30, 10, -25),
    ...FRAMERS.map(([x, z, s]) => post(x, z, s * 1.15, 12, { surface: 'wood', tag: 'tree' })),
    ...TREES.filter(t => Math.abs(t[0]) < 32 && t[2] !== undefined && t[1] < 68).map(([x, z, r]) => post(x, z, r, 12, { surface: 'wood', tag: 'tree', y: terrain(x, z) - 0.5 })),
  ],
  marks: {
    start: [1.5, 0, 54, N], bend: [-2, 0, 38, N], edge: [1, 0, 24, N], bridge: [0, 0.25, 8, N],
    lawn: [0, 0, -1, N], door: [0, 0, -9.0, N], wheel: [7.0, 0, -6.4, 2.4], willow: [-10.2, 0, -7.5, W],
  },
  props: { door: { kind: 'door', pos: [0, 0.1, -10.25], yaw: S, size: [1.5, 2.4, 0.1], state: 0 } },
  emitters: [
    { fx: 'pollen', pos: [0, 2, 20], size: 24 },
  ],
  env: {
    sun: { dir: [-0.62, 0.62, 0.48], color: '#ffe2b4', intensity: 3.9, soft: 2 }, ambient: { color: '#a8b8d4', intensity: 0.4, ground: '#6a6030' },
    sky: { top: '#3a6cb0', mid: '#7aa2cc', horizon: '#c8d0d4', clouds: 0.5 }, fog: { color: '#a0aec0', density: 0.0016, falloff: 0.012, start: 30, sun: 0.5, max: 0.75 },
    bounce: { color: '#b8a060', intensity: 0.22 }, rim: { color: '#ffdca0', intensity: 0.6 }, wind: [0.8, 0, 0.2], gaps: 0.55, dapple: 0.25, vol: 0.5, shape: 0.3,
    grade: { contrast: 1.12, vignette: 0.32 }, shadowRange: 60, reverb: 'outdoor',
  },
  assets: ['assets/potion/works.glb', 'assets/potion/nature.glb', 'assets/potion/clutter.glb'],
  view: () => import('../view/works.js'),
};
