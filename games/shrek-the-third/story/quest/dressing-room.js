import lines from './lines/dressing-room.js';
// PLACEHOLDER
export default {
  id: 'dressing-room', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Charming's Dressing Room", film: [3588, 3831], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
