import lines from './lines/teardrop.js';
// PLACEHOLDER
export default { id: 'teardrop', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "One Teardrop", film: [2101, 2292], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
