import lines from './lines/royal-duties.js';
// PLACEHOLDER
export default {
  id: 'royal-duties', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Royal Duties", film: [227, 332], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
