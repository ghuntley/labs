import lines from './lines/shipwreck.js';
// PLACEHOLDER
export default {
  id: 'shipwreck', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Mutiny at the Helm", film: [2340, 2590], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
