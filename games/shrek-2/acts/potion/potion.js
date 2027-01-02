import lines from './lines/potion.js';
// PLACEHOLDER
export default { id: 'potion', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "Happily Ever After", film: [2886, 3181], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
