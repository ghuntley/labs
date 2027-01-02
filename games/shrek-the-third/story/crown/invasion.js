import lines from './lines/invasion.js';
// PLACEHOLDER
export default {
  id: 'invasion', lines, sets: ['meadow'], cast: ['fiona'],
  beats: [{ id: 'start', title: "Villains Invade", film: [2088, 2239], set: 'meadow', async run(g) {
    g.hero('fiona', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
