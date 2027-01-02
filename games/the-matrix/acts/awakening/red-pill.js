import lines from './lines/red-pill.js';
// PLACEHOLDER
export default {
  id: 'red-pill', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "The Red Pill", film: [1510,1942], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
