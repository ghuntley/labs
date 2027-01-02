import lines from './lines/jailbreak.js';
// PLACEHOLDER
export default {
  id: 'jailbreak', lines, sets: ['meadow'], cast: ['fiona'],
  beats: [{ id: 'start', title: "Jailbreak", film: [3831, 3975], set: 'meadow', async run(g) {
    g.hero('fiona', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
