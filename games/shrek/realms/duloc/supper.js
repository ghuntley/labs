// PLACEHOLDER
import lines from './lines/supper.js';
export default {
  id: 'supper', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Supper at the Windmill", film: [3620,3830], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
