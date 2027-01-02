// The Muffin Man's bakery on Drury Lane. North is -Z.
// Lane and front garden z 6..34 with an arched gate at z=15. Shop x -4.2..4.2, z -4..6 with the front door at (0,6).
// Behind it the great bakehouse x -14..14, z -34..-4.3: mixing vat in the middle,
// the giant oven across the north end (mouth at z=-27), stores along both sides.
import { B, inv, walls, post, block, rectOut, N, S, E, W } from './geo.js';
import { smooth } from '../../../core/math.js';

export const BAKE = { shop: 4.2, gate: 15, vat: [0, -15, 3.2, 1.6], oven: -27, tray: -23.6, back: -34, h: 14, bellows: [10.8, -26.5], mill: [13.5, 13, -9.5], stacks: [[-0.6, 19, -12], [1.6, 20, -13]], drops: [-1.05, 0.2, 1.45] };

// The bakery sits on a knoll; the country falls away around it.
const ramp = (a, b, v) => smooth((v - a) / (b - a));
export function terrain(x, z) {
  const d = rectOut(x, z, -14, -36, 17, 36);
  if (d <= 0) return 0;
  return -7 * ramp(1, 30, d) + 34 * ramp(50, 240, d) + ramp(0, 40, d) * (2.5 * Math.sin(x * 0.07 + z * 0.05) + 1.5 * Math.sin(z * 0.13 - x * 0.09));
}

// Lighting inside the bakehouse.
// Moonlight through the high windows and the oven's fire carry the room.
export const INSIDE = ['forge', { interior: true, outside: 'night', hdri: 'hearth', sun: { dir: [-0.55, 0.75, 0.35], color: '#f0dcc8', intensity: 1.25, shadow: 0.8 },
  ambient: { color: '#8c8c9c', intensity: 0.22, ground: '#5a3c28', hdriMix: 0.5 }, fog: { color: '#2a201c', density: 0.008, max: 0.5, start: 6, falloff: 0.01 },
  fill: { color: '#ffd8b8', intensity: 0.22 }, bounce: { color: '#c89870', intensity: 0.22 }, rim: { color: '#ffa868', intensity: 0.8 }, haze: 0.5, vol: 0.4, shape: 0.4, glow: 1,
  grade: { target: 52, contrast: 1.12, vignette: 0.45, saturation: 0.95 }, shadowRange: 30, wind: [0.1, 0, 0.1] }];

export default {
  id: 'bal-bakery', lighting: 'night', ambience: 'bakery', floor: 0, surface: 'wood', bounds: [-16, -2, -36, 16, 30, 36],
  surfaceAt: (x, z) => (z > 6 ? (Math.abs(x) < 1.5 ? 'stone' : 'grass') : z < -4 ? 'stone' : 'wood'),
  solids: [
    ...walls(-BAKE.shop, -4, BAKE.shop, 6, 4.2, { surface: 'wood', doors: [{ side: 's', at: 0, w: 2.2, h: 3 }, { side: 'n', at: 0, w: 3.4, h: 3.6 }] }),
    ...walls(-14, BAKE.back, 14, -4.3, BAKE.h, { t: 0.5, doors: [{ side: 's', at: 0, w: 3.4, h: 3.6 }] }),
    // shop counter and shelves
    block(-2.6, 0.5, 0.9, 1, 4.4, { surface: 'wood', tag: 'counter', cam: false }), B(3.6, 0, -3.5, 4.2, 3, 5, { surface: 'wood', tag: 'shelf' }),
    // bakehouse
    post(0, -15, 3.2, 1.6, { surface: 'wood', tag: 'vat', cam: false }),
    B(-9, 0, BAKE.back, 9, 14, BAKE.oven, { tag: 'oven' }),
    B(-5, 0, BAKE.tray - 2.9, 5, 0.5, BAKE.tray + 2.9, { id: 'tray', tag: 'tray', surface: 'metal', cam: false }),
    B(-14, 0, -24, -12.6, 5, -8, { surface: 'wood', tag: 'racks' }), B(12.6, 0, -24, 14, 5, -8, { surface: 'wood', tag: 'racks' }),
    block(8, -9, 4, 1, 1.6, { surface: 'wood', tag: 'bench', cam: false }), block(-8, -9, 4, 1, 1.6, { surface: 'wood', tag: 'bench', cam: false }),
    post(BAKE.bellows[0], BAKE.bellows[1], 1.1, 1.6, { surface: 'wood', tag: 'bellows', cam: false }),
    B(-14, 0, -34, -9, 4, -28.5, { tag: 'stores' }), B(9, 0, -34, 14, 4, -29, { tag: 'stores' }),
    // garden
    inv(-12, -1, 6, -11, 6, 36), inv(11, -1, 6, 12, 6, 36), inv(-12, -1, 34, 12, 6, 35), inv(-12, -1, 5.5, -BAKE.shop, 6, 6.3), inv(BAKE.shop, -1, 5.5, 12, 6, 6.3),
    post(-2.3, BAKE.gate, 0.5, 3, { tag: 'pier' }), post(2.3, BAKE.gate, 0.5, 3, { tag: 'pier' }),
    post(-6.2, 21, 0.15, 4, { tag: 'signpost', cam: false }), block(-7.8, 12.5, 1, 1, 1.2, { tag: 'bin', surface: 'wood', cam: false }),
  ],
  marks: {
    start: [0, 0, 29, N], lane: [0, 0, 20, N], step: [0, 0, 7.6, N], doorway: [0, 0, 5, S], shop: [0, 0, 1, N], counter: [-2.6, 1, 0.5, E],
    hall: [0, 0, -7, N], vat: [0, 0, -10.8, N], vat_e: [4.2, 0, -15, W], vat_w: [-4.2, 0, -15, E], perch: [-7, 1, -9, E],
    flour: [-11.5, 0, -12, W], butter: [-11.5, 0, -20, W], spice: [11.5, 0, -13, E], sugar: [11.5, 0, -20, E], sweets: [8, 0, -10.6, S],
    tray: [0, 0, -19.9, N], oven: [6.5, 0, -25.5, N], bellows: [10.8, 0, -24.6, N],
  },
  props: {
    door: { kind: 'door', pos: [0, 0, 6.15], size: [2.2, 3, 0.12], state: 0 },
    dough: { kind: 'dough', pos: [0, 1.3, -15], size: [5.6, 0.6, 5.6], state: 0 },
    spoon: { kind: 'bigspoon', pos: [0, 1.2, -15], size: [0.4, 6, 0.4], state: 0 },
    // tray state: 0 empty, 0.5 dough, then one gumdrop per sixth
    tray: { kind: 'tray', pos: [0, 0, BAKE.tray], size: [10, 0.5, 5.8], state: 0 },
    oven: { kind: 'ovendoor', pos: [0, 0, BAKE.oven], size: [12, 10, 0.4], state: 0 },
  },
  emitters: [...BAKE.stacks.map(pos => ({ fx: 'chimney', pos, scale: 1.5 })), { fx: 'dust_motes', pos: [0, 5, -16], size: [20, 8, 20] }],
  env: { interior: false, reverb: 'hall', autoLights: false, sun: { dir: [-0.6, 0.55, 0.5], color: '#88a4e8', intensity: 1.2 },
    sky: { top: '#060c20', mid: '#101e3c', horizon: '#22345a', clouds: 0.85, cloudColor: '#34466c', cloudShade: '#0c1428', moonDir: [-0.55, 0.4, -0.75], moonSize: 4, stars: 0.4 },
    ambient: { color: '#5470b0', intensity: 0.3 }, fog: { color: '#18243e', density: 0.007, falloff: 0.03, start: 15 }, rim: { color: '#90b0ff', intensity: 0.9 }, wind: [0.8, 0, 0.3], shadowRange: 40,
    grade: { target: 38, contrast: 1.1, vignette: 0.45 } },
  assets: ['assets/ball/bakery.glb'],
  view: () => import('../view/bakery.js'),
};
