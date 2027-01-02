// Lift car and hoistway. The car floor is y = 0; the ride climbs to y = 138.
import { SHAFT_ENV } from '../looks.js';
import { SHARED } from '../clutter.js';
import { SHAFT as H, N, S, E, W } from '../layout.js';

const C = H.car, m = (min, max, o = {}) => ({ min, max, mat: 'metal', ...o });
const colliders = [
  m([-H.x - 0.3, H.y0, H.z0], [-H.x, H.y1, H.z1], { mat: 'concrete' }),
  m([H.x, H.y0, H.z0], [H.x + 0.3, H.y1, H.z1], { mat: 'concrete' }),
  m([-H.x, H.y0, H.z0 - 0.3], [H.x, H.y1, H.z0], { mat: 'concrete' }),
  m([-H.x, H.y0, H.z1], [H.x, H.y1, H.z1 + 0.3], { mat: 'concrete' }),
  // car shell
  m([-C.x - 0.1, 0, C.z0 - 0.1], [-C.x, C.h, C.z1], { id: 'car' }),
  m([C.x, 0, C.z0 - 0.1], [C.x + 0.1, C.h, C.z1], { id: 'car' }),
  m([-C.x, 0, C.z0 - 0.1], [C.x, C.h, C.z0], { id: 'car' }),
  m([-C.x, 0, C.z1], [C.x, C.h, C.z1 + 0.1], { id: 'car' }),
  m([-C.x - 0.1, C.h, C.z0 - 0.1], [C.x + 0.1, C.roof, C.z1 + 0.1], { id: 'car', tag: 'roof' }),
  m([-C.x - 0.1, -0.3, C.z0 - 0.1], [C.x + 0.1, 0, C.z1 + 0.1], { id: 'car' }),
  // keep walkers on the car roof
  m([-H.x, C.roof, H.z0], [H.x, C.roof + 3, C.z0 - 0.1], { clip: true, id: 'car' }),
];

export default {
  id: 'gov-shaft', look: 'lobby', assets: ['assets/rescue/shaft.glb'], view: () => import('../view/gov-shaft.view.js'), ambience: 'hum', floor: null, floorMat: 'metal',
  bounds: [-4, H.y0, -4, 4, H.y1, 4], killY: H.y0 + 2,
  colliders,
  anchors: {
    start: [0.55, 0, 0.3, -2.07], start2: [-0.55, 0, -0.3, E],
    panel: [0.7, 0, 0.8, 0.6],
    kneel: [-0.5, 0, -0.1, N],
    hatch: [H.hatch[0], 0, H.hatch[1], N],
    roof: [0.6, C.roof, 0.6, -2.43], roof2: [-0.6, C.roof, 0.6, 2.43],
    clip: [0.32, C.roof, H.cable[1] + 0.15, W], clip2: [-0.32, C.roof, H.cable[1] + 0.15, E],
    top: [0.3, H.exitY, 0, W], top2: [-0.3, H.exitY, 0, E],
  },
  props: {
    car: { kind: 'car', pos: [0, 0, 0], size: [2.7, 3, 2.6], mat: 'metal' },
    hatch: { kind: 'hatch', pos: [H.hatch[0], C.h, H.hatch[1]], size: [H.hatch[2], 0.05, H.hatch[2]], mat: 'metal' },
    stop: { kind: 'marker', pos: [0.95, 1.3, C.z1 - 0.03], hidden3d: true },
    charge: { kind: 'charge', pos: [-0.5, 0, -0.7], yaw: S, size: [0.6, 0.2, 0.42], mat: 'metal', visible: false },
    cable: { kind: 'cable', pos: [H.cable[0], C.roof, H.cable[1]], size: [0.1, 150, 0.1], mat: 'metal' },
    clamp: { kind: 'clamp', pos: [H.cable[0], C.roof + 1.5, H.cable[1]], size: [0.15, 0.25, 0.15], mat: 'metal', visible: false },
    weight: { kind: 'weight', pos: [H.weight[0], 120, H.weight[1]], size: [1.6, 3.5, 0.35], mat: 'metal' },
    debris: { kind: 'marker', pos: [0, 0, 0], hidden3d: true },
    fire: { kind: 'marker', pos: [0, H.y0, 0], hidden3d: true },
    landing: { kind: 'marker', pos: [0, H.landingY, H.z1], hidden3d: true, visible: false },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 6, 0], size: [3, 8, 3] }],
  env: { ...SHAFT_ENV, dress: SHARED['gov-shaft'] },
};
