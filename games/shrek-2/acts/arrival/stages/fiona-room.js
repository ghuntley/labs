// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

// Fiona's bedroom, x -6..6, z -5..5, ceiling 5. Door in the west wall at z=2. Balcony doors in the north wall at x=0 open onto a balcony (z -8..-5).
// Canopy bed east (mattress top 0.7, canopy underside 3.3, headboard at x=5.8), fireplace and mantel on the south wall (top 1.4),
// wardrobe north-west, vanity south-east (top 0.9). A toy chest under the diary at (2,-4.6), top 0.8.
// A corridor runs west outside the door (x -18..-6.3, z 0.5..3.5).
// Door props: state 0 closed, 1 open. Neither has collision. A closed door swings aside on its own while someone walks through it;
// set prop.data.manual = true to stop that.

export default { id: 'fiona-room',
  assets: ['assets/arrival/fiona-room.glb'], view: () => import('./fiona-room.view.js'),
  lighting: 'palace', ambience: 'palace', floor: 0, surface: 'carpet', bounds: [-19, -2, -10, 8, 7, 7],
  surfaceAt: (x, z) => (z < -5.2 || x < -6.2 ? 'stone' : Math.abs(x) < 2.6 && Math.abs(z) < 2.4 ? 'carpet' : 'tile'),
  solids: [...walls(-6, -5, 6, 5, 5, { doors: [{ side: 'w', at: 2, w: 1.8 }, { side: 'n', at: 0, w: 2.6, h: 3.4 }] }), ...walls(-3, -8, 3, -5.3, 1.1, { skip: ['s'], ceiling: false }),
    ...walls(-18, 0.5, -6.3, 3.5, 4, { skip: ['e'] }),
    block(4.3, -1.5, 3, 0.7, 2.6, { surface: 'fabric', cam: false }), block(-1, 4.6, 3, 1.4, 0.8), block(-4.5, -4.5, 2.4, 3, 0.9, { surface: 'wood' }), block(4, 4.5, 1.8, 0.9, 0.8, { surface: 'wood', cam: false }),
    block(2, -4.72, 1.1, 0.8, 0.5, { surface: 'wood', cam: false, tag: 'chest' }),
    box(-6, 0, -1.6, -5.5, 2.4, 0.4, { surface: 'wood', tag: 'bookcase' }),
    block(-4.6, 4.6, 1.4, 1.2, 0.7, { surface: 'wood', cam: false, tag: 'dollhouse' })],
  marks: { start: [-5, 0, 2, E], door: [-5.2, 0, 2, E], center: [0, 0, 0, N], balcony: [0, 0, -6.8, N], balcony_in: [0, 0, -4, S], window: [0, 0, -4.4, N], bed: [2.4, 0, -1.5, E], bed_l: [4.3, 0.7, -2.1, W], bed_r: [4.3, 0.7, -0.9, W],
    mantel: [-1, 0, 3.6, S], wardrobe: [-4.5, 0, -3.5, N], vanity: [4, 0, 3.6, S], chest: [2, 0, -4, N], a: [-1.5, 0, 0.5, E], b: [1, 0, 0.5, W], hover: [0, 1, -2, S],
    corridor: [-8, 0, 2, E], corridor_far: [-16, 0, 2, E], bookcase: [-4.8, 0, -0.6, W], dollhouse: [-4.6, 0, 3.6, S], rail: [0, 0, -7.4, N], sky: [0, 3, -13, S] },
  props: { door: { kind: 'door', pos: [-6.1, 0, 2], yaw: E, size: [1.8, 2.8, 0.1] }, balcony_doors: { kind: 'door', pos: [0, 0, -5.1], size: [2.6, 3.4, 0.1], state: 1 }, diary: { kind: 'book', pos: [2, 0.8, -4.6], size: [0.3, 0.06, 0.22] } },
  emitters: [{ fx: 'fire', pos: [-1, 0.3, 4.65], size: 0.7 }],
  env: { interior: true, reverb: 'room', sun: { dir: [0.35, 0.6, -0.7] }, fog: { density: 0.002, max: 0.35 }, age: 0.6 },
  variants: { day: {}, evening: { lighting: 'palace_night', ambience: 'palace_night', env: { hdri: 'room', outside: 'moonlit', sun: { dir: [0.5, 0.8, 0.3], color: '#ffd0b0', intensity: 1.5, shadow: 0.7 }, ambient: { color: '#a8a0b0', intensity: 0.34, ground: '#5a4038' }, rim: { color: '#ffc090', intensity: 0.7 }, fill: { color: '#ffd8c0', intensity: 0.28 }, fog: { color: '#2a2434', density: 0.003, max: 0.4 }, vol: 0.3, grade: { target: 52, chroma: 0.55, shade: [1.02, 0.98, 1.02], high: [1.05, 1.0, 0.96], vignette: 0.4 }, sky: { moon: 1, moonDir: [-0.27, 0.25, -0.93], moonSize: 6 } } },
    night: { lighting: 'bedroom_night', ambience: 'palace_night', env: { sky: { moonDir: [-0.27, 0.25, -0.93], moonSize: 6 }, fog: { density: 0.004, max: 0.4 } } },
    morning: { lighting: 'palace', emitters: [], env: { outside: 'morning', sun: { dir: [0.45, 0.45, -0.75], color: '#ffe0b8', intensity: 2.8 } } } } };
