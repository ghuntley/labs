import lines from './lines/metacortex.js';
// PLACEHOLDER
export default {
  id: 'metacortex', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Mr. Anderson", film: [717,1021], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
