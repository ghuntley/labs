import lines from './lines/adams-street.js';
// PLACEHOLDER
export default {
  id: 'adams-street', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Adams Street Bridge", film: [1295,1510], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
