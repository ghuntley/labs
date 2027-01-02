import lines from './lines/unplugged.js';
// PLACEHOLDER
export default {
  id: 'unplugged', lines, sets: ['greybox'], cast: ['trinity'],
  beats: [{ id: 'start', title: "Unplugged", film: [5108,5488], set: 'greybox', async run(g) {
    g.hero('trinity', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
