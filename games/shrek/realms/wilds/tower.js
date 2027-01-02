// PLACEHOLDER
import lines from './lines/tower.js';
export default {
  id: 'tower', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "The Highest Room", film: [2040,2230], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('scramble.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
