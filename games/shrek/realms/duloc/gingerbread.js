// PLACEHOLDER
import lines from './lines/gingerbread.js';
export default {
  id: 'gingerbread', lines, sets: ['meadow'], cast: ['gingy'],
  scenes: [{ id: 'start', title: "The Gingerbread Man", film: [830,1060], set: 'meadow', async play(g) {
    g.hero('gingy', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
