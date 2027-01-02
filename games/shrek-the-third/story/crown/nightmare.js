import lines from './lines/nightmare.js';
// PLACEHOLDER
export default {
  id: 'nightmare', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Bad Dream at Sea", film: [1267, 1537], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
