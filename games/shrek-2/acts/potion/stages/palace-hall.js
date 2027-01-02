// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';

// Grand hall inside the palace, x -12..12, z -16..16, ceiling 12. Front doors south (z=16).
// A staircase (x -3..3) climbs north from z=0 to a gallery at y=5 (z -16..-10).
// Side doors east and west at z=4. Fireplace on the west wall at z=-4 with a library nook around it.
// Extra areas:
//   corridor  a long checkered arcade running east from the east door, x 12..52, z 1.5..6.5, ending at a door (x=52).
//   passage   a short west passage, x -20..-12.
//   salon     a sunlit room east of the gallery at y=5, x 12..20, z -16..-10, opening onto
//   balcony   an outdoor balcony at y=5, x 20..24, z -16..-10.
//   porch     a small landing outside the front doors, z 16..22.

export const HALL = { x: 12, z: 16, h: 12, gallery: 5, galleryZ: -10, stairW: 6, corridorEnd: 52 };
export const COLUMNS = [[-8, 12], [8, 12], [-8, 8.5], [8, 8.5], [8, -1], [8, -6]];

const B = (x0, y0, z0, x1, y1, z1, o = {}) => ({ min: [x0, y0, z0], max: [x1, y1, z1], ...o });
const rail = (x0, z0, x1, z1, y = 5) => B(x0, y, z0, x1, y + 1.05, z1, { cam: false, tag: 'rail' });

const solids = [
  // Main shell. East wall has a ground door at z=4 and a gallery door at z=-13.
  ...walls(-12, -16, 12, 16, 12, { skip: ['e'], doors: [{ side: 's', at: 0, w: 5, h: 6 }, { side: 'w', at: 4, w: 3, h: 4 }] }),
  B(12, 0, -16, 12.3, 12, -14.5, { tag: 'wall' }), B(12, 0, -14.5, 12.3, 5, -11.5, { tag: 'wall' }), B(12, 8.6, -14.5, 12.3, 12, -11.5, { tag: 'wall' }),
  B(12, 0, -11.5, 12.3, 12, 1.5, { tag: 'wall' }), B(12, 5, 1.5, 12.3, 12, 6.5, { tag: 'wall' }), B(12, 0, 6.5, 12.3, 12, 16, { tag: 'wall' }),
  // Gallery and stairs.
  B(-12, 0, -16, 12, 5, -10, { tag: 'gallery' }),
  { ramp: [0, 0, -5, 6, 5, 10], yaw: N, tag: 'stairs' },
  rail(-12, -10.3, -3, -10), rail(3, -10.3, 12, -10),
  B(-3.3, 0, -10, -3, 6, -1.5, { cam: false, tag: 'rail', hidden: true }), B(3, 0, -10, 3.3, 6, -1.5, { cam: false, tag: 'rail', hidden: true }),
  // Salon and balcony.
  B(12, 0, -16.3, 24.3, 5, -9.7, { tag: 'salon' }),
  ...walls(12.3, -16, 20, -10, 5, { y: 5, skip: ['w'], doors: [{ side: 'e', at: -13, w: 3.4, h: 3.8 }] }),
  rail(24, -16, 24.3, -10), rail(20.3, -16.3, 24.3, -16), rail(20.3, -10, 24.3, -9.7),
  // East corridor and west passage.
  ...walls(12.3, 1.5, 52, 6.5, 6.5, { skip: ['w'] }),
  ...walls(-20, 2, -12.3, 6, 4.5, { skip: ['e'] }),
  // Porch.
  B(-6, 0, 22, 6, 3, 22.3, { hidden: true }), B(-6.3, 0, 16.3, -6, 3, 22, { hidden: true }), B(6, 0, 16.3, 6.3, 3, 22, { hidden: true }),
  // Fireside nook.
  B(-12, 0, -6, -10.8, 6, -2, { tag: 'fireplace' }),
  B(-12, 0, -9.6, -11.4, 4, -6.6, { surface: 'wood', tag: 'shelf' }), B(-12, 0, -1.4, -11.4, 4, 1.6, { surface: 'wood', tag: 'shelf' }),
  B(-11, 0, -10, -5, 4, -9.4, { surface: 'wood', tag: 'shelf' }),
  ...COLUMNS.map(([x, z]) => post(x, z, 0.6, 12, { tag: 'column' })),
];

export default {
  id: 'palace-hall', lighting: 'palace', ambience: 'palace', floor: 0, surface: 'stone', bounds: [-21, -2, -18, 54, 16, 24],
  surfaceAt: (x, z) => (x < -5.5 && x > -11 && z > -8 && z < 0 ? 'carpet' : 'stone'),
  solids,
  marks: {
    start: [0, 0, 14, N], doors: [0, 0, 15, N], center: [0, 0, 6, N], stairs: [0, 0, 1, N], gallery: [0, 5, -12, S], gallery_e: [9, 5, -13, W], gallery_w: [-9, 5, -13, E],
    east: [11, 0, 4, W], west: [-11, 0, 4, E],
    fire: [-9.5, 0, -4, W], seat1: [-7.5, 0, -5.5, W], seat2: [-7.5, 0, -2.5, W], window: [10.5, 5, -13, E], a: [-3, 0, 8, E], b: [3, 0, 8, W], c: [6, 0, 0, W],
    // additions
    hearth: [-6, 0, -4, W], shelves: [-8, 0, -8.6, N], stair_top: [0, 5, -10.8, S],
    salon: [16, 5, -13, E], salon_door: [19, 5, -13, E], balcony: [22.5, 5, -13, W], balcony_rail: [23.3, 5, -13, E],
    corridor1: [16, 0, 4, E], corridor2: [32, 0, 4, E], corridor_end: [50.5, 0, 4, E], passage: [-18.5, 0, 4, W],
    porch: [0, 0, 19, S], threshold: [0, 0, 13.5, S],
  },
  props: {
    front_doors: { kind: 'door', pos: [0, 0, 16.15], yaw: N, size: [5, 6, 0.2], state: 0 },
  },
  emitters: [{ fx: 'fire', pos: [-11.3, 0.3, -4], size: 1.2 }],
  env: { interior: true, reverb: 'hall', outside: 'day', bounce: { intensity: 0.45 }, sun: { dir: [0.7, 0.55, 0.3], intensity: 3.4, shadow: 0.92 }, ambient: { intensity: 0.55 }, fog: { color: '#b8c8d8', density: 0.0008, max: 0.7 }, shadowRange: 40 },
  variants: {
    day: {},
    night: { lighting: 'palace_night', ambience: 'palace_night', env: { outside: 'night', fog: { color: '#3a2c30', density: 0.003, max: 0.7 }, sun: { dir: [0.7, 0.55, 0.3], intensity: 1.2, shadow: 0.6 }, ambient: { intensity: 0.4 } } },
    storm: { lighting: 'palace_night', ambience: 'storm', env: { outside: 'storm', sun: { dir: [0.5, 0.6, 0.6], color: '#90a8e0', intensity: 1.3, shadow: 0.6 }, ambient: { color: '#a898a8', intensity: 0.38 }, fog: { color: '#2a3040', density: 0.004, max: 0.8 }, lightning: 0.6 } },
  },
  assets: ['assets/potion/hall.glb', 'assets/potion/nature.glb'],
  view: () => import('../view/hall.js'),
};
