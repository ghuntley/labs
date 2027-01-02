import lines from './lines/rooftops.js';
// PLACEHOLDER
export default {
  id: 'rooftops', lines, sets: ['greybox'], cast: ['trinity'],
  beats: [{ id: 'start', title: "Over the Rooftops", film: [226,402], set: 'greybox', async run(g) {
    g.hero('trinity', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
