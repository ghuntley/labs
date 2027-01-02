import lines from './lines/deal.js';
// PLACEHOLDER
export default { id: 'deal', lines, stages: ['meadow'], cast: ['harold'], scenes: [
  { id: 'start', title: "The Deal", film: [1424, 1637], stage: 'meadow', async run(g) {
    g.hero('harold', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
