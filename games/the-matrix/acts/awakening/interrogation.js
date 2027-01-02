import lines from './lines/interrogation.js';
// PLACEHOLDER
export default {
  id: 'interrogation', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Two Lives", film: [1021,1295], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
