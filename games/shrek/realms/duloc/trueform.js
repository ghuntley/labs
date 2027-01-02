// PLACEHOLDER
import lines from './lines/trueform.js';
export default {
  id: 'trueform', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Love's True Form", film: [4830,4990], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('reason.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
