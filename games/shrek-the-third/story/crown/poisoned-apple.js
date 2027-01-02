import lines from './lines/poisoned-apple.js';
// PLACEHOLDER
export default {
  id: 'poisoned-apple', lines, sets: ['meadow'], cast: ['charming'],
  beats: [{ id: 'start', title: "The Poisoned Apple", film: [857, 1075], set: 'meadow', async run(g) {
    g.hero('charming', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
