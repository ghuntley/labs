import lines from './lines/fire-of-truth.js';
// PLACEHOLDER
export default {
  id: 'fire-of-truth', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "The Fire of Truth", film: [2765, 2974], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
