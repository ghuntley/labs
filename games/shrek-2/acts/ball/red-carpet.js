import lines from './lines/red-carpet.js';
// PLACEHOLDER
export default { id: 'red-carpet', lines, stages: ['meadow'], cast: ['fiona:human'], scenes: [
  { id: 'start', title: "Red Carpet", film: [3790, 3900], stage: 'meadow', async run(g) {
    g.hero('fiona:human', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
