import lines from './lines/fiesta.js';
// PLACEHOLDER
export default { id: 'fiesta', lines, stages: ['meadow'], cast: ['donkey'], scenes: [
  { id: 'start', title: "Fiesta", film: [4990, 5200], stage: 'meadow', async run(g) {
    g.hero('donkey', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
