import lines from './lines/flight.js';
// PLACEHOLDER
export default {
  id: 'flight', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "Anything Is Possible", film: [7670,7766], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};
