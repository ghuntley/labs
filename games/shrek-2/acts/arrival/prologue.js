import lines from './lines/prologue.js';
// PLACEHOLDER
export default { id: 'prologue', lines, stages: ['meadow'], cast: ['charming:armor'], scenes: [
  { id: 'start', title: "Once Upon a Time", film: [40, 154], stage: 'meadow', async run(g) {
    g.hero('charming:armor', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
