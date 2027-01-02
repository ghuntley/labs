// The palace library, dressed for Fiona's baby shower.
// Great arch onto the terrace west, hearth (and the secret passage behind it) north, doors east.
// Prop `hearth`.state 0..1 slides the fireplace aside; `doors`.state opens the entrance.
import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';
const F = { mat: 'wood', cam: false };
// sofa, Fiona's chair and the coffee table
const LOUNGE = [block(-3, -3.2, 3.4, 0.9, 1.1, F), block(1.6, -1.6, 1.2, 1, 1.1, F), pillar(-2.6, -0.8, 0.7, 0.6, F)];
// Deep invisible backing so that dashes in a fight cannot pass through the thin walls.
const back = (x0, z0, x1, z1, o = {}) => ({ min: [x0, -2, z0], max: [x1, 12, z1], clip: true, ...o });
const BACKING = [back(-30, -20, -11.3, 12), back(-12, 9.3, 12, 20), back(-12, -20, 1.2, -9.3), back(4.8, -20, 12, -9.3), back(1, -20, 5, -16.3), back(1.2, -16, 4.8, -9.4, { id: 'passage' }),
  back(11.3, -12, 30, -3.3), back(11.3, 3.3, 30, 12), back(26.3, -4, 30, 4), back(11.2, -3.3, 20, 3.3, { id: 'gate' })];
const COLS = [...BACKING,...room(-11, -9, 11, 9, 10, { gaps: [{ side: 'e', at: 0, w: 3.6, h: 5 }, { side: 'n', at: 3, w: 2.6, h: 3 }, { side: 'w', at: 0, w: 7, h: 7.5 }] }),
    { min: [-11.6, 0, -4], max: [-11, 8, 4], clip: true },
    { min: [1.5, 0, -9.4], max: [4.5, 4, -9], id: 'passage', clip: true },
    ...room(1.5, -16, 4.5, -9.3, 3.4, { skip: 's' }),
    ...room(11.3, -3, 26, 3, 6, { skip: 'w' }),
    { min: [10.9, 0, -2], max: [11.2, 5, 2], id: 'gate', clip: true },
    block(3, -8.3, 5, 3, 1.4, { id: 'hearthc', cam: false }),
    ...LOUNGE,
    block(2, 7.6, 5, 0.9, 1.3, F), // buffet
    block(-7, 6.5, 3, 0.85, 1.4, F), // long table
    pillar(8, -6.5, 0.7, 1.4, F), // globe
    block(10.6, 5.8, 0.8, 4, 4.4, F), block(10.6, -5.5, 0.8, 4, 4, F), block(-7, -8.6, 6, 4, 0.8, F), block(8.6, -8.6, 3.6, 4, 0.8, F), pillar(7.5, 5.5, 1.4, 1, F)];
// `tea`: the interrogation, with a tea table set out in the open. Top at y = 0.64, centred on TEA.
export const TEA = [-2, 0, 3.4];
const SIEGE = { look: 'palace', ambience: 'town_chaos', env: { sky: { zenith: '#6a7090', horizon: '#e8b890', clouds: 0.6 }, fog: { color: '#d8b090', density: 0.003 }, sun: { dir: [-0.8, 0.4, 0.25], color: '#ffb080', intensity: 1.8 }, ambient: 0.8, exposure: 1.1, dress: { theme: 'library', density: 0.5, maxHeight: 1, bounds: [-11, -9, 11, 9.5], keepOut: [[8, 0, 3], [3, -6, 3]] } } };
export default {
  id: 'c-library', look: 'palace', ambience: 'palace', floor: 0, floorMat: 'stone', bounds: [-30, -5, -20, 30, 20, 12],
  colliders: COLS,
  marks: { start: [0, 0, 3, N], center: [0, 0, 2, N], chair: [1.6, 0, -1.5, -0.9], host: [0.4, 0, -0.4, -1.2],
    sofa1: [-4.1, 0, -3.1, S], sofa2: [-3, 0, -3.1, S], sofa3: [-1.9, 0, -3.1, S], sofaSide: [-5.4, 0, -2.8, 0.5],
    gifts: [3.6, 0, 1.2, -1.4], buffet: [2, 0, 6.2, S], tea: [-7, 0, 6.5, N], teaFront: [-7, 0, 4.8, S],
    window: [-9.6, 0, 0, W], terrace: [-19, 0, 0, E], hearth: [3, 0, -6.6, N], passage: [3, 0, -13, N],
    door: [9.5, 0, 0, E], outside: [16, 0, 0, W], secret: [9.6, 0, 8.3, 0] },
  props: { doors: { kind: 'c-none', pos: [11.1, 0, 0], yaw: W, size: [3.6, 5, 0.2] }, hearth: { kind: 'c-none', pos: [3, 0, -9], size: [5, 5, 1.4] } },
  env: { interior: true, reverb: 0.4, sky: { zenith: '#5a8ad0', horizon: '#d8e4f0', clouds: 0.4 }, fog: { color: '#c8d4e4', density: 0.002 }, sun: { dir: [-0.8, 0.5, 0.25], color: '#ffe0b0', intensity: 2.4 }, ambient: 0.8, exposure: 1.0, contrast: 1.12, dress: { theme: 'library', density: 0.3, maxHeight: 1.4, bounds: [-11, -9, 11, 9.5], decals: ['petals'], keepOut: [[0, 1, 6], [8, 0, 3], [3, -6, 3]] } },
  emitters: [{ fx: 'dust_motes', pos: [-5, 3, 0], size: [10, 5, 10] }],
  assets: ['assets/crown/tuftchair.glb', 'assets/crown/hearth.glb', 'assets/crown/globe.glb'],
  cams: [[8, 4, 6, -6, 2.5, -3], [-8, 3.5, 5, 6, 2.5, -5], [4, 3, 1, -18, 4, 0], [-6, 3, -6, 4, 2, 7]],
  variants: { siege: SIEGE, tea: { ...SIEGE, ambience: 'room', replaceColliders: true, colliders: [...COLS.filter(c => !LOUNGE.includes(c)), block(TEA[0], TEA[2], 3.4, 0.8, 1.3, F)] } },};
