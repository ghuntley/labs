import lines from './lines/go-go-away.js';
// PLACEHOLDER
export default {
  id: 'go-go-away', lines, sets: ['meadow'], cast: ['shrek'],
  beats: [{ id: 'start', title: "Go Go Away", film: [3458, 3588], set: 'meadow', async run(g) {
    g.hero('shrek', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
