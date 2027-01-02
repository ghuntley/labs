import lines from './lines/helicopter.js';
// PLACEHOLDER
export default {
  id: 'helicopter', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "He Is Going to Make It", film: [6467,6776], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
