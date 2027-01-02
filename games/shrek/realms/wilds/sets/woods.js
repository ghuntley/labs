import { PI, along, at, at3, footpath, ghostPath, set, solid, trailway, worn } from '../../swamp/kit/build.js';
import gen from '../gen/woods.js';

// Old sycamore woods. The trail runs north past a reedy pond, through the outlaws' glade, to a fork with a flower meadow east.
const trail = [[0, 80], [-4, 62], [2, 44], [4, 26], [-2, 8], [0, -10], [0, -28], [-4, -46], [-6, -62], [-2, -80], [4, -98]];
const pond = [20, 46, 10], glade = [0, -28], fork = [-6, -62], meadow = [22, -74];
const side = [[-6, -62], [6, -66], [16, -72], [24, -74]];
const L = { trail, pond, glade, fork, meadow, perch: [9.6, 1.75, 46], nest: [8.6, 1.25, 49.5], bough: [0, 4.2, -16], cave: [-17, -30, PI / 2] };
const flowers = [[16, -66], [24, -64], [30, -72], [27, -82], [18, -83], [13, -76]];
const trees = solid('sycamore', [[-9, 66, 1], [10, 66, 0.9], [-9, 44, 1.1], [12.5, 39.5, 0.8], [-8, -15, 1.1], [8, -17, 1.1], [-24, -30, 1.4], [13, 28, 1], [-11, 20, 1.1], [9, 6, 1], [-10, -4, 1], [-16, -18, 1.2], [17, -24, 1.2], [-15, -42, 1.1], [15, -38, 1.2], [-13, -56, 1], [-12, -70, 1.1], [6, -56, 1], [8, -88, 1], [-8, -92, 1], [34, -60, 1], [36, -86, 1]], 1.1);
const open = [{ path: trail, width: 14, mow: 0.2 }, { disc: [...glade, 17], mow: 0.7 }, { disc: [...fork, 9], mow: 0.3 }, { disc: [...meadow, 14], mow: 0 }, { path: side, width: 8, mow: 0 }, { disc: [pond[0] - 4, pond[1], 15], mow: 0.2 }];
export default set('wilds-woods', {
  light: 'forest_day', amb: 'forest_day', bounds: [-30, -10, -105, 45, 60, 90], terrain: {
    size: [240, 300], center: [5, -10], surface: 'grass', hills: { amp: 1.6, scale: 30, seed: 14 }, rim: { height: 14, width: 40 },
    shapes: [...trailway(trail, 4, 6, 2.6, { y: 0 }), { flat: [...glade, 15, 0], edge: 8 }, { flat: [...fork, 8, 0], edge: 8 }, { flat: [...meadow, 13, 0.5], edge: 8 },
      { flat: [pond[0] - 3, pond[1], 14, 0], edge: 8 }, { flat: [pond[0] + 1, pond[1], pond[2] - 2, -2], edge: 4 }],
  }, gen, layout: L,
  water: [{ kind: 'pond', y: -0.6, disc: [pond[0] + 1, pond[1], pond[2] + 2] }],
  nature: { biome: 'woods', trees: 1.0, cover: 0.7, skip: ['birch', 'sapling', 'clover', 'fallen_leaves'], center: glade, clear: 16, clearings: open, avoid: [{ disc: [...glade, 11] }, [7, 47, 3]],
    paint: [worn(...glade, 6, { k: 0.75, rough: 2 }), footpath(side, 1.4, { k: 0.7 }), footpath([[2, 45], [7, 46]], 1.2)],
    shafts: [[6, 46], [0, -28], [-6, -62], [22, -74], [2, 20], [0, 70]],
    plants: [trees.plant,
      { kind: 'reeds', ring: [pond[0], pond[1], 7, 12], count: 30, avoid: [[11, 47, 6]] }, { kind: 'cattail', ring: [pond[0], pond[1], 7, 12], count: 12, avoid: [[11, 47, 6]] },
      { kind: 'lilypads', disc: [pond[0], pond[1], 7], count: 10 }, { kind: 'willow', points: [[32, 40], [28, 58]] },
      { kind: 'bush_red', points: [[-13, -62], [-10, -54], [1, -70], [-14, -68], [3, -58], [-1, -54], [10, -60], [12, -88], [33, -78], [36, -68]], scale: [0.7, 1.1] },
      { kind: 'bush_flower', points: flowers.map(([x, z]) => [x + 1.3, z - 0.8]), scale: [0.8, 1.1], tint: '#90b0ff' },
      { kind: 'bluebells', disc: [...meadow, 13], count: 120 }, { kind: 'flowers', disc: [...meadow, 13], count: 80 },
      { kind: 'flowers', path: trail.slice(0, 5), width: 16, count: 120 }, { kind: 'toadstools', points: [[-6, 30], [7, 14], [-7, -2]] }] },
  colliders: [...ghostPath([[-14, 88], [-16, 40], [-20, -10], [-20, -50], [-18, -104], [14, -104], [14, -92], [40, -92], [40, -56], [12, -52], [20, -40], [20, -10], [14, 10], [14, 30], [10, 40], [10, 54], [14, 64], [14, 88], [-14, 88]]), ...trees.colliders],
  marks: {
    start: at(0, 78, -4, 62), ...along('t', trail),
    pond: at(7.4, 46, 12, 46), perch: at3(...L.perch, -PI / 2), nest: at(7.2, 49.5, 8.6, 49.5),
    ambush: at(0, -8, 0, -20), bough: at3(...L.bough, 0), glade: at(...glade, 0, 0), stage: at(-8, -30, 0, -28), watch: at(-3, -15, 0, -28),
    fork: at(...fork, -2, -80), forkBy: at(-4.2, -63, -6, -62), meadow: at(20, -73, 30, -76), ...Object.fromEntries(flowers.map(([x, z], i) => ['fl' + i, [x, z]])),
    secret1: [-12, 52], secret2: [15, -30], secret3: [34, -74],
  },
  env: { wind: [0.5, 0.2], sun: { elevation: 40, azimuth: 60 }, dapple: 0.5 },
  look: { glb: ['assets/wilds/woods.glb'] },
  variants: { morning: { light: 'forest_day', amb: 'forest_day', env: { sun: { elevation: 26, azimuth: 150, color: '#ffe8c8' }, mist: { density: 0.006, height: 2 }, vol: 0.6 } } },
});
