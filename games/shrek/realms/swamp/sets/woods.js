import { set, at, mark, along, grove, patch, corridor, fence, ghostPath, PI, NORTH, SOUTH } from '../kit/build.js';
import gen from '../gen/woods.js';

// Old redwood forest. The bounty clearing lies to the south; a long trail winds north toward the swamp.
const trail = [[0, 40], [6, 22], [-4, 4], [-10, -16], [0, -34], [10, -52], [6, -72], [-6, -90], [-4, -110], [4, -130]];
const L = { trail, table: [0, 52], wagons: [[-13, 50, 1.4], [-12, 60, 1.9], [13, 49, -1.5], [12, 61, -1.8]], cages: [[-7, 66], [-4.5, 67], [7, 66], [9.5, 64.5]], rocks: [[-10, -36], [18, -50], [-13, -90]], log: [-12, 8] };
const terrain = {
  size: [200, 320], center: [0, -40], surface: 'grass', hills: { amp: 2.5, scale: 35, seed: 21 }, rim: { height: 16, width: 40 },
  shapes: [{ flat: [0, 54, 18, 0], edge: 12 }, { path: trail.map(([x, z], i) => [x, i * 0.6, z]), width: 4, edge: 6, surface: 'dirt' }, patch(0, 54, 11, 'dirt', { long: 0.4 }), patch(0, -34, 6, 'dirt')],
};
const avoid = [[0, 54, 20], { path: trail, w: 6 }];
const nature = {
  theme: 'forest', biome: 'forest', density: 1, avoid: [[0, 54, 18]],
  plants: [
    grove('pine', 110, [-90, -190, 90, 110], { avoid: [[0, 54, 26], { path: trail, w: 14 }], gap: 6, scale: [2.5, 4] }),
    grove('fern', 260, [-35, -140, 35, 80], { avoid: [[0, 54, 14], { path: trail, w: 3.5 }], scale: [1, 1.8] }),
    grove('bush', 50, [-40, -140, 40, 80], { avoid }),
    grove('rocks', 40, [-30, -140, 30, 80], { avoid }),
    { kind: 'grass', area: [-30, -140, 30, 80], density: 0.7 },
  ],
};
const bound = [...corridor([[0, 36], ...trail.slice(1), [6, -142]], 13).slice(0, -2), ...ghostPath([[-13, 36], [-22, 44], [-22, 72], [22, 72], [22, 44], [13, 36]]), ...ghostPath([[-7, -144], [19, -140]])];
export default set('swamp-woods', {
  light: 'forest_day', amb: 'forest_day', bounds: [-60, -10, -160, 60, 80, 100], terrain, nature, gen, layout: L,
  colliders: bound,
  marks: {
    start: at(0, 40, 6, 22), ...along('t', trail),
    captain: mark(0, 50.6, SOUTH), buyer: mark(0, 53.6, NORTH), seller: at(1.6, 53.8, 0.4, 51),
    q0: at(0.5, 56.5, 0, 52), q1: at(1.5, 59.5, 0.5, 56), q2: at(1, 62.5, 1.5, 59), q3: at(-0.5, 65, 1, 62),
    g0: at(-3, 50.5, 0, 56), g1: at(3, 50.5, 0, 56), g2: at(-8, 55, 0, 56), g3: at(8, 55, 0, 56), g4: at(-5, 46, 0, 56), g5: at(5, 46, 0, 56),
    cage0: [-7, 0.1, 66, 0.3], cage1: [-4.5, 0.1, 67, 0], cage2: [7, 0.1, 66, -0.3], cage3: [9.5, 0.1, 64.5, -0.6],
    secret1: [16, 57], secret2: [-14, -58],
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 4, 50], size: [30, 8, 30] }, { fx: 'pollen', pos: [0, 4, -40], size: [30, 8, 40] }],
  env: { wind: [0.5, 0.2], sun: { elevation: 48, azimuth: 50 }, dapple: 0.5 },
  look: { glb: ['assets/swamp/woods.glb'], shafts: [[4, 50], [-6, 8], [8, -50], [-4, -92]].map(([x, z]) => ({ from: [x + 14, 30, z + 12], to: [x, 0, z], r: 3, intensity: 0.6 })) },
  variants: {
    sale: { amb: 'crowd_small', look: { crowds: [{ id: 'queue', kind: 'village', mood: 'idle', spots: Array.from({ length: 16 }, (_, i) => [(i % 2 ? 1 : -1) * (4 + (i % 4)), 0, 60 + (i >> 1) * 1.3, Math.PI]) }] } },
  },
});
