import lines from './lines/trace.js';
// PLACEHOLDER
export default {
  id: 'trace', lines, sets: ['greybox'], cast: ['trinity'],
  beats: [{ id: 'start', title: "The Trace", film: [0,226], set: 'greybox', async run(g) {
    g.hero('trinity', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
