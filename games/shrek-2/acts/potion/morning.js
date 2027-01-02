import lines from './lines/morning.js';
// PLACEHOLDER
export default { id: 'morning', lines, stages: ['meadow'], cast: ['fiona'], scenes: [
  { id: 'start', title: "Where Is Shrek?", film: [2292, 2400], stage: 'meadow', async run(g) {
    g.hero('fiona', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
