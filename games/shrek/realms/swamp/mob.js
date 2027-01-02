// PLACEHOLDER
import lines from './lines/mob.js';
export default {
  id: 'mob', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Torches and Pitchforks", film: [215,290], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
