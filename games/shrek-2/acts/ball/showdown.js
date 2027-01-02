import lines from './lines/showdown.js';
// PLACEHOLDER
export default { id: 'showdown', lines, stages: ['meadow'], cast: ['shrek:human'], scenes: [
  { id: 'start', title: "Stop the Kiss", film: [4523, 4660], stage: 'meadow', async run(g) {
    g.hero('shrek:human', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
