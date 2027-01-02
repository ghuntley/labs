import lines from './lines/walls.js';
// PLACEHOLDER
export default {
  id: 'walls', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Inside the Walls", film: [4878,5108], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
