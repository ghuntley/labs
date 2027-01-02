// The gilded storybook, floating in darkness. The book lies open at the origin, scaled up: each page is 3 x 4 m.
export default { id: 'arr-book', lighting: 'storybook', ambience: 'none', floor: 0, surface: 'paper', bounds: [-10, -5, -10, 10, 10, 10],
  solids: [], marks: { start: [0, 0, 6, Math.PI], book: [0, 0, 0, 0] },
  props: { book: { kind: 'storybook', pos: [0, 0, 0], size: [6, 0.4, 4] } },
  emitters: [{ fx: 'dust_motes', pos: [0, 3, 0], size: [8, 6, 6] }],
  env: { interior: true, reverb: 'hall' } };
