import lines from './lines/plan.js';
// PLACEHOLDER
export default {
  id: 'plan', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Lots of Guns", film: [5488,6064], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
