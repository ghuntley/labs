// PLACEHOLDER
import lines from './lines/tagalong.js';
export default {
  id: 'tagalong', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "An Unwanted Friend", film: [440,640], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('thanks.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
