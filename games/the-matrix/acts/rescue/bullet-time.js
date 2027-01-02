import lines from './lines/bullet-time.js';
// PLACEHOLDER
export default {
  id: 'bullet-time', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Dodge This", film: [6355,6467], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
