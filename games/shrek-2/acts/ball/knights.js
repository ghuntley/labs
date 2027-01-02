import lines from './lines/knights.js';
// PLACEHOLDER
export default { id: 'knights', lines, stages: ['meadow'], cast: ['shrek:human'], scenes: [
  { id: 'start', title: "Knights on Patrol", film: [3877, 3954], stage: 'meadow', async run(g) {
    g.hero('shrek:human', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
