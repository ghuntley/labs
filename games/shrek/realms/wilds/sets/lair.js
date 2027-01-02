import { PI, at, at3, mark, set } from '../../swamp/kit/build.js';
import gen from '../gen/lair.js';

// Dragon's hoard. She lounges on the gold to the north; a great chandelier hangs over the middle.
export default set('wilds-lair', {
  light: 'lair', amb: 'keep', bounds: [-30, -2, -34, 30, 34, 34], floor: 0, surface: 'stone', gen,
  nature: { theme: 'lair', clutter: 1, avoid: [[0, 0, 10], [-4, 0, 28, 4]], dress: { items: [['coins', 6], ['goblet', 2], ['shield', 1], ['helmet', 1], ['urn', 1]] } },
  marks: {
    start: mark(0, 26, PI), door: mark(0, 25, 0), sneak1: at(-9, 16, -10, 6), sneak2: at(-11, 6, -8, -2), sneak3: at(-8, -1, 0, -4),
    chain: at(-8, -1, 0, -3), donkey: at3(0, 0, -3, PI), dragon: at3(0, 0, -15, 0), grab: at3(0, 0, -2, 0), ledge: at3(-14, 0, 10, PI / 2),
    d1: at(3, 4, 0, -15), d2: at(-3, 1, 0, -15), d3: at(2, -3, 0, -15), secret: [14, 14],
  },
  emitters: [{ fx: 'motes_gold', pos: [0, 5, -5], size: [30, 8, 30] }, { fx: 'embers', pos: [0, 3, -20], size: [20, 6, 10] }],
  env: { interior: true, reverb: 'cave', fog: { density: 0.008 }, ambient: 0.9 },
  look: { glb: ['assets/wilds/lair.glb'], shafts: [{ from: [6, 30, -4], to: [0, 0, -6], r: 4, intensity: 0.8, color: '#ffc080' }] },
});
