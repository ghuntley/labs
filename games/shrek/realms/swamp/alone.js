// PLACEHOLDER
import lines from './lines/alone.js';
export default {
  id: 'alone', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Alone Again", film: [4340,4470], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
