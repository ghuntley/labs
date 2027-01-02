import lines from './lines/red-dress.js';
// PLACEHOLDER
export default {
  id: 'red-dress', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Woman in Red", film: [3392,3541], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
