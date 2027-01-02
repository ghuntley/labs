import lines from './lines/dinner.js';
// PLACEHOLDER
export default { id: 'dinner', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "Family Dinner", film: [901, 1114], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
