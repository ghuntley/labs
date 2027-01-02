// PLACEHOLDER
import lines from './lines/songbird.js';
export default {
  id: 'songbird', lines, sets: ['meadow'], cast: ['fiona'],
  scenes: [{ id: 'start', title: "Breakfast in the Woods", film: [2960,3100], set: 'meadow', async play(g) {
    g.hero('fiona', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
