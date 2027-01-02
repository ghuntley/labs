// Inside the prison tower. A round shaft of radius 6.6, 14 m tall, with a barred grate overhead.
// The prisoners hang in chains before the flat north wall (z=-4.6). A deep arched window opens south
// onto the distant palace; its sill is at y=1.
import { B, inv, ring, N, S, E, W } from './geo.js';

export const CELL = { r: 6.6, h: 14, grate: 1.6, sill: 1, hang: 2.2, back: -4.6, win: [6.2, 7.8] };
const C = CELL, G = C.grate;

export default {
  id: 'bal-cell', lighting: 'dungeon', ambience: 'dungeon', floor: 0, surface: 'stone', bounds: [-8, -2, -8, 8, 20, 9],
  solids: [
    ...ring(0, 0, C.r, C.h, 32, { gaps: [[0, 0.3], [Math.PI, 0.8]] }),
    B(-6, 0, -6.5, 6, C.h, C.back, { tag: 'back' }),
    // window bay
    B(-2.2, 0, C.win[0], 2.2, C.sill, C.win[1], { tag: 'sill' }), B(-2.2, 4.4, C.win[0], 2.2, C.h, C.win[1], { tag: 'wall' }),
    B(-3.2, 0, 5.9, -2, C.h, C.win[1], { tag: 'wall' }), B(2, 0, 5.9, 3.2, C.h, C.win[1], { tag: 'wall' }),
    inv(-2.2, 0, C.win[1], 2.2, 5, C.win[1] + 0.4),
    // ceiling around the grate
    B(-7, C.h, -7, 7, C.h + 0.5, -G, { tag: 'ceiling' }), B(-7, C.h, G, 7, C.h + 0.5, 7, { tag: 'ceiling' }),
    B(-7, C.h, -2, -G, C.h + 0.5, 2, { tag: 'ceiling' }), B(G, C.h, -2, 7, C.h + 0.5, 2, { tag: 'ceiling' }),
    // roof around the hatch, where the rescuers stand
    ...ring(0, 0, 5, 3, 12, { y: C.h + 0.5, extra: { hidden: true } }),
  ],
  marks: {
    start: [0, 0, 0, N], center: [0, 0, 0.5, N],
    hang_c: [0, C.hang, -4.1, S], hang_w: [-2.6, C.hang + 0.2, -3.9, S], hang_e: [2.2, C.hang + 1.1, -4.2, S],
    floor_c: [0, 0, -2.8, S], floor_w: [-2.6, 0, -2.4, 0.5], floor_e: [2.2, 0, -2.8, -0.5],
    window: [0, 0, 5.2, S], sill: [0.6, C.sill, 6.9, N], lock: [3.6, 3.4, -4.5, S],
    roof: [0, C.h + 0.5, 2.6, N], roof_w: [-2.6, C.h + 0.5, 0.5, E], roof_e: [2.6, C.h + 0.5, 0.5, W], roof_n: [0, C.h + 0.5, -2.6, S],
    scrawl: [-5.8, 0, 1.5, W],
  },
  props: {
    grate: { kind: 'grate', pos: [0, C.h, 0], size: [3.4, 0.2, 3.4], surface: 'metal' },
    chains: { kind: 'chains', pos: [0, 0, -4.2], size: [6, 6, 0.5], state: 0 },
    lockbox: { kind: 'lockbox', pos: [3.6, 3.2, -4.5], size: [0.6, 0.7, 0.3], state: 0 },
  },
  emitters: [{ fx: 'drip', pos: [-3, 10, 2], size: 3 }, { fx: 'dust_motes', pos: [0, 5, 0], size: [8, 8, 8] }],
  env: { interior: true, reverb: 'dungeon', autoLights: false, sun: { dir: [0.45, 0.75, 0.5], color: '#a8b8c8', intensity: 1.5, shadow: 0.75 },
    ambient: { color: '#6c7c88', intensity: 0.24, ground: '#2a2c2c' }, fog: { color: '#141c22', density: 0.004, max: 0.3 }, fill: { color: '#b8c4cc', intensity: 0.22 }, rim: { color: '#98b0c8', intensity: 0.8 },
    shape: 0.4, wet: 0.2, vol: 0.8, grade: { target: 34, contrast: 1.1, vignette: 0.45 }, shotLight: { exposure: -0.3, contrast: 6 },
    sky: { top: '#040a1e', mid: '#0a1636', horizon: '#16264a', stars: 1, clouds: 0.25, cloudColor: '#1c2a48', cloudShade: '#080e20', moon: 0.8, moonDir: [-0.5, 0.5, -0.7] } },
  assets: ['assets/ball/cell.glb'],
  view: () => import('../view/cell.js'),
};
