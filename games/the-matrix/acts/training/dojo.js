import lines from './lines/dojo.js';
// PLACEHOLDER
export default {
  id: 'dojo', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "I Know Kung Fu", film: [2798,3220], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
