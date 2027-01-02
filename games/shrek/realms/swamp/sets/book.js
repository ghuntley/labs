import { set, at3 } from '../kit/build.js';

// The great storybook on a lectern in darkness. Prop `page` state = number of pages turned; `cover` 0 open .. 1 shut.
export default set('swamp-book', {
  light: 'storybook', amb: 'magic', bounds: [-6, -2, -6, 6, 8, 6], floor: 0, surface: 'wood',
  marks: { start: at3(0, 0, 3), book: at3(0, 1.2, 0) },
  props: { page: { pos: [0, 1.2, 0], size: [1, 0.1, 1], state: 0 }, cover: { pos: [0, 1.2, 0], size: [1, 0.1, 1], state: 0 }, torn: { pos: [0, 1.2, 0], size: [1, 0.1, 1], state: 0 } },
  emitters: [{ fx: 'motes_gold', pos: [0, 2, 0], size: [3, 2, 3] }],
  env: { interior: true, background: '#0c0805', sun: { elevation: 60, azimuth: 20, intensity: 1.6 }, fog: false, shadow: { range: 4, far: 10 } },
  look: { lights: [{ pos: [0.8, 3.2, 1.4], color: '#ffd8a0', intensity: 6, range: 8 }], shafts: [{ from: [0.6, 7, -0.4], to: [0, 1.2, 0], r: 1.1, intensity: 0.7 }] },
  variants: { end: { props: { page: { pos: [0, 1.2, 0], size: [1, 0.1, 1], state: 5 } } } },
  view: () => import('./book.view.js'),
});
