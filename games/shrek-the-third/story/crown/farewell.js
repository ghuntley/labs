import lines from './lines/farewell.js';
// PLACEHOLDER
export default {
  id: 'farewell', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Bon Voyage", film: [1075, 1267], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
