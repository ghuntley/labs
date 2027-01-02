// PLACEHOLDER
import lines from './lines/onions.js';
export default {
  id: 'onions', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Layers", film: [1450,1620], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('recap.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
