import gen from './gen/city.js';
import { layout } from './gen.js';
import { cityPlan, course, PITCH, N } from '../lib/city-plan.js';

// Downtown. The hero intersection is at the origin; streets run every 90 m along X and Z.
const { anchors, colliders } = layout(gen);
const E = PITCH * N, plan = cityPlan();
export default {
  id: 'fin-city', look: 'matrix-day', ambience: 'city_day', floor: 0, floorMat: 'concrete', bounds: [-E, -5, -E, E, 700, E], killY: -20,
  colliders: [...colliders, ...plan.filter(p => !p.deco && Math.max(Math.abs(p.b[0]), Math.abs(p.b[2])) < 560).map(({ b }) => ({ min: [b[0], b[1], b[2]], max: [b[3], b[4], b[5]], mat: 'concrete' }))],
  anchors, props: {},
  course: course(plan),
  env: { interior: false, far: 4000, gi: false, shadowRange: 220, sky: 'haze', reverb: 'outdoor',
    sun: { dir: [0.7, 0.55, 0.45], color: '#ffe8c8', intensity: 5, soft: 1 },
    ambient: { sky: '#b8c0c4', ground: '#4a443c', intensity: 0.55 },
    fog: { color: '#a8a498', density: 0.0005, falloff: 0.003, sun: 0.15, max: 0.85 },
    key: 0.14, ev: [-1.5, 1], grade: { strength: 0.4, sat: 0.9, contrast: 1.2, warm: 0.15, teal: 0.3 } },
  variants: { roof: { look: 'rooftop', ambience: 'wind_high', anchors: { start: anchors.roof }, env: { sky: 'haze', sun: { dir: [0.5, 0.62, -0.6], color: '#fff8e6', intensity: 4.5, soft: 1.2 }, ambient: { sky: '#bfe0dc', ground: '#6a706a', intensity: 0.9 }, fog: { color: '#cfe6dc', density: 0.0012, falloff: 0.004, sun: 0.5 }, grade: { strength: 0.7, sat: 0.95, contrast: 1.12, warm: -0.1 } } } },
  assets: ['assets/finale/city.glb'],
  view: () => import('./fin-city.view.js'),
};
