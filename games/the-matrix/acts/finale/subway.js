import lines from './lines/subway.js';
// PLACEHOLDER
export default {
  id: 'subway', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "My Name Is Neo", film: [6776,7128], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('arrive.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
