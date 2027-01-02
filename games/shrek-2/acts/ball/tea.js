import lines from './lines/tea.js';
// PLACEHOLDER
export default { id: 'tea', lines, stages: ['meadow'], cast: ['harold'], scenes: [
  { id: 'start', title: "A Cup of Tea", film: [3954, 4044], stage: 'meadow', async run(g) {
    g.hero('harold', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
