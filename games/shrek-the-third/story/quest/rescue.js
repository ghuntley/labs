import lines from './lines/rescue.js';
// PLACEHOLDER
export default {
  id: 'rescue', lines, sets: ['meadow'], cast: ['fiona'],
  beats: [{ id: 'start', title: "Storm the Castle", film: [3975, 4255], set: 'meadow', async run(g) {
    g.hero('fiona', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
