import lines from './lines/sentinel.js';
// PLACEHOLDER
export default {
  id: 'sentinel', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Search and Destroy", film: [3541,3668], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
