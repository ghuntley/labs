import lines from './lines/body-swap.js';
// PLACEHOLDER
export default {
  id: 'body-swap', lines, sets: ['meadow'], cast: ['artie'],
  beats: [{ id: 'start', title: "Side Effects", film: [3266, 3458], set: 'meadow', async run(g) {
    g.hero('artie', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
