import lines from './lines/cypher.js';
// PLACEHOLDER
export default {
  id: 'cypher', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Ignorance Is Bliss", film: [3668,4028], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
