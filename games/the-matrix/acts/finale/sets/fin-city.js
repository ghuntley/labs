import gen from './gen/city.js';
import { layout } from './gen.js';
import { cityPlan, course, PITCH, N } from '../lib/city-plan.js';

// Downtown. The hero intersection is at the origin; streets run every 90 m along X and Z.
const { anchors, colliders } = layout(gen);
const E = PITCH * N, plan = cityPlan();
export default {
  id: 'fin-city', look: 'matrix-day', ambience: 'city_day', floor: 0, floorMat: 'concrete', bounds: [-E, -5, -E, E, 700, E], killY: -20,
  colliders: [...colliders, ...plan.map(({ b }) => ({ min: [b[0], b[1], b[2]], max: [b[3], b[4], b[5]], mat: 'concrete' }))],
  anchors, props: {},
  course: course(plan),
  env: { interior: false, far: 4000 },
  variants: { roof: { look: 'rooftop', ambience: 'wind_high', anchors: { start: anchors.roof } } },
  assets: ['assets/finale/city.glb'],
  view: () => import('./fin-city.view.js'),
};
