import lines from './lines/impostor.js';
// PLACEHOLDER
export default { id: 'impostor', lines, stages: ['meadow'], cast: ['shrek:human'], scenes: [
  { id: 'start', title: "The Impostor", film: [3383, 3646], stage: 'meadow', async run(g) {
    g.hero('shrek:human', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
