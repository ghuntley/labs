import lines from './lines/factory.js';
// PLACEHOLDER
export default { id: 'factory', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "The Potion Factory", film: [2380, 2620], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
