import lines from './lines/pirates.js';
// PLACEHOLDER
export default {
  id: 'pirates', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Pirate Ambush", film: [3139, 3266], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
