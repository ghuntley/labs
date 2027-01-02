// PLACEHOLDER
import lines from './lines/courtship.js';
export default {
  id: 'courtship', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Swamp Romance", film: [3500,3620], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
