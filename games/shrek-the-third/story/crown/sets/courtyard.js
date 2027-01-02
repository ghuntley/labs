// The castle yard, where Charming's villains are building an open-air theatre.
// The sewer grate is in the south-west corner. The sneak route runs east past the work site
// to the corner at (22, 14); a garden walk then leads north to the palace door.
import { block, pillar, fence, N, S, E, W } from '../../../core/kit.js';

// Cover on the work site: [x, z, sx, sy, sz, kind]
export const COVER = [
  [-20, 14, 3, 2.2, 2.4, 'crates'], [-13, 20, 5, 3, 0.6, 'flat'], [-10, 11, 3.4, 1.6, 2, 'lumber'], [-3, 18, 5, 3, 0.6, 'flat'],
  [2, 10, 3, 2.2, 2.4, 'crates'], [8, 19, 3.4, 1.6, 2, 'lumber'], [12, 11, 5, 3, 0.6, 'flat'], [17, 20, 3, 2.2, 2.4, 'crates'],
  [-16, 2, 3.4, 1.6, 2, 'lumber'], [6, 0, 3, 2.2, 2.4, 'crates'],
];
// Hedges along the garden walk.
export const HEDGES = [[27, 6, 1.2, 8], [27, -8, 1.2, 8], [27, -22, 1.2, 8], [35, 0, 1.2, 6], [35, -15, 1.2, 6], [31.5, -4, 2, 1.2], [31, -18, 2, 1.2]];
export const HIDE = [[-20, 16.5, 2.2], [-13, 21.6, 2.4], [-3, 19.6, 2.4], [2, 12.5, 2.2], [12, 12.6, 2.4], [17, 22.4, 2.2]];
export const ROUTE = [[24, 0, 13], [30, 0, 9], [29, 0, -2], [29, 0, -7], [33.5, 0, -12], [33.5, 0, -20], [31, 0, -28], [31, 0, -36]];

export default {
  id: 'c-courtyard', look: 'golden', ambience: 'construction', floor: 0, floorMat: 'stone', bounds: [-40, -5, -50, 45, 40, 35],
  colliders: [...fence(-30, -40, 38, 26),
    ...COVER.map(([x, z, sx, sy, sz]) => block(x, z, sx, sy, sz, { mat: 'wood' })),
    ...HEDGES.map(([x, z, sx, sz]) => block(x, z, sx, 1.3, sz, { cam: false })),
    block(-6, -18, 30, 2, 12, { mat: 'wood' }), // stage
    pillar(-12, -20, 4.4, 20), block(-17.5, -20, 3.4, 12, 4.4, { cam: false }),
    block(-6, -32, 40, 8, 8), // bleachers
    block(24, -14, 2, 14, 44), // wall between yard and garden
    block(24, 24.5, 2, 14, 5),
    block(-22, -9, 7, 4, 1, { yaw: 0.5 }), block(18, -4, 2.2, 2, 3.2, { yaw: 0.6, cam: false }),
    pillar(36, -30, 1.5, 1, { cam: false }), pillar(27, -30, 1.5, 1, { cam: false })],
  marks: { start: [-25, 0, 21, E], center: [0, 0, 6, N], grate: [-27, 0, 22.5, N], peek: [-22.5, 0, 17, 2.6], corner: [22, 0, 16, E], garden: [31, 0, 10, N], door: [31, 0, -37, N] },
  env: { sun: { dir: [0.45, 0.62, 0.35], color: '#ffd0a0', intensity: 3, shadowRange: 45 }, sky: { zenith: '#3a70c8', horizon: '#d8d8e0', clouds: 0.3 }, fog: { density: 0.003 }, exposure: 1.1, reverb: 0.2, dress: [{ theme: 'backstage', density: 0.3, bounds: [-30, -12, 23, 26], clutter: false, decals: ['paint', 'dirt', 'scuff'], wallDecals: false, keepOut: HIDE }, { theme: 'garden', density: 0.3, bounds: [25, -40, 38, 26], maxHeight: 1, skip: ['gnome', 'bucket'], keepOut: [{ path: ROUTE.map(p => [p[0], p[2]]), width: 4 }] }] },
  emitters: [{ fx: 'dust_motes', pos: [0, 3, 5], size: [40, 5, 30] }],
  assets: ['assets/crown/showtower.glb', 'assets/crown/propdragon.glb', 'assets/crown/castle.glb'],
  cams: [[-22, 3, 22, -6, 6, -18], [10, 4, 24, -10, 5, -15], [31, 3, 14, 31, 3, -36], [-20, 2, 18, -27, 1.5, 25]],
};
