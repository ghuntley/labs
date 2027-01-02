import lines from './lines/eavesdrop.js';
// PLACEHOLDER
export default { id: 'eavesdrop', lines, stages: ['meadow'], cast: ['shrek:human'], scenes: [
  { id: 'start', title: "Overheard", film: [3646, 3818], stage: 'meadow', async run(g) {
    g.hero('shrek:human', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
