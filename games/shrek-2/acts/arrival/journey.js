import lines from './lines/journey.js';
// PLACEHOLDER
export default { id: 'journey', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "Are We There Yet?", film: [539, 672], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
