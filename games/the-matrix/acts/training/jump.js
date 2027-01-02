import lines from './lines/jump.js';
// PLACEHOLDER
export default {
  id: 'jump', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "The First Jump", film: [3220,3392], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
