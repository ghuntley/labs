import lines from './lines/oracle.js';
// PLACEHOLDER
export default {
  id: 'oracle', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "The Oracle", film: [4248,4666], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
