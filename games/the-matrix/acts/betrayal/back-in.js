import lines from './lines/back-in.js';
// PLACEHOLDER
export default {
  id: 'back-in', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Back Inside", film: [4028,4248], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
