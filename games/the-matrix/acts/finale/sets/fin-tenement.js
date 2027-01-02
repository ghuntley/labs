import gen from './gen/tenement.js';
import { layout } from './gen.js';
import { tenement as dress } from './dressing.js';

// Tenement. Switchback stairwell at the origin climbs to y = 6.8. The hall runs east along z = 7.6.
// At x = 20 the north (left) door is a box room and the south (right) door leads through a flat to the
// kitchen window and fire escape. The alley below runs north at x = 29..36.
const { anchors, colliders, prop } = layout(gen);
export default {
  id: 'fin-tenement', look: 'matrix-interior', ambience: 'apartment', floor: 0, floorMat: 'concrete', bounds: [-4, -2, -36, 38, 20, 46], killY: -10,
  colliders, anchors, route: gen.route,
  props: { doorL: prop('doorL', { kind: 'door', size: [1.16, 2.28, 0.05] }), doorR: prop('doorR', { kind: 'door', size: [1.16, 2.28, 0.05] }),
    knife: prop('knife', { kind: 'knife', size: [0.03, 0.05, 0.34], visible: false }) },
  emitters: [{ fx: 'dust_motes', pos: [19.7, 8.3, 12], size: [7, 2.5, 5] }, { fx: 'flies', pos: [32.8, 1, 12.5], radius: 2 }],
  env: { interior: true, reverb: 'room', finish: { imperfect: 1.0, weather: 0.9, wear: 1.1 }, dress },
  variants: { outside: { look: 'matrix-day', ambience: 'city_day', anchors: { start: anchors.ledge },
    env: { interior: false, finish: { imperfect: 1.2, weather: 1.4, wear: 1.3 }, reverb: 'outdoor', sun: { dir: [0.25, 0.9, -0.35], intensity: 3 }, ambient: { intensity: 1.0 }, giBox: [28, -1, -34, 37, 20, 44], key: 0.1,
      grade: { contrast: 1.16, sat: 1.12, strength: 0.9, balance: [0.9, 1.02, 1.06] } } } },
  assets: ['assets/finale/tenement.glb'],
  view: () => import('./fin-tenement.view.js'),
};
