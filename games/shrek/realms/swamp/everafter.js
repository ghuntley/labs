// PLACEHOLDER
import lines from './lines/everafter.js';
export default {
  id: 'everafter', lines, sets: ['meadow'], cast: ['donkey'],
  scenes: [{ id: 'start', title: "Happily Ever After", film: [4990,5100], set: 'meadow', async play(g) {
    g.hero('donkey', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
