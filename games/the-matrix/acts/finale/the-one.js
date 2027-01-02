import lines from './lines/the-one.js';
// PLACEHOLDER
export default {
  id: 'the-one', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "The One", film: [7372,7670], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('ambush.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
