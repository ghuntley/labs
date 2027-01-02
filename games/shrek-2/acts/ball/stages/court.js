// The royal ballroom courtyard. North is -Z.
// Round inlaid dance floor (r 11) at the origin. Grand stairs climb north to the palace doors at y 3.2;
// the clock and banner hang above them. The band shell stands south, its deck at y 1.4.
// Royal thrones on a low dais to the west; lantern trees and banquet tables line both sides.
// One layout serves every mood so the view stays cached: the `rig` prop carries mood, show and clock.
import { B, inv, post, block, N, S, E, W } from './geo.js';

export const COURT = { floorR: 11, halfW: 26, stairZ0: -18, stairZ1: -26, stairW: 10, top: 3.2, doorZ: -32, stageZ: 19, stageY: 1.4, stageW: 28, stageD: 12, clock: [0, 17.6, -31.3] };
export const TREES = [[-22, -12], [-23, 4], [-22, 13], [22, -12], [23, -3], [23, 6], [22, 14]];
export const TABLES = [[17.5, -9], [18, 0], [17.5, 9], [-17.5, 10]];
export const CANDELABRA = [[-6.2, -17.5], [6.2, -17.5], [-13, -19], [13, -19], [-20, -19], [20, -19]];
// Crystal chandeliers hung from the boughs: [x, y, z, r], two to a tree, the larger toward the floor.
export const CHANDELIERS = TREES.flatMap(([x, z], i) => {
  const s = Math.sign(x), j = (i % 3) * 0.3, q = i % 2 ? 1 : -1;
  return [[x - s * 3.5, 5.4 + j, z + q * 0.8, 1.0], [x - s * 1.5, 4.8 + j * 0.5, z - q * 3.4, 0.72]];
});
// Flower beds [x0, z0, x1, z1], candle rails [x0, z0, x1, z1] and long buffets [x, z, length, yaw].
export const BEDS = [[-25.5, -21.9, -7, -20.6], [7, -21.9, 25.5, -20.6], [24.6, -20, 25.9, 16.5], [-25.9, -20, -24.6, -9.5], [-25.9, 0.5, -24.6, 16.5], [-25.5, 22.6, -16.6, 23.9], [16.6, 22.6, 25.5, 23.9]];
export const RAILS = [[16.6, -16.5, 16.6, -12.5], [16.6, -5.8, 16.6, -3], [16.6, 3, 16.6, 5.8], [16.6, 12.2, 16.6, 16], [-16.6, -16.5, -16.6, -10.5], [-16.6, 1.5, -16.6, 6.8], [-16.6, 13.2, -16.6, 14.8],
  [-12, -19.4, -7.4, -19.4], [7.4, -19.4, 12, -19.4], [-19, -19.4, -14, -19.4], [14, -19.4, 19, -19.4]];
export const BUFFETS = [[24.8, 19.5, 5, -Math.PI / 2], [-24.8, 19.5, 5, Math.PI / 2]];
const C = COURT;
// Lighting per mood: [preset, overrides].
const SKY = { top: '#080e24', mid: '#141e3c', horizon: '#2c3048', moonDir: [-0.5, 0.45, 0.75], clouds: 0.15, cloudColor: '#3a4664', cloudShade: '#10162a' };
export const LOOKS = {
  // Warm key over the dancers, cool and dim surroundings, the light carried by lamps.
  ball: ['ball', { sun: { dir: [0.55, 0.62, 0.5], color: '#ffd8b4', intensity: 1.35, soft: 2.4 }, ambient: { color: '#7c88b8', intensity: 0.2, ground: '#4a3828', hdriMix: 0.5 }, sky: SKY,
    fog: { color: '#1c2030', density: 0.004, start: 10 }, fill: { color: '#ffd8b0', intensity: 0.24 }, bounce: { color: '#d0a888', intensity: 0.18 }, rim: { color: '#ffb878', intensity: 0.8 },
    shape: 0.4, haze: 0.5, vol: 0.15, lamps: 1.3, grade: { target: 56, contrast: 1.16, vignette: 0.42, bloom: 0.1, gain: [0.95, 1.02, 1.0] } }],
  show: ['ball', { sun: { dir: [0.55, 0.62, 0.5], color: '#ecdcd8', intensity: 1.6, soft: 2.4 }, ambient: { color: '#6c74c0', intensity: 0.26, ground: '#3a3048', hdriMix: 0.5 }, sky: { ...SKY, horizon: '#34304e' },
    fog: { color: '#1e1e38', density: 0.005, start: 10 }, fill: { color: '#f0d8e8', intensity: 0.24 }, bounce: { color: '#b090c0', intensity: 0.15 }, rim: { color: '#a090ff', intensity: 1 },
    shape: 0.4, haze: 0.7, vol: 0.25, lamps: 1.3, grade: { target: 66, contrast: 1.14, vignette: 0.4 } }],
  party: ['party', { sun: { color: '#d8c0ff', intensity: 1.1 }, ambient: { color: '#8070c8', intensity: 0.28, ground: '#40305a' }, sky: { top: '#0c0a24', mid: '#1c1640', horizon: '#3a2c60' },
    fog: { color: '#241c40', density: 0.005 }, haze: 0.5, shape: 0.4, grade: { target: 64, contrast: 1.16 } }],
  // The guests have gone; a few lamps and a pale moon remain.
  after: ['moonlit', { sun: { dir: [-0.45, 0.7, 0.55], color: '#d8d4d0', intensity: 1.2 }, sky: { moonDir: [0.5, 0.5, -0.7], moonSize: 6, top: '#0a1024', mid: '#18223c', horizon: '#2e3650' },
    ambient: { color: '#8890b0', intensity: 0.22, ground: '#3c3630' }, fog: { color: '#222838', density: 0.004, sun: 0.2 }, rim: { color: '#c8d0f0', intensity: 0.8 }, fill: { color: '#e0d8d0', intensity: 0.24 },
    vol: 0.3, rays: 0.15, grade: { target: 58, from: 'ball' } }],
};

export default {
  id: 'bal-court', lighting: 'ball', ambience: 'ballroom', floor: 0, surface: 'stone', bounds: [-27, -4, -44, 27, 60, 34],
  surfaceAt: (x, z) => (Math.abs(x) < 1.6 && z < -32 ? 'carpet' : 'tile'),
  solids: [
    // stairs and landing
    { ramp: [0, 0, -22, C.stairW, C.top, 8], yaw: N, tag: 'stairs' },
    B(-5, 0, -32, 5, C.top, -26, { tag: 'landing' }),
    B(-5.8, 0, -32, -5, C.top + 1, -18.6, { tag: 'balustrade', cam: false }), B(5, 0, -32, 5.8, C.top + 1, -18.6, { tag: 'balustrade', cam: false }),
    // terrace either side of the stairs, and the facade
    B(-30, 0, -32, -5.8, C.top, -22, { tag: 'terrace' }), B(5.8, 0, -32, 30, C.top, -22, { tag: 'terrace' }),
    B(-40, 0, -46, -3, 40, -32, { tag: 'facade' }), B(3, 0, -46, 40, 40, -32, { tag: 'facade' }), B(-3, C.top + 7, -46, 3, 40, -32, { tag: 'facade' }),
    B(-3, 0, -46, 3, C.top, -32, { tag: 'vestibule' }), inv(-3, 0, -45, 3, 12, -43),
    inv(-3, C.top, -32.3, 3, C.top + 7, -31.9, { id: 'doors', off: true }),
    // stage
    B(-14, 0, 19, 14, C.stageY, 31, { tag: 'stage', surface: 'wood' }),
    { ramp: [0, 0, 17, 6, C.stageY, 4], yaw: S, tag: 'stagesteps', surface: 'wood' },
    B(-16, 0, 31, 16, 20, 34, { tag: 'shell' }), B(-16, 0, 21, -14, 14, 31, { tag: 'shell' }), B(14, 0, 21, 16, 14, 31, { tag: 'shell' }),
    B(-9.3, C.stageY, 27.2, 9.3, C.stageY + 0.8, 31, { tag: 'riser', surface: 'wood' }),
    block(-8, 23.7, 1.7, 1.08, 2.2, { y: C.stageY, tag: 'piano', surface: 'wood', cam: false }),
    // enclosure
    B(-34, 0, -32, -26, 16, 34, { tag: 'wing' }), B(26, 0, -32, 34, 16, 34, { tag: 'wing' }),
    B(-30, 0, 24, -16, 3, 26, { tag: 'hedge', surface: 'grass' }), B(16, 0, 24, 30, 3, 26, { tag: 'hedge', surface: 'grass' }),
    // royal dais
    B(-21, 0, -8, -16, 0.3, -1, { tag: 'dais', surface: 'carpet' }), B(-21.4, 0, -8.4, -21, 4.5, -0.6, { tag: 'screen', surface: 'wood' }),
    block(-19.6, -5.6, 0.9, 0.5, 1, { y: 0.3, tag: 'throne', surface: 'wood', cam: false }), block(-19.6, -3.4, 0.9, 0.5, 1, { y: 0.3, tag: 'throne', surface: 'wood', cam: false }),
    ...TREES.map(([x, z]) => post(x, z, 0.6, 9, { surface: 'wood', tag: 'tree' })),
    ...TREES.map(([x, z]) => post(x, z, 1.8, 0.6, { tag: 'planter', cam: false })),
    ...BEDS.map(([a, b, c, d]) => B(a, 0, b, c, 0.6, d, { tag: 'bed', cam: false })),
    ...RAILS.map(([a, b, c, d]) => B(Math.min(a, c) - 0.18, 0, Math.min(b, d) - 0.18, Math.max(a, c) + 0.18, 0.85, Math.max(b, d) + 0.18, { tag: 'rail', cam: false })),
    ...BUFFETS.map(([x, z, l]) => block(x, z, 1.1, 0.9, l, { tag: 'buffet', surface: 'wood', cam: false })),
    B(-23, 0, -9, -21.4, 3, 0, { tag: 'hedge', surface: 'grass' }),
    ...TABLES.map(([x, z]) => post(x, z, 1.3, 0.85, { surface: 'wood', tag: 'table', cam: false })),
    ...CANDELABRA.map(([x, z]) => post(x, z, 0.25, 3.4, { surface: 'metal', tag: 'candelabra', cam: false })),
  ],
  marks: {
    start: [0, C.top, -29, S], doors: [0, C.top, -31, S], vestibule: [0, C.top, -40, S], landing: [0, C.top, -27, S],
    stair_mid: [0, 1.6, -22, S], stair_foot: [0, 0, -16.5, S], herald: [3.8, C.top, -27.5, S],
    center: [0, 0, 0, N], a: [-1, 0, 0, E], b: [1, 0, 0, W], n: [0, 0, -8, S], s: [0, 0, 8, N], e: [9, 0, 0, W], w: [-9, 0, 0, E],
    ne: [8, 0, -8, -0.8], nw: [-8, 0, -8, 0.8], se: [8, 0, 8, -2.36], sw: [-8, 0, 8, 2.36],
    king: [-18.6, 0.3, -5.6, E], queen: [-18.6, 0.3, -3.4, E], dais: [-15, 0, -4.5, W],
    stage: [0, C.stageY, 21.5, N], stage_l: [-3, C.stageY, 22, N], stage_r: [3, C.stageY, 22, N], stage_foot: [0, 0, 14, S], stage_edge: [1.5, C.stageY, 19.8, N],
    piano: [-8, C.stageY, 22.1, S], wings: [-11.5, C.stageY, 21, N], wings_e: [11.5, C.stageY, 21, N],
    side_e: [14, 0, 4, W], side_w: [-14, 0, 5, E], nook: [20, 0, -16, W], nook_w: [-18, 0, 16, E],
    // upper windows on the facade, for gags
    window_e: [11.5, 9, -32.4, S], window_w: [-11.5, 9, -32.4, S],
  },
  props: {
    // data: mood 'ball'|'show'|'party'|'after', show 0..1, clock (minutes to midnight), pulse
    rig: { kind: 'rig', pos: [0, 0, 0], size: [0.1, 0.1, 0.1], invisible: true, data: { mood: 'ball', show: 0, clock: 40, pulse: 0, spot: null } },
    doors: { kind: 'doors', pos: [0, C.top, -32], yaw: S, size: [6, 7, 0.3], state: 1 },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 4, 0], size: [30, 6, 30] }],
  env: { interior: false, reverb: 'outdoor', sun: { dir: [0.35, 0.75, 0.55] }, wind: [0.3, 0, 0.1], shadowRange: 40 },
  assets: ['assets/ball/court.glb'],
  view: () => import('../view/court.js'),
};
