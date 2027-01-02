import lines from './lines/showtime.js';
// PLACEHOLDER
export default {
  id: 'showtime', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Showtime", film: [4255, 4531], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
