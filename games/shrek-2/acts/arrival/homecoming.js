import lines from './lines/homecoming.js';
// PLACEHOLDER
export default { id: 'homecoming', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "Home Sweet Swamp", film: [320, 450], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
