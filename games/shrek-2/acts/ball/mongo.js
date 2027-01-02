import lines from './lines/mongo.js';
// PLACEHOLDER
export default { id: 'mongo', lines, stages: ['meadow'], cast: ['mongo'], scenes: [
  { id: 'start', title: "Mongo", film: [4186, 4251], stage: 'meadow', async run(g) {
    g.hero('mongo', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
