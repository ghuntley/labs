// SHARED SET. Other acts rely on these anchor, prop and variant names and on this layout.
// Every placeholder anchor, prop and variant keeps its name and position. See ../README.md.
import { N, S, E, W } from '../../../core/kit.js';

// Infinite white. No fixed colliders. Variant 'guns' keeps a clear aisle along Z (|x| < 1.6) and the
// 'racks' prop is non-solid; hide it with g.prop('racks').show(false).
export default {
  id: 'construct', look: 'construct', ambience: 'void', floor: 0, floorMat: 'tile', bounds: [-60, -5, -60, 60, 40, 60],
  colliders: [], env: { sky: 'white', infinite: true, finish: { imperfect: 0.4, weather: 0, wear: 0.2, damp: 0, dust: 0 } },
  anchors: { start: [0, 0, -4, S], center: [0, 0, 0, S], neo: [-1.2, 0, 0, E], morpheus: [1.2, 0, 0, W], trinity: [1.2, 0, 0, W], a: [-3, 0, 6, N], b: [3, 0, 6, N], c: [0, 0, 9, N], d: [0, 0, -9, S],
    far: [0, 0, 16, N] },
  props: {},
  variants: {
    chairs: { anchors: { chair_a: [-1.1, 0, 0, 0.5], chair_b: [1.1, 0, 0, -0.5], tv: [0, 0, 3, N], tv_front: [0, 0, 2, S] },
      props: { chair_a: { kind: 'armchair', pos: [-1.1, 0, 0], yaw: 0.5, size: [1, 1.1, 1] }, chair_b: { kind: 'armchair', pos: [1.1, 0, 0], yaw: -0.5, size: [1, 1.1, 1] }, tv: { kind: 'tv', pos: [0, 0, 3], yaw: N, size: [1.1, 1.3, 0.8], solid: true } } },
    guns: { anchors: { rack_l: [-2.5, 0, 0, W], rack_r: [2.5, 0, 0, E] },
      props: { racks: { kind: 'gunracks', pos: [0, 0, 0], size: [8, 2.4, 40] } } },
  },
  assets: ['assets/training/construct.glb', 'assets/training/tv.webp'], view: () => import('../view/construct.js'),
};
