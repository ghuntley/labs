import lines from './lines/midnight.js';
// PLACEHOLDER
export default { id: 'midnight', lines, stages: ['meadow'], cast: ['fiona:ball'], scenes: [
  { id: 'start', title: "Midnight", film: [4660, 4845], stage: 'meadow', async run(g) {
    g.hero('fiona:ball', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
