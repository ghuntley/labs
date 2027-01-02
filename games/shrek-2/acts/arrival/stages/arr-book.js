// The gilded storybook, floating in darkness. The book lies open at the origin, scaled up: each page is 3 x 4 m.
export default { id: 'arr-book',
  view: () => import('./arr-book.view.js'),
  lighting: 'storybook', ambience: 'none', floor: 0, surface: 'paper', bounds: [-10, -5, -10, 10, 10, 10],
  solids: [], marks: { start: [0, 0, 6, Math.PI], book: [0, 0, 0, 0] },
  props: { book: { kind: 'storybook', pos: [0, 0, 0], size: [6, 0.4, 4] } },
  emitters: [{ fx: 'dust_motes', pos: [0, 3, 0], size: [8, 6, 6] }],
  env: { interior: true, reverb: 'hall', sky: false, fog: { color: '#000000', density: 0 }, sun: { dir: [0.2, 1, 0.4], intensity: 1.2, shadow: 0 }, ambient: { color: '#c8a880', intensity: 0.25 }, grade: { adapt: 0, vignette: 0.6 }, vol: 0 } };
