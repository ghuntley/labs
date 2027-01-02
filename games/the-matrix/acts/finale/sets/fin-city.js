import gen from './gen/city.js';
import { layout } from './gen.js';
import { cityPlan, PITCH, N } from '../lib/city-plan.js';

// Downtown. The hero intersection is at the origin; streets run every 90 m along X and Z.
const { anchors, colliders } = layout(gen);
const E = PITCH * N;
export default {
  id: 'fin-city', look: 'matrix-day', ambience: 'city_day', floor: 0, floorMat: 'concrete', bounds: [-E, -5, -E, E, 700, E], killY: -20,
  colliders: [...colliders, ...cityPlan().map(({ b }) => ({ min: [b[0], b[1], b[2]], max: [b[3], b[4], b[5]], mat: 'concrete' }))],
  anchors, props: {},
  // flight course: up out of the intersection, along the avenues and over the towers
  course: [[0, 40, 0], [0, 55, 120], [0, 70, 270], [90, 110, 360], [200, 200, 330], [270, 160, 180], [270, 90, 0], [180, 120, -180], [0, 260, -270], [-180, 380, -90]],
  env: { interior: false },
  variants: { roof: { look: 'rooftop', ambience: 'wind_high', anchors: { start: anchors.roof } } },
  assets: ['assets/finale/city.glb'],
  view: () => import('./fin-city.view.js'),
};
