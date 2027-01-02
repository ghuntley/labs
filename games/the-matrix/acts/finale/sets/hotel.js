// SHARED SET. Other acts rely on these anchor, prop and variant names and on this layout.
import { N, S, E, W } from '../../../core/kit.js';
import gen from './gen/hotel.js';
import { hotel as dress, escape } from './dressing.js';

// Heart O' the City Hotel, third floor, mid-renovation.
// Corridor runs along Z (x -1.3..1.3, z -14..8.4) and widens into a lift vestibule (x -2.7..2.7, z 8.4..14).
// Window to the fire escape at z = -14. Lift at z = +14. Ceiling 3.2 m.
// Room 303 lies east of the corridor (x 1.5..9, z -2.5..5.2) with its door at (1.4, 0, 0.5).
// Side passages open west at z 1.7..3.9 and east at z -7.4..-5.4.
// Variant `escape` opens the window: fire escape flights down to the alley at y = -7, which runs north to z = -64.
const inside = { ...gen.anchors };
for (const k of ['esc_mid', 'esc_foot', 'yard', 'alley_mid', 'alley_start', 'alley_far']) delete inside[k];
// The reflection probe stands mid-corridor. At `start` it would sit inside the light from the window.
const day = { look: 'matrix-interior', env: { interior: true, probes: [{ pos: [0, 1.6, 2], box: [-1.3, 0, -14, 9, 3.2, 14] }] } };

export default {
  id: 'hotel', look: 'matrix-noir', ambience: 'hotel', floor: 0, floorMat: 'concrete', bounds: [-9, -2, -18, 11, 6, 17],
  colliders: [...gen.base, ...gen.shut],
  anchors: { start: [0, 0, -12.5, S], window: [0, 0, -13.3, S], lift: [0, 0, 13, N], hall_mid: [0, 0, 6, N], hall_far: [0, 0, 10, N],
    door_out: [0.4, 0, 0.5, E], door_in: [2.4, 0, 0.5, W], ambush: [3.2, 0, 0.6, W], body: [-0.8, 0, 0.5, E],
    desk: [5.5, 0, 3.2, S], room_mid: [4.5, 0, 2, W], cop1: [4.6, 0, 2.6, 1.0], cop2: [3, 0, 0.2, 1.2], cop3: [3.2, 0, 3.8, 1.9], cop4: [6.5, 0, 0.5, -0.6],
    agent1: [0, 0, 9, N], agent2: [-0.7, 0, 10, N], agent3: [0.7, 0, 10.2, N], ...inside },
  props: { door303: { kind: 'door', pos: [1.4, 0, 0.5], yaw: E, size: [1.1, 2.3, 0.08] }, table: { kind: 'table', pos: [5.5, 0, 4.1], size: [1.4, 0.75, 0.7], solid: true },
    chair: { kind: 'chair', pos: [5.5, 0, 3.2], size: [0.5, 0.9, 0.5] }, phone: { kind: 'phone', pos: [5.2, 0.75, 4.1], size: [0.25, 0.12, 0.2] }, laptop: { kind: 'laptop', pos: [5.7, 0.75, 4.1], yaw: N, size: [0.35, 0.25, 0.3] },
    lift_l: { kind: 'lift', pos: [-0.5, 0, 14.12], size: [1, 2.4, 0.06] }, lift_r: { kind: 'lift', pos: [0.5, 0, 14.12], size: [1, 2.4, 0.06] } },
  emitters: [{ fx: 'dust_motes', pos: [0, 1.6, -8], size: [2.4, 2.6, 10] }, { fx: 'dust_motes', pos: [5, 1.6, 1.3], size: [6, 2.6, 6] }],
  // mid-renovation and long neglected
  env: { interior: true, finish: { imperfect: 1.2, weather: 1.3, wear: 1.3 }, dress },
  variants: {
    night: { look: 'matrix-noir' },
    day,
    escape: { look: 'matrix-day', ambience: 'city_day', floor: -7, floorMat: 'concrete', bounds: [-12, -9, -70, 14, 16, 17], killY: -20, replaceColliders: true,
      colliders: [...gen.base, { min: [-8, -0.3, -14.3], max: [9.5, 0, 16.5], mat: 'concrete', tag: 'floor' }],
      anchors: { ...gen.anchors, start: gen.anchors.alley_start },
      // waypoints from the alley up the fire escape and in through the window
      climb: [[0.6, -7, -15], [7.25, -3.5, -15], [7.25, -3.5, -16.25], [0.8, 0, -16.25], [0, 0, -15.2], [0, 0, -13]],
      // a high sun reaches down the narrow alley
      env: { interior: false, finish: { imperfect: 1.2, weather: 1.4, wear: 1.3 }, dress: escape, sun: { dir: [0.15, 0.9, -0.4] }, ambient: { intensity: 1.5, fill: 0.6 }, bounce: 1.2, key: 0.11, ev: [-1, 3.5],
        grade: { contrast: 1.15, sat: 1.08, strength: 0.9, balance: [0.92, 1.02, 1.05] } } },
  },
  assets: ['assets/finale/hotel.glb'],
  view: () => import('./hotel.view.js'),
};
