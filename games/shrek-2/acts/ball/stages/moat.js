// The outer wall of the palace. North is -Z.
// The curtain wall's outer face is at z=0, its walk at y=20. The moat fills z 0..16 with water at y=-5.
// The drawbridge (10 wide, 16 long) hinges at (0,0,0). Prop `bridge` state 0 = raised, 1 = lowered.
// A gate passage runs north to an inner yard (z -10..-40) where the winch and its crew stand.
// The approach field runs south to z=190.
import { B, inv, post, block, N, S, E, W } from './geo.js';
import { fbm, smooth } from '../../../core/math.js';

export const MOAT = { wallH: 20, wallD: 10, gateW: 10, gateH: 15, span: 16, water: -5, bed: -9 };
export const CATAPULTS = [[-22, 20, -5], [22, 20, -5], [-40, 20, -5], [40, 20, -5]];
export const TOWERS = [[-11, -4, 5.5], [11, -4, 5.5], [-52, -5, 6], [52, -5, 6]];
export const CAUSEWAY = 24; // half width of the paved approach
export const ROCKS = [[-34, 60, 3], [36, 84, 3.5], [-30, 120, 2.6], [30, 140, 3]];

export function terrain(x, z) {
  if (z > 0 && z < MOAT.span) return MOAT.bed;
  if (z <= 0) return 0;
  const edge = Math.max(0, Math.abs(x) - 48) + Math.max(0, z - 200);
  return edge > 0 ? smooth(edge / 40) * (6 + 14 * fbm(x / 50, z / 50, 3, 7)) : 0;
}

const M = MOAT;
export default {
  id: 'bal-moat', lighting: 'night', ambience: 'battle', floor: 0, terrain, water: M.water, fallY: -30, surface: 'grass', bounds: [-60, -20, -44, 60, 90, 200],
  surfaceAt: (x, z) => (z < 0 || Math.abs(x) < CAUSEWAY ? 'stone' : 'grass'),
  solids: [
    B(-80, -10, -10, -5, M.wallH, 0, { tag: 'wall' }), B(5, -10, -10, 80, M.wallH, 0, { tag: 'wall' }),
    B(-5, M.gateH, -10, 5, M.wallH, 0, { tag: 'lintel' }),
    ...TOWERS.map(([x, z, r]) => post(x, z, r, 40, { y: -10, tag: 'tower' })),
    // parapet
    B(-80, M.wallH, -0.8, 80, M.wallH + 1.2, 0, { tag: 'parapet', cam: false }),
    post(-6.5, M.span + 1, 1.3, 5, { tag: 'post' }), post(6.5, M.span + 1, 1.3, 5, { tag: 'post' }),
    // bridge deck and the raised leaf
    B(-5, -1, 0, 5, 0, M.span + 0.5, { id: 'deck', off: true, surface: 'wood', tag: 'deck' }),
    inv(-5, 0, -0.2, 5, M.gateH, 0.6, { id: 'leaf' }),
    // banks
    inv(-80, -10, M.span - 0.6, -5, 6, M.span), inv(5, -10, M.span - 0.6, 80, 6, M.span), inv(-5, -10, M.span - 0.6, 5, 6, M.span, { id: 'bank' }),
    inv(-80, -10, 0, -5, 6, 0.5), inv(5, -10, 0, 80, 6, 0.5),
    // inner yard
    B(-30, 0, -46, 30, 12, -42, { tag: 'inner' }), B(-32, 0, -46, -28, 12, -10, { tag: 'inner' }), B(28, 0, -46, 32, 12, -10, { tag: 'inner' }),
    block(9, -16, 3, 2.2, 2, { tag: 'winch', surface: 'wood' }),
    ...ROCKS.map(([x, z, r]) => post(x, z, r, r, { tag: 'rock' })),
    inv(-50, -5, 0, -48, 40, 200), inv(48, -5, 0, 50, 40, 200), inv(-50, -5, 196, 50, 40, 198),
  ],
  marks: {
    start: [0, 0, 170, N], field1: [0, 0, 130, N], field2: [0, 0, 95, N], field3: [0, 0, 60, N], bank: [0, 0, 24, N], edge: [0, 0, 18, N],
    wait: [-14, 0, 34, N], wait2: [14, 0, 34, N],
    bridge: [0, 0, 8, N], gate: [0, 0, -3, N], passage: [0, 0, -8, N], yard: [0, 0, -20, N], winch: [9, 0, -18.5, S], crew: [6, 0, -20, S], inner: [0, 0, -38, N],
    top: [0, M.wallH, -3, S], top_e: [20, M.wallH, -2, S], top_w: [-20, M.wallH, -2, S], captain: [-18, M.wallH, -1.8, S],
    vat: [0, M.wallH, -2.5, S], sink: [16, M.water, 9, S],
  },
  props: {
    bridge: { kind: 'bridge', pos: [0, 0, 0], size: [10, 16, 1], state: 0 },
    vat: { kind: 'vat', pos: [0, M.wallH, -2], size: [5, 4, 3.5], state: 0 },
    winchwheel: { kind: 'winch', pos: [9, 1.4, -16], size: [3, 2, 2], state: 0 },
    ...Object.fromEntries(CATAPULTS.map((p, i) => ['cat' + i, { kind: 'catapult', pos: p, yaw: S, size: [4, 5, 6], surface: 'wood', breakable: false }])),
  },
  emitters: [{ fx: 'steam', pos: [0, 24.2, -2], scale: 1.5 }],
  env: { reverb: 'outdoor', autoLights: false, sun: { dir: [-0.6, 0.6, 0.5], color: '#8ea6e8', intensity: 1.2 },
    sky: { top: '#050a1c', mid: '#0e1a36', horizon: '#1e2e50', clouds: 0.8, cloudColor: '#2e3e62', cloudShade: '#0a1022', moonDir: [0.5, 0.42, -0.75], moonSize: 4, stars: 0.3 },
    ambient: { color: '#5470b0', intensity: 0.26 }, fog: { color: '#16223c', density: 0.0028, falloff: 0.015, start: 30 }, rim: { color: '#90b0ff', intensity: 0.9 }, wind: [1, 0, 0.4], shadowRange: 90,
    haze: 0.6, grade: { target: 34, contrast: 1.1, vignette: 0.45 }, shotLight: { exposure: -0.2 } },
  assets: ['assets/ball/moat.glb', 'assets/potion/nature.glb', 'assets/potion/clutter.glb', 'assets/arrival/kingdom.glb'],
  view: () => import('../view/moat.js'),
};
