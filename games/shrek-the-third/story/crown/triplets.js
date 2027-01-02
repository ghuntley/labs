import lines from './lines/triplets.js';
// PLACEHOLDER
export default {
  id: 'triplets', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Home in the Swamp", film: [4828, 4967], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
