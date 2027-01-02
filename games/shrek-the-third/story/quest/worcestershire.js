import lines from './lines/worcestershire.js';
// PLACEHOLDER
export default {
  id: 'worcestershire', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Worcestershire Academy", film: [1537, 1743], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
