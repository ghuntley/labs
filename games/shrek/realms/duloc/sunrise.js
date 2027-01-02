// PLACEHOLDER
import lines from './lines/sunrise.js';
export default {
  id: 'sunrise', lines, sets: ['meadow'], cast: ['fiona'],
  scenes: [{ id: 'start', title: "The Deed", film: [4110,4340], set: 'meadow', async play(g) {
    g.hero('fiona', 'start');
    await g.say('petals.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
