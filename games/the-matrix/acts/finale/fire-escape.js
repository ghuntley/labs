import lines from './lines/fire-escape.js';
// PLACEHOLDER
export default {
  id: 'fire-escape', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Your Other Left", film: [7216,7372], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('stairs.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
