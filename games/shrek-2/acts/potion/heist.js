import lines from './lines/heist.js';
// PLACEHOLDER
export default { id: 'heist', lines, stages: ['meadow'], cast: ['puss'], scenes: [
  { id: 'start', title: "The Great Potion Heist", film: [2620, 2860], stage: 'meadow', async run(g) {
    g.hero('puss', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
