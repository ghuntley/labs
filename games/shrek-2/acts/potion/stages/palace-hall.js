// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
// Grand hall inside the palace, x -12..12, z -16..16. Front doors south. A staircase climbs north to a gallery at y=5 (z -16..-10).
// Side doors east and west at z=4. A balcony opens east off the gallery side room; fireplace on the west wall at z=-4.
export default { id: 'palace-hall', lighting: 'palace', ambience: 'palace', floor: 0, surface: 'stone', bounds: [-20, -2, -18, 22, 16, 18],
  solids: [...walls(-12, -16, 12, 16, 12, { doors: [{ side: 's', at: 0, w: 5, h: 6 }, { side: 'e', at: 4, w: 3, h: 4 }, { side: 'w', at: 4, w: 3, h: 4 }] }), { min: [-12, 0, -16], max: [12, 5, -10] }, { ramp: [0, 0, -5, 6, 5, 10], yaw: N }],
  marks: { start: [0, 0, 14, N], doors: [0, 0, 15, N], center: [0, 0, 6, N], stairs: [0, 0, 1, N], gallery: [0, 5, -12, S], gallery_e: [9, 5, -13, W], gallery_w: [-9, 5, -13, E], east: [11, 0, 4, W], west: [-11, 0, 4, E],
    fire: [-9.5, 0, -4, W], seat1: [-7.5, 0, -5.5, W], seat2: [-7.5, 0, -2.5, W], window: [10.5, 5, -13, E], a: [-3, 0, 8, E], b: [3, 0, 8, W], c: [6, 0, 0, W] },
  env: { interior: true }, variants: { day: {}, night: { lighting: 'palace_night', ambience: 'palace_night' }, storm: { lighting: 'palace_night', ambience: 'storm' } } };
