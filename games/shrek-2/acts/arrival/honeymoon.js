import lines from './lines/honeymoon.js';
// PLACEHOLDER
export default { id: 'honeymoon', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "The Honeymoon", film: [170, 320], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
