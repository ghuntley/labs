import lines from './lines/dinner-theatre.js';
// PLACEHOLDER
export default {
  id: 'dinner-theatre', lines, sets: ['meadow'], cast: ['charming'],
  beats: [{ id: 'start', title: "Dinner Theatre", film: [0, 227], set: 'meadow', async run(g) {
    g.hero('charming', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
