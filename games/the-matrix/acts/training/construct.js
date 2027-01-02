import lines from './lines/construct.js';
// PLACEHOLDER
export default {
  id: 'construct', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Desert of the Real", film: [2366,2798], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
