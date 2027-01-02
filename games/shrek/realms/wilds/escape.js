// PLACEHOLDER
import lines from './lines/escape.js';
export default {
  id: 'escape', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Run!", film: [2230,2440], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
