import lines from './lines/white-rabbit.js';
// PLACEHOLDER
export default {
  id: 'white-rabbit', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Follow the White Rabbit", film: [402,717], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
