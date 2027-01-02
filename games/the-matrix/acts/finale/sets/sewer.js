// SHARED SET. Other acts rely on these anchor, prop and variant names and on this layout.
import { N, S, W } from '../../../core/kit.js';

// Exterior of the Nebuchadnezzar in the old sewers. A vaulted cavern (about 150 x 180 m, clear radius 55 m,
// clear up to y = 45) surrounds the origin. Tunnels of radius 32 m (axis y = 8) run along Z past z = ±400.
// Water lies at y = -20. The `ship` prop is the `neb` model, whose origin is the hull centre.
const ship = (y, data = {}) => ({ kind: 'neb', model: 'neb', pos: [0, y, 0], size: [14, 12, 40], data });
export default {
  id: 'sewer', look: 'real-world', ambience: 'sewer', floor: -20, floorMat: 'water', bounds: [-80, -40, -400, 80, 80, 400], killY: -60,
  colliders: [],
  anchors: { start: [0, 0, -40, S], ship: [0, 0, 0, S], ahead: [0, 5, 120, N], behind: [0, 5, -120, S], above: [0, 25, 10, S], side: [30, 0, 0, W], below: [0, -18, 0, S],
    mouth_n: [0, 8, -90, S], mouth_s: [0, 8, 90, N], deep_n: [0, 8, -300, S], deep_s: [0, 8, 300, N], vault: [0, 50, 0, S] },
  props: { ship: ship(0) },
  env: { sky: 'black', fog: 0.02 },
  variants: {
    landed: { anchors: { ship: [0, -12, 0, S] }, props: { ship: ship(-12, { power: 0.15, hover: 0 }) } },
    attack: { look: 'alarm' },
  },
  assets: ['assets/finale/sewer.glb', 'assets/finale/neb.glb', 'assets/finale/sentinel.glb'],
  view: () => import('./sewer.view.js'),
};
