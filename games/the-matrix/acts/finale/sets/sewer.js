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
  // Sized for a 150 m cavern: thin haze, a shadowless key from above, no bounce grid.
  // Haze takes no light from the sun, which would otherwise bring its shadow maps back.
  env: { interior: true, finish: { imperfect: 1.2, weather: 1.4, wear: 1.3 }, sky: 'black', gi: false, autoLight: false, reverb: 'cave',
    sun: { dir: [0.35, 0.9, 0.3], color: '#8cc8e0', intensity: 1.6, shadow: false },
    ambient: { sky: '#5a90a8', ground: '#1a2228', intensity: 0.7 },
    fog: { color: '#0c2228', density: 0.0055, falloff: 0 }, vol: { density: 0.004, dist: 160, lights: 0.4, sun: 0 },
    key: 0.08, ev: [-1, 1.2], grade: { balance: [0.86, 1.04, 1.1] } },
  variants: {
    landed: { anchors: { ship: [0, -12, 0, S] }, props: { ship: ship(-12, { power: 0.15, hover: 0 }) } },
    attack: { look: 'real-world', env: { fog: { color: '#0a2a2e', density: 0.006, falloff: 0 }, sun: { dir: [0.35, 0.9, 0.3], color: '#70c8d0', intensity: 1.4, shadow: false }, ambient: { sky: '#4a98a0', ground: '#1a2228', intensity: 0.7 } } },
  },
  assets: ['assets/finale/sewer.glb', 'assets/finale/neb.glb', 'assets/finale/sentinel.glb'],
  view: () => import('./sewer.view.js'),
};
