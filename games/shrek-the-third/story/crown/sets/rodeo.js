// SHARED SET (owner: crown; also used by quest). Rodeo Drive in Far Far Away.
// Keep these mark and variant names and this rough layout: the street runs along Z, about 14 m wide,
// from the town entrance at z = -60 up toward the castle at z = +60 and beyond.
import { fence, N, S, E, W } from '../../../core/kit.js';
export default {
  id: 'rodeo', look: 'day', ambience: 'town', floor: 0, floorMat: 'stone', bounds: [-30, -5, -80, 30, 80, 90],
  colliders: [...fence(-9, -70, 9, 70)],
  marks: { start: [0, 0, -55, S], entrance: [0, 0, -62, S], sign: [6, 0, -60, N], center: [0, 0, 0, S], plaza: [0, 0, 20, S], uptown: [0, 0, 50, S], castle: [0, 0, 65, S],
    shopL1: [7, 0, -30, W], shopL2: [7, 0, -10, W], shopL3: [7, 0, 10, W], shopR1: [-7, 0, -30, E], shopR2: [-7, 0, -10, E], shopR3: [-7, 0, 10, E],
    cafe: [-6, 0, 30, E], mailbox: [6, 0, -20, W], puppets: [6.5, 0, -40, W], poster: [8, 0, -36, W], alley: [-8, 0, -40, E], bakery: [-7, 0, 40, E], a: [3, 0, 8, N], b: [-3, 0, 8, N], c: [3, 0, -8, S], d: [-3, 0, -8, S] },
  props: {},
  variants: { mourning: { look: 'overcast', ambience: 'wind' }, attack: { look: 'day', ambience: 'town_chaos' }, occupied: { look: 'occupied', ambience: 'town_chaos' }, night: { look: 'night', ambience: 'night' } },
};
