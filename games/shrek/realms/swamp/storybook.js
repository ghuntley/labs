// PLACEHOLDER
import lines from './lines/storybook.js';
export default {
  id: 'storybook', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Once Upon a Time", film: [0,215], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
