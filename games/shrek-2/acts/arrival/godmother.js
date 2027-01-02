import lines from './lines/godmother.js';
// PLACEHOLDER
export default { id: 'godmother', lines, stages: ['meadow'], cast: ['fiona'], scenes: [
  { id: 'start', title: "Fairy Godmother", film: [1114, 1424], stage: 'meadow', async run(g) {
    g.hero('fiona', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
