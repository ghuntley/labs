// Inside Shrek's swamp house. Front door south, hearth north, kitchen west, bedroom alcove east.
// Variants: dream (dim, no nursery things), night.
import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';

const W_ = { mat: 'wood', cam: false };
const cols = [...room(-8, -6, 8, 6, 5.5, { mat: 'wood', gaps: [{ side: 'e', at: 0, w: 4.4, h: 3.6 }] }),
  ...room(8.3, -3.6, 14.5, 3.6, 4.6, { mat: 'wood', skip: 'w' }),
  block(0, -5.5, 4, 3, 1, W_), // hearth
  pillar(-2.9, -3.6, 0.6, 1, W_), pillar(2.9, -3.6, 0.6, 1, W_), // chairs
  block(-5.2, 1.2, 1.4, 0.95, 3, W_), // table
  block(-7.5, -3, 1, 1, 3.4, W_), // counter
  block(5.5, -5.6, 2.4, 2.6, 0.7, W_), // shelf
  pillar(5.6, 3.6, 0.75, 1, W_), // tub
  block(12.6, 0, 3.2, 0.8, 3.2, W_), block(-6.8, 3.9, 1, 0.8, 1.2, W_), block(7.6, -3.9, 0.7, 1, 1.3, W_), pillar(-4.4, -4.4, 0.4, 0.7, W_), block(-2.6, 5.5, 1, 0.8, 0.6, W_)];
const nursery = [block(10, -2.9, 2.6, 1, 1, W_), block(4.6, 5.4, 2, 0.95, 1, W_)];

export default {
  id: 'c-hut', look: 'cottage', ambience: 'nursery', floor: 0, floorMat: 'wood', bounds: [-9, -2, -7, 16, 8, 12],
  colliders: [...cols, ...nursery],
  marks: { start: [0, 0, 4.4, N], center: [0, 0, 0.5, N], door: [0, 0, 5, S], outside: [0, 0, 7.4, N],
    hearth: [0, 0, -3.6, N], chairL: [-2.9, 0, -3.6, 0.6], chairR: [2.9, 0, -3.6, -0.6],
    table: [-3.7, 0, 1.2, W], counter: [-6.2, 0, -3, W], shelf: [5.5, 0, -4.4, N], tub: [4.3, 0, 3.2, 1.3], change: [4.6, 0, 4.2, S],
    curtain: [7, 0, 0, E], bedroom: [10, 0, 0.5, E], bedL: [12.8, 0, -0.7, W], bedR: [12.8, 0, 0.7, W], crib: [10, 0, -1.7, N],
    secret: [13.5, 0, 2.8, 0] },
  props: { door: { kind: 'c-none', pos: [-1.3, 0, 6.1], size: [2.6, 3.4, 0.15] }, curtain: { kind: 'c-none', pos: [8.1, 0, 0], yaw: W, size: [4.4, 3.6, 0.2], state: 1 } },
  env: { interior: true, reverb: 0.25, sun: { dir: [-0.6, 0.6, 0.5] }, dress: { theme: 'cottage', density: 0.3, bounds: [-8, -6, 8, 6], maxHeight: 1.2, skip: ['toys', 'cushions'], keepOut: [[0, 0.5, 4], [0, 4.5, 2]] } },
  emitters: [{ fx: 'fire', pos: [0, 0.2, -5.4], scale: 1.1 }, { fx: 'dust_motes', pos: [0, 2.5, 0], size: [12, 4, 10] }],
  assets: ['assets/crown/ogrechair.glb', 'assets/crown/ogrebed.glb'],
  cams: [[1, 2.8, 5.3, -1, 1.5, -5], [-3, 2.6, -2.5, 1, 1.6, 6], [3, 2.4, 0.5, 13, 1, 0], [4, 2.8, 2, -7, 1.2, -1]],
  variants: {
    dream: { look: 'candlelit', ambience: 'dream', replaceColliders: true, colliders: cols, env: { interior: true, sun: { dir: [-0.5, 0.7, 0.4], intensity: 0.7, color: '#b0a0d0' }, exposure: 1.3, ambient: { intensity: 0.9, color: '#8a8098' }, fog: { density: 0.02, color: '#1e1820' }, dream: 0.25, saturation: 0.85, dress: { theme: 'cottage', density: 0.3, bounds: [-8, -6, 14.5, 6], clutter: false } },
      props: { curtain: { kind: 'c-none', pos: [8.1, 0, 0], yaw: W, size: [4.4, 3.6, 0.2], state: 0 } }, emitters: [{ fx: 'dust_motes', pos: [0, 2.5, 0], size: [12, 4, 10] }] },
    night: { look: 'candlelit', ambience: 'room', env: { sun: { intensity: 0.6 } }, emitters: [{ fx: 'fire', pos: [0, 0.2, -5.4], scale: 1.1 }] },
  },
};
