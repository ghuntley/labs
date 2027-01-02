// Inside the sedan. The car stays at the origin facing +Z and the city scrolls past.
// `drive` prop state is the distance travelled in metres.
import { plan, S } from './plan.js';

const P = plan();
P.item('cabin', 0, 0, [2.0, 1.45, 5.4], 0, { solid: false });

// Landmarks on Neo's side (-X). `at` is the travelled distance at which each is abeam;
// the view builds the city in 60 m chunks with the landmark in the middle.
export const LANDMARKS = [
  { id: 'noodles', at: 90, label: 'Noodle shop', h: 3.4, x: -11.3 },
  { id: 'club', at: 150, label: 'Club alley', line: 'mem_club.1', h: 2.6, x: -13 },
  { id: 'office', at: 210, label: 'Office tower', line: 'mem_office.1', h: 9, x: -11.1 },
];
export const landmarkPos = (L, d) => [L.x, L.h, L.at - d];

P.light([-2.2, 1.8, -0.4], '#cfe8e0', 3, 5);
P.light([2.2, 1.8, -0.4], '#cfe8e0', 2, 5);

export default P.done({
  id: 'btr-drive', look: 'matrix-day', ambience: 'car', floorMat: 'concrete',
  bounds: [-60, -2, -200, 60, 120, 400],
  env: { sky: 'overcast', sun: { dir: [0.5, -0.8, -0.3], color: '#eef5ee', intensity: 2.0 }, fog: { color: '#9fb3ad', density: 0.008 }, reverb: 'car' },
  anchors: {
    start: [-0.42, 0.02, -0.75, S],
    seat_neo: [-0.42, 0.02, -0.75, S], seat_trinity: [0.42, 0.02, -0.75, S],
    seat_driver: [0.42, 0.02, 0.25, S], seat_front: [-0.42, 0.02, 0.25, S],
  },
  props: { drive: { kind: 'marker', pos: [0, 0, 0], hidden3d: true, state: 0 } },
  landmarks: LANDMARKS,
});
