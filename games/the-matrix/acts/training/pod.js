import lines from './lines/pod.js';
// PLACEHOLDER
export default {
  id: 'pod', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "The Real World", film: [1942,2121], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
