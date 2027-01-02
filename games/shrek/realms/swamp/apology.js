// PLACEHOLDER
import lines from './lines/apology.js';
export default {
  id: 'apology', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Half a Swamp", film: [4470,4650], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
