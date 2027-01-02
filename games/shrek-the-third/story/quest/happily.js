import lines from './lines/happily.js';
// PLACEHOLDER
export default {
  id: 'happily', lines, sets: ['meadow'], cast: ['artie'],
  beats: [{ id: 'start', title: "Happily Ever After", film: [4531, 4828], set: 'meadow', async run(g) {
    g.hero('artie', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
