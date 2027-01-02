import lines from './lines/poison-apple.js';
// PLACEHOLDER
export default { id: 'poison-apple', lines, stages: ['meadow'], cast: ['harold:cloak'], scenes: [
  { id: 'start', title: "The Poison Apple", film: [1620, 1740], stage: 'meadow', async run(g) {
    g.hero('harold:cloak', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
