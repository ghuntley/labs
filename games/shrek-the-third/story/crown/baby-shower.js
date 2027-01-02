import lines from './lines/baby-shower.js';
// PLACEHOLDER
export default {
  id: 'baby-shower', lines, sets: ['meadow'], cast: ['fiona'],
  beats: [{ id: 'start', title: "Baby Shower", film: [1960, 2088], set: 'meadow', async run(g) {
    g.hero('fiona', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
