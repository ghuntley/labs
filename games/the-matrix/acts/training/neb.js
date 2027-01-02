import lines from './lines/neb.js';
// PLACEHOLDER
export default {
  id: 'neb', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Nebuchadnezzar", film: [2121,2366], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
