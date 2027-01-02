// The harbour below Far Far Away. Quay along X at z < 0, a stone pier runs out to sea (+Z) at x = 0.
// Variants: (day, ship launch), dusk (the farewell), away (dusk, ship standing off the pier).
import { block, pillar, fence, N, S, E, W } from '../../../core/kit.js';

export const SEA = -2.2;
export const SHIP_DOCKED = [9.5, 0.8, 20, 0];
export const SHIP_AWAY = [4, 0.8, 62, 0];
export const LIGHT = [-24, 0, 14];

const ground = [
  { min: [-34, -8, -22], max: [34, 0, 2], mat: 'stone' },
  { min: [-4, -8, 2], max: [4, 0, 34], mat: 'stone' },
  { min: [-7, -8, 28], max: [7, 0, 36], mat: 'stone' },
  // mole out to the lighthouse
  { min: [-27, -8, 2], max: [-21, 0, 10], mat: 'stone' },
  { min: [-30, -8, 9], max: [-18, 0, 20], mat: 'stone' },
  pillar(LIGHT[0], LIGHT[2], 4, 14),
  ...fence(-33, -19, 33, 37, 20, -8),
  block(-14, -15, 3, 1.2, 2, { mat: 'wood', cam: false }), block(16, -14, 4, 1.5, 2.5, { mat: 'wood', cam: false }), block(26, -6, 2.5, 1.2, 2.5, { mat: 'wood', cam: false }),
  block(-8, -16, 2, 1, 2, { mat: 'wood', cam: false }),
];
const ship = (p, o = {}) => ({ kind: 'c-galleon', pos: p.slice(0, 3), yaw: p[3], size: [8, 20, 26], ...o });

export default {
  id: 'c-docks', look: 'day', ambience: 'harbour', floor: null, killY: -6, water: SEA, bounds: [-40, -20, -30, 40, 60, 120],
  colliders: ground,
  marks: {
    start: [0, 0, -12, S], center: [0, 0, -6, S], stairs: [0, 0, -17, S], quay: [0, 0, 0, S], pier: [0, 0, 14, S], end: [0, 0, 33.5, S],
    launch: [0, 0, 34.6, S], admiral: [-2.4, 0, 33.5, 0.5], fiona: [2, 0, 33.6, -0.4], donkey: [3.8, 0, 31.5, -0.5], puss: [-3.6, 0, 31.8, 0.6],
    cats: [-19.5, 0, 12, E], mole: [-24, 0, 4, S], dragon: [21, 0, -10, -1.9], family: [12, 0, -5, 1.1], friends: [-10, 0, -6, 1.2], queen: [-6, 0, -10, 0.8],
    couple: [1, 0, 6, S], gangway: [3.2, 0, 18, E], west: [-28, 0, -8, E], east: [28, 0, -12, W], secret: [-28.5, 0, 18.5, 0],
  },
  props: { ship: ship([0, 1.2, 50.5, 0]) },
  emitters: [{ fx: 'birds', pos: [0, 18, 30], size: [40, 8, 30] }],
  env: { sun: { dir: [0.5, 0.7, -0.4] }, wind: [1, 0, 0.3], dress: { theme: 'docks', density: 0.12, maxHeight: 1.4, skip: ['cannonballs', 'oars'], keepOut: [[-7, 2, 7, 36], [-8, -14, 8, 2]] } },
  assets: ['assets/crown/galleon.glb', 'assets/crown/lighthouse.glb'],
  cams: [[10, 6, -14, 0, 4, 40], [30, 14, 60, -5, 0, 5], [-2, 3, 26, 0, 5, 40]],
  variants: {
    dusk: { look: 'sea-dusk', env: { sun: { dir: [-0.7, 0.28, 0.6], color: '#ffa060' } }, props: { ship: ship(SHIP_DOCKED, { data: { furl: true } }) } },
    away: { look: 'sea-dusk', env: { sun: { dir: [-0.7, 0.28, 0.6], color: '#ffa060' } }, props: { ship: ship(SHIP_AWAY) },
      // standing spots on the quarterdeck
      colliders: [{ min: [SHIP_AWAY[0] - 3, 0, SHIP_AWAY[2] - 12.8], max: [SHIP_AWAY[0] + 3, SHIP_AWAY[1] + 1.6, SHIP_AWAY[2] - 7.2], mat: 'wood' }],
      marks: { deck: [SHIP_AWAY[0], SHIP_AWAY[1] + 1.6, SHIP_AWAY[2] - 11.8, N], deckL: [SHIP_AWAY[0] + 1.6, SHIP_AWAY[1] + 1.6, SHIP_AWAY[2] - 11.6, N], deckR: [SHIP_AWAY[0] - 1.5, SHIP_AWAY[1] + 1.6, SHIP_AWAY[2] - 11.8, N] } },
  },
};
