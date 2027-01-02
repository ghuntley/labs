import lines from './lines/jailbreak.js';
// PLACEHOLDER
export default { id: 'jailbreak', lines, stages: ['meadow'], cast: ['gingy'], scenes: [
  { id: 'start', title: "Jailbreak", film: [4100, 4260], stage: 'meadow', async run(g) {
    g.hero('gingy', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
