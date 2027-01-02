import lines from './lines/arrival.js';
// PLACEHOLDER
export default { id: 'arrival', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "Welcome to Far Far Away", film: [690, 900], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
