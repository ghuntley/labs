import lines from './lines/ambush.js';
// PLACEHOLDER
export default {
  id: 'ambush', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Déjà Vu", film: [4666,4878], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
