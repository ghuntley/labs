import lines from './lines/betrayal.js';
// PLACEHOLDER
export default {
  id: 'betrayal', lines, sets: ['meadow'], cast: ['fiona'],
  beats: [{ id: 'start', title: "Through the Catacombs", film: [2974, 3139], set: 'meadow', async run(g) {
    g.hero('fiona', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
