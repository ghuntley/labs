// PLACEHOLDER
import lines from './lines/bridge.js';
export default {
  id: 'bridge', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Over the Lava", film: [1620,1810], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
