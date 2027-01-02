import lines from './lines/siege.js';
// PLACEHOLDER
export default { id: 'siege', lines, stages: ['meadow'], cast: ['shrek:human'], scenes: [
  { id: 'start', title: "Storming the Castle", film: [4251, 4523], stage: 'meadow', async run(g) {
    g.hero('shrek:human', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
