// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

// Inside Shrek's house, x -6..6, z -5..5, ceiling 4. Door in the south wall at x=0 opens onto a short porch (z 5..7).
// Fireplace north (hearth front z=-4.2), armchair, table east (top 0.9), bed west (top 0.6).
// The armchair and couch props have no collision because their marks sit on them (seat height 0.5).
// The floor over x -2.8..1.6, z 1..3.2 in front of the couch is clear (couch armrest top 0.8).
// A mail stool stands at (5.4,3), top 0.6. Shelves run along the east wall at z -4..-2.
export default { id: 'swamp-house',
  assets: ['assets/arrival/swamp-house.glb'], view: () => import('./swamp-house.view.js'),
 
  lighting: 'cottage', ambience: 'cottage', floor: 0, surface: 'wood', bounds: [-7, -2, -6, 7, 6, 7.5],
  solids: [...walls(-6, -5, 6, 5, 4, { surface: 'wood', doors: [{ side: 's', at: 0, w: 2 }] }), block(0, -4.6, 3, 2, 0.8), block(3.5, 0, 1.6, 0.9, 2.4, { surface: 'wood', cam: false }), block(-4.5, -3, 2.4, 0.6, 2.8, { surface: 'wood', cam: false }),
    block(5.5, 3, 0.7, 0.6, 0.7, { surface: 'wood', cam: false, tag: 'stool' }),
    block(5.7, -3, 0.6, 2.4, 2.6, { surface: 'wood', tag: 'shelves' }),
    post(2.6, -4.4, 0.4, 0.7, { cam: false, tag: 'plant' }),
    post(-5.5, 4.3, 0.45, 1.1, { surface: 'wood', cam: false, tag: 'barrel' }),
    box(-3, 0, 7.2, 3, 4, 7.5, { hidden: true }), box(-3.3, 0, 5.3, -3, 4, 7.5, { hidden: true }), box(3, 0, 5.3, 3.3, 4, 7.5, { hidden: true })],
  marks: { start: [0, 0, 4, N], door: [0, 0, 4.2, N], center: [0, 0, 0.5, N], armchair: [-1.8, 0, -2.6, 0.5], fire: [0, 0, -3.4, N], table: [2.2, 0, 0, E], fishbowl: [2.2, 0, 1.6, E], mail: [4.5, 0, 3, W], bed: [-3, 0, -2.5, W], couch: [-3.5, 0, 2, E], mirror: [0.5, 0, 2, W], a: [1.2, 0, 1.5, W], b: [-1.2, 0, 1.5, E],
    plants: [2.6, 0, -3.4, N], shelves: [4.8, 0, -3, E], outside: [0, 0, 6.4, N], barrel: [-4.6, 0, 4, W], bed_top: [-4.5, 0.6, -3, S] },
  props: { armchair: { kind: 'armchair', pos: [-1.8, 0, -2.6], yaw: 0.5, size: [1.2, 1.2, 1] }, fishbowl: { kind: 'fishbowl', pos: [3.2, 0.9, 0.8], size: [0.4, 0.4, 0.4] }, couch: { kind: 'couch', pos: [-3.5, 0, 2], yaw: E, size: [2.6, 1, 1] },
    door: { kind: 'door', pos: [0, 0, 5.1], yaw: N, size: [2, 2.8, 0.12] } },
  emitters: [{ fx: 'fire', pos: [0, 0.3, -4.4], size: 0.8 }, { fx: 'dust_motes', pos: [0, 2, 0], size: [8, 3, 8] }],
  env: { interior: true, reverb: 'cottage', sun: { dir: [0.7, 0.6, 0.3], intensity: 2.0 }, ambient: { intensity: 0.5 } },
  variants: { day: { env: { sun: { dir: [0.7, 0.6, 0.3], color: '#ffdcb8', intensity: 1.9, shadow: 0.7 }, ambient: { color: '#a8a8a8', intensity: 0.4, ground: '#54443a' }, grade: { target: 56, chroma: 0.58, shade: [1.04, 1.0, 0.96], high: [1.06, 1.0, 0.93] } } }, party: { ambience: 'party', env: { cycle: 0.5, rim: { color: '#ff80c0', intensity: 0.9 } } }, night: { lighting: 'tavern', env: { sun: { dir: [0.7, 0.6, 0.3], intensity: 1.0 }, ambient: { intensity: 0.34 } } } } };
