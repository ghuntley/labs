import gen from './gen/street.js';
import { layout } from './gen.js';
import { street as dress } from './dressing.js';

// Chase route. The avenue runs along X (road z -7..7). A covered passage at x = 10 leads north into the
// market (x 3..17, z -96..-26). A side passage at z = -84 opens east into a dead-end yard (x 25..32).
const { anchors, colliders, prop } = layout(gen), Y = 0.12;
const props = { door: prop('door', { kind: 'door', size: [1.16, 2.28, 0.06] }) };
for (let i = 0; i < 4; i++) props['fruit' + i] = prop('fruit' + i, { kind: 'crate', size: [0.9, 0.8, 0.6], mat: 'wood', solid: true, breakable: true, hp: 10, tag: 'vault' });
export default {
  id: 'fin-street', look: 'matrix-day', ambience: 'city_day', floor: 0, floorMat: 'concrete', bounds: [-75, -2, -105, 65, 40, 15], killY: -10,
  colliders, anchors, props,
  route: { street: [[-44, 0.12, 9.5], [-30, 0.12, 9.5], [-16, 0.12, 8.5], [-13, 0, 0], [-10, 0.12, -9.5], [10, 0.12, -9.5], [10, 0.12, -20], [10, 0.12, -29]],
    detour: [[8, 0, -4], [14, 0, 0], [28, 0, -1], [30, Y, 9.5], [44, Y, 9.5]],
    back: [[46, 0, 4], [36, 0, -1], [30, 0, -4], [16, Y, -9.5], [10, Y, -10], [10, Y, -20], [10, Y, -29]],
    market: [[10, 0.12, -29], [7, 0.12, -38], [7, 0.12, -56], [7, 0.12, -74], [10, 0.12, -80], [15.8, 0.12, -84], [23.5, 0.12, -84], [28.5, 0.12, -86]] },
  emitters: [{ fx: 'steam', pos: [-20, 0, 3], rate: 0.5 }, { fx: 'wind_debris', pos: [28.5, 1, -85], size: [6, 2, 22], kind: 'paper', rate: 0.5 }],
  env: { interior: false, finish: { imperfect: 1.1, weather: 1.2, wear: 1.2 }, dress: dress(colliders), reverb: 'outdoor', fog: { density: 0.0012 }, sun: { dir: [-0.45, 0.85, -0.3], intensity: 3.4, soft: 1.5 }, ambient: { intensity: 1.0 }, bounce: 1.0, key: 0.125,
    grade: { contrast: 1.16, sat: 1.15, strength: 0.9, balance: [0.9, 1.02, 1.06] } },
  assets: ['assets/finale/street.glb'],
  view: () => import('./fin-street.view.js'),
};
