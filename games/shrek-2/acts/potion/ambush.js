import lines from './lines/ambush.js';
// PLACEHOLDER
export default { id: 'ambush', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "Ambush in the Woods", film: [1880, 2110], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
