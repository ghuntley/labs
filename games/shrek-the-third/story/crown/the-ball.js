import lines from './lines/the-ball.js';
// PLACEHOLDER
export default {
  id: 'the-ball', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Dressed for Disaster", film: [332, 487], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
