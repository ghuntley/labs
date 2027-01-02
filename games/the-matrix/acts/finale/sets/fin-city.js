import gen from './gen/city.js';
import { layout } from './gen.js';
import { cityPlan, collidersOf, course, PITCH, N, SUN, SUN_ROOF } from '../lib/city-plan.js';

// Downtown. The hero intersection is at the origin; streets run every 90 m along X and Z.
const { anchors, colliders } = layout(gen);
const E = PITCH * N, plan = cityPlan();
const SKY = { type: 'clear', zenith: '#7c98a8', horizon: '#d8d4c4', ground: '#4a443c', gain: 1.15, clouds: 0.45, cloudDark: 0.7, sunGlow: 0.6, sunDisc: 8 };
export default {
  id: 'fin-city', look: 'matrix-day', ambience: 'city_day', floor: 0, floorMat: 'concrete', bounds: [-E, -5, -E, E, 700, E], killY: -20,
  colliders: [...colliders, ...plan.filter(p => !p.deco && Math.abs(p.b[0] + p.b[3]) / 2 < 600 && Math.abs(p.b[2] + p.b[5]) / 2 < 600).flatMap(collidersOf)],
  anchors, props: {},
  course: course(plan),
  // Broken cloud over a hard sun, as in the film's last shot. Bounce light is off: the city is kilometres
  // wide and carries its own baked shade.
  env: { interior: false, hdri: 'clear', finish: { imperfect: 0.9, weather: 0.8, wear: 0.9 }, far: 4500, gi: false, shadowRange: 80, sky: SKY, reverb: 'outdoor',
    sun: { dir: SUN, color: '#fff0dc', intensity: 5, soft: 1 },
    ambient: { sky: '#c0c8c4', ground: '#7a7468', intensity: 3 },
    fog: { color: '#c0c0b0', density: 0.0008, falloff: 0.0025, start: 80, sun: 0.15, max: 0.9 },
    key: 0.14, ev: [-1, 0.3], exposure: -0.3, envI: 0.8, grade: { strength: 0.5, sat: 0.85, contrast: 1.1, warm: 0.1, teal: 0.4 } },
  // Harder, warmer light once Neo is above the rooftops. The towers out here shade only through the baked
  // map, which contact shadows cannot see, so those are eased.
  aloft: { contact: 0.5, grounding: 1, sun: { dir: SUN, color: '#fff0dc', intensity: 6, soft: 1 }, ambient: { sky: '#c0c8cc', ground: '#7a7064', intensity: 3 }, envI: 0.8,
    fog: { color: '#c0b8a8', density: 0.0006, falloff: 0.002, start: 200, sun: 0.15, max: 0.9 }, ev: [0, 0], exposure: -0.35,
    grade: { strength: 0.3, sat: 0.85, contrast: 1.14, warm: 0.2, teal: 0.25, balance: [1.05, 1, 0.95] } },
  variants: { roof: { look: 'rooftop', ambience: 'wind_high', anchors: { start: anchors.roof }, env: { sky: 'haze', hdri: 'haze', sun: { dir: SUN_ROOF, color: '#fff8e6', intensity: 4.5, soft: 1.2 }, ambient: { sky: '#bfe0dc', ground: '#6a706a', intensity: 0.9 }, fog: { color: '#cfe6dc', density: 0.0012, falloff: 0.004, start: 0, sun: 0.5, max: 1 }, key: 0.26, ev: [-1, 1.2], exposure: 0, envI: 1, grade: { strength: 0.7, sat: 0.95, contrast: 1.12, warm: -0.1 } } } },
  assets: ['assets/finale/city.glb'],
  view: () => import('./fin-city.view.js'),
};
