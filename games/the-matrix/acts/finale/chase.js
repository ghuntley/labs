import lines from './lines/chase.js';
// PLACEHOLDER
export default {
  id: 'chase', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Wabash and Lake", film: [7128,7216], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
