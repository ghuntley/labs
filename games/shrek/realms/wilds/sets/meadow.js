import { PI, along, at, at3, corridor, ghostPath, ramp, set, slab, solid } from '../../swamp/kit/build.js';
import gen from '../gen/meadow.js';

// Sunny upland meadow on the road to DuLoc. A stream crosses the trail; beyond it lie a flower field and a shady grove.
const trail = [[0, 70], [3, 52], [0, 36], [0, 14], [-4, -4], [2, -22], [6, -40], [0, -58], [-4, -76], [0, -96]];
const stream = [[-120, 30], [-60, 22], [-20, 27], [0, 25], [20, 23], [60, 28], [120, 22]];
const L = { trail, stream, tree: [0, 0, 31], grove: [4, -50], field: [0, -14] };
const trees = solid('oak', [[-10, -44, 1.1], [16, -44, 1.2], [-12, -62, 1.2], [14, -64, 1], [-14, 40, 1], [14, 44, 0.9]], 0.9);
export default set('wilds-meadow', {
  light: 'meadow_day', amb: 'meadow', bounds: [-50, -10, -110, 50, 60, 85], gen, layout: L,
  terrain: { size: [260, 300], center: [0, -10], surface: 'grass', hills: { amp: 2.5, scale: 40, seed: 22 }, rim: { height: 16, width: 40 },
    shapes: [{ path: trail, width: 3.5, edge: 14, y: 0, surface: 'dirt' }, { flat: [0, 25, 14, 0], edge: 10 }, { flat: [0, -14, 14, 0], edge: 10 }, { flat: [4, -52, 14, 0], edge: 10 },
      { path: stream, width: 6, edge: 3, y: -1.5, paint: false, surface: 'mud' }] },
  water: [{ kind: 'stream', y: -0.8, path: stream, width: 11 }],
  nature: { biome: 'meadow', center: [0, -14], clear: 22, backdrop: { kind: 'hills', height: 90 }, ground: { palette: 'meadow', path: { mat: 'path', tint: '#e8e0d0' } },
    clearings: [{ path: trail, width: 16, mow: 0 }, { disc: [0, -14, 16], mow: 0 }, { disc: [4, -52, 13], mow: 0.2 }, { disc: [0, 25, 10], mow: 0.3 }],
    grass: { height: 0.4 },
    plants: [trees.plant, { kind: 'elm', area: [-60, -130, 60, 100], count: 24, scale: [1, 1.4], avoid: [[-24, -140, 24, 110]] },
      { kind: 'flowers', disc: [0, -14, 18], count: 160 }, { kind: 'flowers', path: trail, width: 24, count: 160 },
      { kind: 'boulder', path: stream, every: 8, sides: 'both', offset: 6, scatter: 3, scale: [0.5, 1], avoid: [[0, 25, 6]] },
      { kind: 'reeds', path: stream, width: 14, count: 80, avoid: [[0, 25, 6]] }] },
  colliders: [...corridor([[0, 80], ...trail, [0, -106]], 16), ...trees.colliders,
    ramp(0, 0, 32, 0, 0.7, 29, 1.6, { surface: 'wood', id: 'log', off: true }), slab(0, 0.7, 25, 1.6, 8.4, { surface: 'wood', id: 'log', off: true, t: 0.6 }), ramp(0, 0, 18, 0, 0.7, 21, 1.6, { surface: 'wood', id: 'log', off: true }),
    ...ghostPath([[-20, 30], [-0.8, 30]], { id: 'bank' }), ...ghostPath([[0.8, 30], [20, 30]], { id: 'bank' }), ...ghostPath([[-0.8, 30], [0.8, 30]], { id: 'gap' })],
  marks: {
    start: at(0, 66, 3, 52), ...along('t', trail), bank: at(1.8, 32.5, 0, 25), push: at(0, 33, 0, 25), far: at(0, 17, 0, 0),
    logA: at3(0, 0.7, 29, PI), logB: at3(0, 0.7, 21, PI), field: at(0, -14, 0, -30), grove: at(4, -52, 0, -70),
    b0: [-8, -8], b1: [7, -12], b2: [-6, -20], b3: [8, -22], web: at(-8.5, -42, -10, -44), secret: [12, 8],
  },
  env: { wind: [0.8, 0.3], sun: { elevation: 45, azimuth: 50 } },
  look: { glb: ['assets/wilds/meadow.glb'] },
});
