import lines from './lines/frog-king.js';
// PLACEHOLDER
export default {
  id: 'frog-king', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "The Frog King", film: [487, 857], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
