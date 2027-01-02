// PLACEHOLDER
import lines from './lines/merrymen.js';
export default {
  id: 'merrymen', lines, sets: ['meadow'], cast: ['fiona'],
  scenes: [{ id: 'start', title: "Monsieur Hood", film: [3100,3300], set: 'meadow', async play(g) {
    g.hero('fiona', 'start');
    await g.say('ambush.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
