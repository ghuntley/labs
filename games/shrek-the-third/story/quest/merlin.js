import lines from './lines/merlin.js';
// PLACEHOLDER
export default {
  id: 'merlin', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Merlin's Retreat", film: [2590, 2765], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
