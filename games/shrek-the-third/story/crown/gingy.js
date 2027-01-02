import lines from './lines/gingy.js';
// PLACEHOLDER
export default {
  id: 'gingy', lines, sets: ['meadow'], cast: ['gingy'],
  beats: [{ id: 'start', title: "Gingy's Life Flashes By", film: [2239, 2340], set: 'meadow', async run(g) {
    g.hero('gingy', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
