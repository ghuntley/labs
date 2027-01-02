import lines from './lines/pep-rally.js';
// PLACEHOLDER
export default {
  id: 'pep-rally', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "The New Mascot", film: [1743, 1960], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
