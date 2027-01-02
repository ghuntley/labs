// Inside the sedan. The car stays at the origin facing +Z and the city scrolls past.
// `drive` prop state is the distance travelled in metres.
import { plan, S } from './plan.js';

const P = plan();
P.item('cabin', 0, 0, [2.0, 1.45, 5.4], 0, { solid: false });

// Landmarks on Neo's side (-X). `at` is the travelled distance at which each is abeam;
// the view builds the city in 60 m chunks with the landmark in the middle.
export const LANDMARKS = [
  { id: 'noodles', at: 90, label: 'Noodle shop', h: 3.4, x: -11.3 },
  { id: 'club', at: 150, label: 'Club alley', line: 'mem_club.1', h: 2.8, x: -14 },
  { id: 'office', at: 210, label: 'Office tower', line: 'mem_office.1', h: 9, x: -11.1 },
];
export const landmarkPos = (L, d) => [L.x, L.h, L.at - d];

// Daylight through the side windows. Faces are lit per shot (view/set.js).
P.light([-1.8, 1.7, -0.5], '#cfe8e0', 3, 4, { radius: 0.6, volumetric: 0, specular: 0.1, only: 'world' });
P.light([1.8, 1.7, -0.5], '#cfe8e0', 2, 4, { radius: 0.6, volumetric: 0, specular: 0.1, only: 'world' });

export default P.done({
  id: 'btr-drive', look: 'matrix-day', ambience: 'car', floorMat: 'concrete',
  bounds: [-60, -2, -200, 60, 120, 400],
  env: { finish: { weather: 0.6 }, sky: 'overcast', sun: { dir: [-0.6, 0.7, 0.3], color: '#eef5ee', intensity: 2.2 }, ambient: { intensity: 0.4 }, fog: { density: 0.002 }, reverb: 'small', gi: false, probes: [{ pos: [0, 1.1, -0.3], box: [-1, 0, -1.6, 1, 1.5, 1.2] }], fill: { key: 0.08, rim: 0.35 }, charLimit: 1.3, motionBlur: 0.8, dof: 3, key: 0.1, ev: [-1.5, 1], vignette: 0.45, grade: { teal: 1.2, sat: 0.85, strength: 0.85, contrast: 1.22 } },
  anchors: {
    start: [-0.42, 0.02, -0.75, S],
    seat_neo: [-0.42, 0.02, -0.75, S], seat_trinity: [0.42, 0.02, -0.75, S],
    seat_driver: [0.42, 0.02, 0.25, S], seat_front: [-0.42, 0.02, 0.25, S],
  },
  props: { drive: { kind: 'marker', pos: [0, 0, 0], hidden3d: true, state: 0 } },
  landmarks: LANDMARKS,
});
