import lines from './lines/handsome.js';
// PLACEHOLDER
export default { id: 'handsome', lines, stages: ['meadow'], cast: ['shrek:human_baggy'], scenes: [
  { id: 'start', title: "The New Shrek", film: [3181, 3383], stage: 'meadow', async run(g) {
    g.hero('shrek:human_baggy', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
