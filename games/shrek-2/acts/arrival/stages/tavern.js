// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

// The Poison Apple, x -9..9, z -7..7, ceiling 5. Entrance in the south wall at x=0. Bar along the north side (z=-4, top 1.1). Piano west.
// A back room lies east (x 9.3..15, z -4..3) through a door at z=-1, with an open, see-through window on its south wall at (12,1.6,3.15), 1.8 m wide and 1.4 m tall.
// The strip behind the bar (z -4.5..-6.3) is free. A bar stool (seat 0.75) stands at (0,-3.05), a piano bench (0.5) at (-6.6,0).
// Outside: a yard (x -12..20, z 3.3..16) and a lane running south over a stone bridge (z 18..30, x -2.5..2.5) to the road at z=40.
// All walkable ground is flat at y=0. Door props: state 0 closed, 1 open, no collision; they swing aside for anyone walking through.

export const TABLES = [[-4, 2.5, 0.8], [4.5, 3, 0.8], [5, -0.5, 0.7]];

export default { id: 'tavern',
  assets: ['assets/arrival/tavern.glb'], view: () => import('./tavern.view.js'),
  lighting: 'tavern', ambience: 'tavern', floor: 0, surface: 'wood', bounds: [-14, -2, -10, 22, 8, 44],
  surfaceAt: (x, z) => ((Math.abs(x) < 9.2 && Math.abs(z) < 7.2) || (x > 9 && x < 15.2 && z > -4.2 && z < 3.2) ? 'wood' : z > 18 && z < 30 ? 'stone' : 'dirt'),
  solids: [...walls(-9, -7, 9, 7, 5, { surface: 'wood', doors: [{ side: 's', at: 0, w: 2 }, { side: 'e', at: -1, w: 1.6 }] }), ...walls(9.3, -4, 15, 3, 4, { surface: 'wood', skip: ['w'] }),
    block(0, -4, 10, 1.1, 0.9, { surface: 'wood', cam: false }), block(-7.8, 0, 1.4, 1.3, 2.4, { surface: 'wood' }), ...TABLES.map(([x, z, r]) => post(x, z, r, 0.9, { surface: 'wood', cam: false })), block(12.5, -1, 1.6, 0.9, 1, { surface: 'wood', cam: false }),
    // back bar and corner clutter
    box(-5, 0, -7, 5, 2.6, -6.4, { surface: 'wood', tag: 'backbar' }),
    post(-8.2, 6.2, 0.5, 1.2, { surface: 'wood', cam: false, tag: 'keg' }), post(8.2, 6.2, 0.5, 1.2, { surface: 'wood', cam: false, tag: 'keg' }),
    post(7.6, -5.8, 0.9, 1.6, { tag: 'hearth' }), post(-7.8, -5.8, 0.8, 1.2, { surface: 'wood', cam: false, tag: 'keg' }),
    // outside
    box(9.3, 0, -10, 15.3, 5, -4.3, { tag: 'annex' }), box(-14, 0, -10, 22, 6, -9.5, { hidden: true }),
    box(-14.5, 0, -10, -14, 6, 17, { hidden: true }), box(21.5, 0, -10, 22, 6, 17, { hidden: true }),
    box(-14.5, 0, 17, -2.6, 6, 31, { hidden: true }), box(2.6, 0, 17, 22, 6, 31, { hidden: true }),
    box(-14.5, 0, 31, -8, 6, 45, { hidden: true }), box(8, 0, 31, 22, 6, 45, { hidden: true }),
    post(3.2, 8, 0.45, 1.1, { surface: 'wood', cam: false, tag: 'keg' }), post(-6, 12, 0.7, 8, { surface: 'wood', tag: 'tree' }), post(17.5, 11, 0.8, 8, { surface: 'wood', tag: 'tree' })],
  marks: { start: [0, 0, 6, N], door: [0, 0, 6.2, N], outside: [0, 0, 11, N], center: [0, 0, 1, N], bar1: [-2, 0, -3, N], bar2: [0, 0, -3, N], bar3: [2, 0, -3, N], bar4: [4, 0, -3, N], keeper: [0, 0, -5.3, S],
    piano: [-6.6, 0, 0, W], table1: [-4, 0, 3.8, N], table2: [4.5, 0, 4.3, N], table3: [5, 0, 0.7, N], table4: [-5.3, 0, 2.5, E], backdoor: [8.2, 0, -1, E],
    back1: [11, 0, -1, E], back2: [14, 0, -1.8, W], back3: [14, 0, 0, W], back_mid: [12, 0, 1, N], window_out: [12, 0, 4.2, N],
    road: [0, 0, 40, N], bridge: [0, 0, 24, N], porch: [0, 0, 8.4, N], doorman: [1.6, 0, 6, W], bar5: [-4, 0, -3, N], corner: [7.5, 0, 4.5, W], alley: [17, 0, 0, N], yard_w: [-9, 0, 12, E], hearth: [6.8, 0, -4, 2.6] },
  props: { backdoor: { kind: 'door', pos: [9.15, 0, -1], yaw: E, size: [1.6, 2.8, 0.1] }, frontdoor: { kind: 'door', pos: [0, 0, 7.15], size: [2, 2.8, 0.14] } },
  emitters: [{ fx: 'fire', pos: [7.7, 0.4, -5.7], size: 0.8 }, { fx: 'dust_motes', pos: [0, 2.5, 0], size: [14, 3, 10] }, { fx: 'fog', pos: [2, 0.5, 22], size: [30, 2, 24] }],
  // No `interior` override: scenes switch to outdoor lighting when they step outside.
  env: { reverb: 'room' }, variants: { night: { env: { outside: 'moonlit', sun: { color: '#ffc090', intensity: 1.5 }, ambient: { color: '#9898a8', intensity: 0.28 }, grade: { chroma: 0.56 } } }, day: { lighting: 'cottage', env: { outside: 'golden' }, emitters: [{ fx: 'fire', pos: [7.7, 0.4, -5.7], size: 0.6 }, { fx: 'dust_motes', pos: [0, 2.5, 0], size: [14, 3, 10] }, { fx: 'chimney', pos: [-8.6, 15.5, -2] }] } } };
